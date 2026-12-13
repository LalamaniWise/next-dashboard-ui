import "server-only";
import { timingSafeEqual } from "crypto";
import type { SocialPlatform, SocialPost } from "@prisma/client";
import { z } from "zod";
import prisma from "./prisma";
import { MAX_PLAYLIST_VIDEOS, parseYouTubeId } from "./youtube";

// Posting published videos to YouTube playlists, Facebook and TikTok.
// Publishing queues a SocialPost per platform; the video service on the
// school's PC asks for them through /api/social/queue (it can't be reached
// from the live site), posts the video and reports back.

export const SOCIAL_PLATFORMS: SocialPlatform[] = ["YOUTUBE", "FACEBOOK", "TIKTOK"];
export const PLATFORM_NAMES: Record<SocialPlatform, string> = {
  YOUTUBE: "YouTube playlists",
  FACEBOOK: "Facebook",
  TIKTOK: "TikTok",
};

// After this many tries a post stays FAILED until an admin retries it
const MAX_ATTEMPTS = 5;
// A post the service took but never answered for is handed out again
const CLAIM_MINUTES = 120;
const NO_FILE = "No video file to post: it was added from a YouTube link.";

// AUTO PLAYLISTS: one per subject and grade, and one per topic within it.
// A video is in them only while it's published, for each grade it's published to.

type PlaylistSpec = { key: string; title: string; description: string; gradeId: number };

const autoPlaylistSpecs = (
  video: { subjectName: string; topic: string | null },
  grades: { id: number; level: number }[]
): PlaylistSpec[] =>
  grades.flatMap((g) => {
    const base = `Grade ${g.level} ${video.subjectName}`;
    const specs = [{
      key: `${video.subjectName}|${g.level}`,
      title: base,
      description: `${video.subjectName} lessons for Grade ${g.level}.`,
      gradeId: g.id,
    }];
    const topic = video.topic?.trim();
    if (topic) {
      specs.push({
        key: `${video.subjectName}|${g.level}|${topic.toLowerCase()}`,
        title: `${base}: ${topic}`.slice(0, 150),
        description: `${topic}: ${video.subjectName} lessons for Grade ${g.level}.`,
        gradeId: g.id,
      });
    }
    return specs;
  });

// Puts a video in the auto playlists it belongs in and takes it out of the
// rest. Returns whether it was added to any (so YouTube needs updating).
// Hand-made playlists are left alone.
export const syncAutoPlaylists = async (videoId: number, createdById: string) => {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    include: { grades: { select: { id: true, level: true } } },
  });
  const youtubeId = video ? parseYouTubeId(video.youtubeUrl) : null;
  if (!video || !youtubeId) return false;

  const subject = await prisma.subject.findUnique({ where: { name: video.subjectName }, select: { id: true } });
  const specs = video.status === "PUBLISHED" && subject ? autoPlaylistSpecs(video, video.grades) : [];
  const wanted = new Set(specs.map((s) => s.key));

  // Out of the ones it no longer belongs in; auto playlists left empty go too
  const current = await prisma.playlistVideo.findMany({
    where: { youtubeId, playlist: { autoKey: { not: null } } },
    select: { id: true, playlistId: true, playlist: { select: { autoKey: true } } },
  });
  const stale = current.filter((pv) => !wanted.has(pv.playlist.autoKey!));
  if (stale.length) {
    await prisma.playlistVideo.deleteMany({ where: { id: { in: stale.map((pv) => pv.id) } } });
    await prisma.playlist.deleteMany({
      where: { id: { in: stale.map((pv) => pv.playlistId) }, autoKey: { not: null }, videos: { none: {} } },
    });
  }

  let added = false;
  const have = new Set(current.map((pv) => pv.playlist.autoKey));
  for (const spec of specs) {
    if (have.has(spec.key)) continue;
    const playlist = await prisma.playlist.upsert({
      where: { autoKey: spec.key },
      create: {
        autoKey: spec.key,
        title: spec.title,
        description: spec.description,
        subjectId: subject!.id,
        gradeId: spec.gradeId,
        createdById,
      },
      update: {},
      select: { id: true, _count: { select: { videos: true } } },
    });
    if (playlist._count.videos >= MAX_PLAYLIST_VIDEOS) continue;
    const last = await prisma.playlistVideo.findFirst({
      where: { playlistId: playlist.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    await prisma.playlistVideo.create({
      data: { playlistId: playlist.id, youtubeId, title: video.title, position: (last?.position ?? 0) + 1 },
    });
    added = true;
  }
  return added;
};

// Before a video is deleted from the app
export const removeFromAutoPlaylists = async (youtubeUrl: string) => {
  const youtubeId = parseYouTubeId(youtubeUrl);
  if (!youtubeId) return;
  const rows = await prisma.playlistVideo.findMany({
    where: { youtubeId, playlist: { autoKey: { not: null } } },
    select: { id: true, playlistId: true },
  });
  if (rows.length === 0) return;
  await prisma.playlistVideo.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  await prisma.playlist.deleteMany({
    where: { id: { in: rows.map((r) => r.playlistId) }, autoKey: { not: null }, videos: { none: {} } },
  });
};

// QUEUEING

// Called when an admin publishes a video. Nothing is ever posted twice: a
// platform already queued or done is left as it is, except that YouTube is
// queued again when the video joined new playlists.
export const queueSocialPosts = async (
  videoId: number,
  { share, playlistsChanged }: { share: boolean; playlistsChanged: boolean }
) => {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { source: true, posts: { select: { platform: true, status: true } } },
  });
  if (!video) return;
  const existing = new Map(video.posts.map((p) => [p.platform, p.status]));

  const youtube = existing.get("YOUTUBE");
  if (!youtube) {
    await prisma.socialPost.create({ data: { videoId, platform: "YOUTUBE" } });
  } else if (playlistsChanged && youtube !== "QUEUED" && youtube !== "POSTING") {
    await prisma.socialPost.update({
      where: { videoId_platform: { videoId, platform: "YOUTUBE" } },
      data: { status: "QUEUED", attempts: 0, error: null, claimedAt: null },
    });
  }

  if (!share) return;
  for (const platform of ["FACEBOOK", "TIKTOK"] as const) {
    if (existing.has(platform)) continue;
    await prisma.socialPost.create({
      data: video.source
        ? { videoId, platform }
        : { videoId, platform, status: "SKIPPED", error: NO_FILE },
    });
  }
};

// An admin asks for a failed or skipped post to be tried again
export const retrySocialPost = (id: number) =>
  prisma.socialPost.updateMany({
    where: { id, status: { in: ["FAILED", "SKIPPED"] } },
    data: { status: "QUEUED", attempts: 0, error: null, claimedAt: null },
  });

// THE SERVICE'S SIDE (/api/social/queue)

// The service sends SOCIAL_QUEUE_SECRET in the X-Social-Secret header
export const workerAllowed = (request: Request) => {
  const secret = process.env.SOCIAL_QUEUE_SECRET;
  const given = request.headers.get("x-social-secret") ?? "";
  if (!secret || secret.length < 16) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
};

export type SocialTask = {
  id: number;
  platform: SocialPlatform;
  attempts: number;
  video: {
    id: number;
    title: string;
    subject: string;
    grade: number;
    grades: number[];
    topic: string | null;
    subtopic: string | null;
    youtubeId: string | null;
    source: string | null;
  };
  // YouTube only: the playlists the video should be in
  playlists: { id: number; title: string; description: string | null; youtubePlaylistId: string | null }[];
};

const taskFor = async (post: SocialPost): Promise<SocialTask | null> => {
  const video = await prisma.video.findUnique({
    where: { id: post.videoId },
    include: { grades: { select: { level: true }, orderBy: { level: "asc" } } },
  });
  if (!video) return null;
  const youtubeId = parseYouTubeId(video.youtubeUrl);
  const playlists =
    post.platform === "YOUTUBE" && youtubeId
      ? await prisma.playlist.findMany({
          where: { autoKey: { not: null }, videos: { some: { youtubeId } } },
          select: { id: true, title: true, description: true, youtubePlaylistId: true },
          orderBy: { id: "asc" },
        })
      : [];
  return {
    id: post.id,
    platform: post.platform,
    attempts: post.attempts,
    video: {
      id: video.id,
      title: video.title,
      subject: video.subjectName,
      grade: video.grade,
      grades: video.grades.map((g) => g.level),
      topic: video.topic,
      subtopic: video.subtopic,
      youtubeId,
      source: video.source,
    },
    playlists,
  };
};

// Hands out up to `limit` posts, marking them as being posted so a second
// request doesn't get the same ones
export const claimSocialTasks = async (limit: number): Promise<SocialTask[]> => {
  const now = new Date();
  await prisma.setting.upsert({
    where: { id: 1 },
    create: { id: 1, socialWorkerSeenAt: now },
    update: { socialWorkerSeenAt: now },
  });

  const stale = new Date(now.getTime() - CLAIM_MINUTES * 60_000);
  const candidates = await prisma.socialPost.findMany({
    where: {
      OR: [{ status: "QUEUED" }, { status: "POSTING", claimedAt: { lt: stale } }],
      video: { status: "PUBLISHED" },
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });

  const tasks: SocialTask[] = [];
  for (const post of candidates) {
    const { count } = await prisma.socialPost.updateMany({
      where: { id: post.id, status: post.status, claimedAt: post.claimedAt },
      data: { status: "POSTING", claimedAt: now },
    });
    if (count === 0) continue;
    const task = await taskFor(post);
    if (task) tasks.push(task);
  }
  return tasks;
};

export const socialResultSchema = z.object({
  // RETRY: it didn't work this time (the platform was down, a token needs
  // renewing...) and should be tried again later
  status: z.enum(["DONE", "SKIPPED", "FAILED", "RETRY"]),
  externalId: z.string().max(200).optional(),
  url: z.string().url().max(500).optional(),
  error: z.string().max(1000).optional(),
  // YouTube: the app's playlist id -> the YouTube playlist it was put in
  playlists: z.record(z.string().regex(/^\d+$/), z.string().min(1).max(100)).optional(),
});

export type SocialResult = z.infer<typeof socialResultSchema>;

// Returns false when the post is gone (its video was deleted) or wasn't
// handed out
export const recordSocialResult = async (id: number, result: SocialResult) => {
  const post = await prisma.socialPost.findUnique({ where: { id } });
  if (!post || post.status !== "POSTING") return false;

  if (result.playlists) {
    for (const [playlistId, youtubePlaylistId] of Object.entries(result.playlists)) {
      await prisma.playlist.updateMany({
        where: { id: Number(playlistId), autoKey: { not: null } },
        data: { youtubePlaylistId },
      });
    }
  }

  const attempts = post.attempts + 1;
  const status =
    result.status === "RETRY" ? (attempts >= MAX_ATTEMPTS ? "FAILED" : "QUEUED") : result.status;
  await prisma.socialPost.update({
    where: { id },
    data: {
      status,
      attempts,
      claimedAt: null,
      // On a DONE post it's a note, e.g. that TikTok kept it private
      error: result.error ?? null,
      ...(result.externalId ? { externalId: result.externalId } : {}),
      ...(result.url ? { url: result.url } : {}),
    },
  });
  return true;
};
