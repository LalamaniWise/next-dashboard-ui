import "server-only";
import { timingSafeEqual } from "crypto";
import type { SocialPlatform, SocialPost } from "@prisma/client";
import { z } from "zod";
import { deleteFile } from "./fileStore";
import { UPLOAD_PREFIX } from "./lessonVideoOptions";
import prisma from "./prisma";
import { MAX_PLAYLIST_VIDEOS, parseYouTubeId, watchUrl } from "./youtube";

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
    // Skipped for want of a file that's been found since (a series video)
    if (existing.get(platform) === "SKIPPED" && video.source) {
      await prisma.socialPost.updateMany({
        where: { videoId, platform, status: "SKIPPED", error: NO_FILE },
        data: { status: "QUEUED", attempts: 0, error: null, claimedAt: null },
      });
    }
    if (existing.has(platform)) continue;
    await prisma.socialPost.create({
      data: video.source
        ? { videoId, platform }
        : { videoId, platform, status: "SKIPPED", error: NO_FILE },
    });
  }
};

// For videos published before posting existed, run by ai/service/publish_series.py:
// records where the series videos' MP4s are (YouTube id -> "series:..."),
// puts every published video in its playlists, and queues the series videos
// for Facebook and TikTok when `share` is set.
export const backfillSocialPosts = async (sources: Record<string, string>, share: boolean) => {
  const linked = new Set<number>();
  const notInApp: string[] = [];
  for (const [youtubeId, source] of Object.entries(sources)) {
    const video = await prisma.video.findUnique({ where: { youtubeUrl: watchUrl(youtubeId) }, select: { id: true } });
    if (!video) {
      notInApp.push(youtubeId);
      continue;
    }
    await prisma.video.update({ where: { id: video.id }, data: { source } });
    linked.add(video.id);
  }

  const published = await prisma.video.findMany({
    where: { status: "PUBLISHED", youtubeUrl: { startsWith: "https://" } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  let playlists = 0;
  for (const { id } of published) {
    const playlistsChanged = await syncAutoPlaylists(id, "system");
    if (playlistsChanged) playlists++;
    await queueSocialPosts(id, { share: share && linked.has(id), playlistsChanged });
  }
  return { linked: linked.size, notInApp, published: published.length, playlistsAdded: playlists };
};

export const backfillSchema = z.object({
  sources: z.record(
    z.string().regex(/^[A-Za-z0-9_-]{11}$/),
    z.string().regex(/^series:[a-z0-9-]+-series\/[a-z0-9-]+$/)
  ).refine((s) => Object.keys(s).length <= 500, { message: "Too many videos." }),
  share: z.boolean(),
});

// An admin asks for a failed or skipped post to be tried again
export const retrySocialPost = (id: number) =>
  prisma.socialPost.updateMany({
    where: { id, status: { in: ["FAILED", "SKIPPED"] } },
    data: { status: "QUEUED", attempts: 0, error: null, claimedAt: null },
  });

// THE SERVICE'S SIDE (/api/social/queue)

// A video a teacher uploaded: its file, once it's on YouTube and posted
// everywhere it's going, is deleted to free the storage
const releaseUploadedFile = async (videoId: number) => {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { source: true, youtubeUrl: true, posts: { select: { status: true } } },
  });
  if (!video?.source?.startsWith(UPLOAD_PREFIX) || !parseYouTubeId(video.youtubeUrl)) return;
  if (!video.posts.every((p) => p.status === "DONE" || p.status === "SKIPPED")) return;
  await deleteFile("videos", video.source.slice(UPLOAD_PREFIX.length));
  await prisma.video.update({ where: { id: videoId }, data: { source: null } });
};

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
  // (id is null for a subject the school doesn't offer: no playlist in the app, only on YouTube)
  playlists: { id: number | null; title: string; description: string | null; youtubePlaylistId: string | null }[];
};

const taskFor = async (post: SocialPost): Promise<SocialTask | null> => {
  const video = await prisma.video.findUnique({
    where: { id: post.videoId },
    include: { grades: { select: { id: true, level: true }, orderBy: { level: "asc" } } },
  });
  if (!video) return null;
  const youtubeId = parseYouTubeId(video.youtubeUrl);
  // The playlists it belongs in, with the app's copy of each where there is one
  const specs = post.platform === "YOUTUBE" && youtubeId ? autoPlaylistSpecs(video, video.grades) : [];
  const inApp = new Map(
    (await prisma.playlist.findMany({
      where: { autoKey: { in: specs.map((s) => s.key) } },
      select: { id: true, autoKey: true, youtubePlaylistId: true },
    })).map((p) => [p.autoKey, p])
  );
  const playlists = specs.map((s) => ({
    id: inApp.get(s.key)?.id ?? null,
    title: s.title,
    description: s.description,
    youtubePlaylistId: inApp.get(s.key)?.youtubePlaylistId ?? null,
  }));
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
// request doesn't get the same ones. `skip`: platforms the service won't post
// to now (it has reached its daily limit there).
export const claimSocialTasks = async (limit: number, skip: SocialPlatform[] = []): Promise<SocialTask[]> => {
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
      platform: { notIn: skip },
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
  // YouTube, for an uploaded video: the id it got on YouTube
  youtubeId: z.string().regex(/^[A-Za-z0-9_-]{11}$/).optional(),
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
  let status: SocialPost["status"] =
    result.status === "RETRY" ? (attempts >= MAX_ATTEMPTS ? "FAILED" : "QUEUED") : result.status;

  // An uploaded video is on YouTube now: learners can watch it, and it goes
  // in its playlists on the next round
  if (post.platform === "YOUTUBE" && result.youtubeId) {
    const video = await prisma.video.findUnique({ where: { id: post.videoId }, select: { youtubeUrl: true } });
    const youtubeUrl = watchUrl(result.youtubeId);
    if (video?.youtubeUrl.startsWith(UPLOAD_PREFIX) && !(await prisma.video.findUnique({ where: { youtubeUrl } }))) {
      await prisma.video.update({ where: { id: post.videoId }, data: { youtubeUrl } });
      if (await syncAutoPlaylists(post.videoId, "system")) status = "QUEUED";
    }
  }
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
  await releaseUploadedFile(post.videoId);
  return true;
};
