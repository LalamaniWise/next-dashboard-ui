"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { FormEvent, ReactNode, useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "react-toastify";
import {
  LESSON_SOURCE_TYPES,
  LESSON_VIDEO_BOARDS,
  LESSON_VIDEO_FILES,
  LESSON_VIDEO_GRADES,
  LESSON_VIDEO_LANGUAGES,
  LESSON_VIDEO_SUBJECTS,
  LESSON_VIDEO_VOICES,
  LessonVideoFile,
  MAX_LESSON_SOURCE_MB,
  MAX_VIDEO_UPLOAD_MB,
  PROGRESS_POLL_MS,
  VideoProgress,
} from "@/lib/lessonVideoOptions";
import { deleteVideo, publishVideo, retryPost, saveUploadedVideo, saveVideo, videoProgress } from "@/lib/videoActions";

const initial = { success: false, error: false } as {
  success: boolean;
  error: boolean;
  message?: string;
};

const label = "text-xs font-medium text-gray-600";

// Shown in the form and in ai/service/README.md
export const AuditNotice = () => (
  <div className="rounded-lg bg-lamaYellowLight p-3 text-sm text-gray-700">
    <p className="font-medium">Students may not be able to watch new videos yet</p>
    <p className="mt-1">
      Until the school&apos;s Google Cloud project passes YouTube&apos;s API compliance
      audit, YouTube locks every video uploaded from the app to <b>private</b>, so students
      and parents can&apos;t watch it. After the audit is approved, new videos are
      uploaded as unlisted, and earlier ones can be changed to unlisted in YouTube Studio.
    </p>
  </div>
);

// Download links for what a finished job made
// With a caption, also a button to copy it for posting the video on TikTok or Facebook
export const JobDownloads = ({
  jobId,
  files,
  caption,
}: {
  jobId: string;
  files: LessonVideoFile[];
  caption?: string | null;
}) => (
  <div className="flex flex-col gap-2">
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {files.map((kind) => (
        <a key={kind} href={`/api/videos/${jobId}/${kind}`} className="text-indigo-600 hover:underline">
          Download {LESSON_VIDEO_FILES[kind].label}
        </a>
      ))}
    </div>
    {caption && files.includes("video") && <ShareCaption caption={caption} />}
  </div>
);

const ShareCaption = ({ caption }: { caption: string }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      toast("Caption copied. Paste it when you post the video.");
    } catch {
      toast.error("Couldn't copy. Select the caption and copy it yourself.");
    }
  };
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-gray-600">Share on TikTok or Facebook</summary>
      <div className="mt-2 flex flex-col gap-2 rounded-lg bg-slate-50 p-3">
        <p className="text-xs text-gray-500">
          Download the video, upload it in the TikTok or Facebook app, and paste this caption.
        </p>
        <textarea readOnly value={caption} rows={6} className="form-control text-xs" aria-label="Caption" />
        <button type="button" onClick={copy} className="self-start rounded-md border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-white">
          Copy caption
        </button>
      </div>
    </details>
  );
};

// Follows one video job, asking the server every 5 seconds
export const JobProgress = ({ jobId, initialStep }: { jobId: string; initialStep?: string }) => {
  const router = useRouter();
  const [progress, setProgress] = useState<VideoProgress>({
    status: "queued",
    step: initialStep ?? "Starting...",
  });
  const finished = progress.status === "done" || progress.status === "failed";

  useEffect(() => {
    if (finished) return;
    let cancelled = false;
    const check = async () => {
      const next = await videoProgressSafe(jobId);
      if (cancelled) return;
      setProgress((p) => (next.status === "unreachable" ? { ...p, error: next.error } : next));
      if (next.status === "done") {
        toast(`Video ready: ${next.title ?? "lesson"}`);
        router.refresh();
      } else if (next.status === "failed") {
        router.refresh();
      }
    };
    check();
    const timer = setInterval(check, PROGRESS_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId, finished, router]);

  if (progress.status === "failed") {
    return (
      <p role="alert" className="text-sm text-red-500">
        The video couldn&apos;t be made: {progress.error ?? "unknown problem"}
      </p>
    );
  }
  if (progress.status === "done" && progress.privacy === "dry-run") {
    return (
      <div role="status" className="flex flex-col gap-1">
        <p className="text-sm text-green-600">
          Done: &quot;{progress.title}&quot; is ready to download. Test mode: nothing was uploaded to
          YouTube or added to the list.
        </p>
        <JobDownloads jobId={jobId} files={progress.files ?? []} caption={progress.shareCaption} />
      </div>
    );
  }
  if (progress.status === "done") {
    return (
      <div role="status" className="flex flex-col gap-1">
        <p className="text-sm text-green-600">
          Done: &quot;{progress.title}&quot; is on YouTube and in the list below, waiting for an admin to publish it.
          {progress.privacy === "private" && " YouTube has made it private for now (see the note above)."}
        </p>
        <JobDownloads jobId={jobId} files={progress.files ?? []} caption={progress.shareCaption} />
      </div>
    );
  }
  return (
    <div role="status" className="flex flex-col gap-1 text-sm">
      <div className="flex items-center gap-2 text-gray-700">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        <span>{progress.step}</span>
        {progress.title && <span className="text-gray-500">· {progress.title}</span>}
      </div>
      {progress.error && <p className="text-xs text-red-500">{progress.error} Still trying...</p>}
    </div>
  );
};

// A server action that throws (e.g. the app restarting) shouldn't stop the polling
const videoProgressSafe = async (jobId: string): Promise<VideoProgress> => {
  try {
    return await videoProgress(jobId);
  } catch {
    return { status: "unreachable", step: "", error: "Can't reach the app right now." };
  }
};

// Create video button and dialog. Progress shows in the dialog, and on the
// page after the dialog is closed.
export const LessonVideoCreate = () => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // A new key gives a fresh form after a video was started
  const [dialogKey, setDialogKey] = useState(0);

  const close = (started: boolean) => {
    setOpen(false);
    if (started) {
      setDialogKey((k) => k + 1);
      router.refresh();
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-primary flex items-center gap-2">
        <Image src="/create.png" alt="" width={14} height={14} />
        Create video
      </button>
      {open && <CreateVideoDialog key={dialogKey} onClose={close} />}
    </>
  );
};

const CreateVideoDialog = ({ onClose }: { onClose: (started: boolean) => void }) => {
  const [jobId, setJobId] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const close = () => onClose(!!jobId);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get("file");
    const hasFile = file instanceof File && file.size > 0;
    if (!hasFile) form.delete("file");
    if (!hasFile && !String(form.get("topic")).trim()) {
      return setError("Type what the video should explain, or attach a file.");
    }
    if (hasFile && file.size > MAX_LESSON_SOURCE_MB * 1024 * 1024) {
      return setError(`Files can be at most ${MAX_LESSON_SOURCE_MB} MB.`);
    }
    setError(undefined);
    setPending(true);
    try {
      const res = await fetch("/api/videos", { method: "POST", body: form });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.jobId) setJobId(body.jobId);
      else setError(body?.error ?? "The video couldn't be started. Please try again.");
    } catch {
      setError("The video couldn't be started. Check your connection and try again.");
    }
    setPending(false);
  };

  return (
    <div
      className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && !pending && close()}
    >
      <div role="dialog" aria-modal="true" className="bg-white p-6 rounded-2xl shadow-xl relative w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100"
          onClick={close}
        >
          ✕
        </button>
        <h2 className="text-lg font-semibold mb-1">Create a lesson video</h2>
        <p className="text-sm text-gray-500 mb-4">
          Type what to teach, attach a PDF or picture to teach from, or both. AI writes a 4 to 6
          minute lesson that a stick-man teacher explains step by step, plus an activity PDF and a
          memo PDF to download. Check them before you share them. It takes several minutes.
        </p>
        <AuditNotice />

        {jobId ? (
          <div className="mt-4 flex flex-col gap-3">
            <JobProgress jobId={jobId} />
            <p className="text-xs text-gray-500">
              You can close this window. The video keeps going and its progress shows on the Videos page.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lv-subject" className={label}>Subject</label>
              <select id="lv-subject" name="subject" required defaultValue="" className="form-control">
                <option value="" disabled>Select a subject</option>
                {LESSON_VIDEO_SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lv-grade" className={label}>Grade</label>
              <select id="lv-grade" name="grade" required defaultValue="" className="form-control">
                <option value="" disabled>Select a grade</option>
                {LESSON_VIDEO_GRADES.map((g) => (
                  <option key={g} value={g}>Grade {g}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="lv-topic" className={label}>What should the video explain?</label>
              <textarea
                id="lv-topic"
                name="topic"
                rows={3}
                maxLength={1000}
                className="form-control"
                placeholder="e.g. Explain exponent laws step by step with examples"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lv-cover-topic" className={label}>
                Topic <span className="text-gray-400 font-normal">(on the cover)</span>
              </label>
              <input id="lv-cover-topic" name="coverTopic" maxLength={80} className="form-control" placeholder="e.g. Differential calculus" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lv-subtopic" className={label}>
                Subtopic <span className="text-gray-400 font-normal">(on the cover)</span>
              </label>
              <input id="lv-subtopic" name="subtopic" maxLength={120} className="form-control" placeholder="e.g. Stationary points" />
            </div>
            <p className="sm:col-span-2 -mt-2 text-xs text-gray-500">
              Leave these empty and the AI fills them in. The cover shows the school logo, subject, grade, topic and subtopic.
            </p>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="lv-file" className={label}>
                PDF or picture <span className="text-gray-400 font-normal">(optional, up to {MAX_LESSON_SOURCE_MB} MB)</span>
              </label>
              <input
                id="lv-file"
                name="file"
                type="file"
                accept={Object.keys(LESSON_SOURCE_TYPES).join(",")}
                className="form-control"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lv-language" className={label}>Language</label>
              <select id="lv-language" name="language" defaultValue="en" className="form-control">
                {LESSON_VIDEO_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="lv-voice" className={label}>Voice</label>
              <select id="lv-voice" name="voice" defaultValue="espeak" className="form-control">
                {LESSON_VIDEO_VOICES.map((v) => (
                  <option key={v.value} value={v.value}>{v.label}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="lv-board" className={label}>Board</label>
              <select id="lv-board" name="board" defaultValue="white" className="form-control">
                {LESSON_VIDEO_BOARDS.map((b) => (
                  <option key={b.value} value={b.value}>{b.label}</option>
                ))}
              </select>
            </div>
            {error && <p role="alert" className="sm:col-span-2 text-sm text-red-500">{error}</p>}
            <button className="btn-primary sm:col-span-2" disabled={pending}>
              {pending ? "Starting..." : "Create video"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

// Removes a video from the app. With decline, an admin turns down a video
// waiting for approval.
export const VideoDelete = ({ id, title, decline = false }: { id: number; title: string; decline?: boolean }) => {
  const [state, action, pending] = useActionState(deleteVideo, initial);

  useEffect(() => {
    if (state.success) toast(state.message);
    else if (state.error) toast.error(state.message);
  }, [state]);

  const question = decline
    ? `Decline "${title}" and remove it from the app? It stays on YouTube.`
    : `Remove "${title}" from the app? It stays on YouTube.`;

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(question)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {decline ? (
        <>
          <input type="hidden" name="decline" value="1" />
          <button
            disabled={pending}
            className="rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            Decline
          </button>
        </>
      ) : (
        <button
          title="Remove from the app"
          disabled={pending}
          className="w-7 h-7 flex items-center justify-center rounded-full bg-lamaPurple hover:brightness-95 disabled:opacity-50"
        >
          <Image src="/delete.png" alt="Remove" width={16} height={16} />
        </button>
      )}
    </form>
  );
};

export type PostStatus = {
  id: number;
  name: string;
  status: "QUEUED" | "POSTING" | "DONE" | "FAILED" | "SKIPPED";
  url: string | null;
  error: string | null;
};

const POST_STYLES: Record<PostStatus["status"], string> = {
  QUEUED: "bg-gray-100 text-gray-600",
  POSTING: "bg-lamaSkyLight text-gray-700",
  DONE: "bg-green-50 text-green-700",
  FAILED: "bg-red-50 text-red-600",
  SKIPPED: "bg-gray-100 text-gray-400",
};
const POST_WORDS: Record<PostStatus["status"], string> = {
  QUEUED: "waiting",
  POSTING: "posting",
  DONE: "posted",
  FAILED: "failed",
  SKIPPED: "skipped",
};

// Where a published video has been posted. Admins can retry a failed post;
// hovering a failed or skipped one shows why.
export const PostStatuses = ({ posts, canRetry }: { posts: PostStatus[]; canRetry: boolean }) => {
  const [state, action, pending] = useActionState(retryPost, initial);
  useFormResult(state, noop);
  useEffect(() => {
    if (state.error) toast.error(state.message);
  }, [state]);

  return (
    <ul className="flex flex-col gap-1">
      {posts.map((p) => {
        const text = `${p.name}: ${POST_WORDS[p.status]}`;
        return (
          <li key={p.id} className="flex items-center gap-1">
            <span title={p.error ?? undefined} className={`rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${POST_STYLES[p.status]}`}>
              {p.status === "DONE" && p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{text}</a>
              ) : text}
            </span>
            {canRetry && (p.status === "FAILED" || p.status === "SKIPPED") && (
              <form action={action}>
                <input type="hidden" name="id" value={p.id} />
                <button disabled={pending} className="text-xs text-indigo-600 hover:underline disabled:opacity-50">
                  Retry
                </button>
              </form>
            )}
          </li>
        );
      })}
    </ul>
  );
};

const noop = () => {};

const Dialog = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => (
  <div
    className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    onClick={(e) => e.target === e.currentTarget && onClose()}
  >
    <div role="dialog" aria-modal="true" className="bg-white p-6 rounded-2xl shadow-xl relative w-full max-w-lg max-h-[90vh] overflow-y-auto">
      <button
        type="button"
        aria-label="Close"
        className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100"
        onClick={onClose}
      >
        ✕
      </button>
      <h2 className="text-lg font-semibold mb-4">{title}</h2>
      {children}
    </div>
  </div>
);

// Closes the dialog and shows a toast once a form's action has worked
const useFormResult = (state: typeof initial, onDone: () => void) => {
  const router = useRouter();
  useEffect(() => {
    if (!state.success) return;
    toast(state.message);
    onDone();
    router.refresh();
  }, [state, onDone, router]);
};

export type EditableVideo = {
  id: number;
  title: string;
  subjectName: string;
  grade: number;
  topic: string | null;
  subtopic: string | null;
};

// Title, subject, grade, topic and subtopic: the same for a YouTube link and an upload
const VideoDetailsFields = ({ video, idPrefix }: { video?: EditableVideo; idPrefix: string }) => (
  <>
    <div className="flex flex-col gap-1.5 sm:col-span-2">
      <label htmlFor={`${idPrefix}-title`} className={label}>Title</label>
      <input id={`${idPrefix}-title`} name="title" required maxLength={150} defaultValue={video?.title} className="form-control" />
    </div>
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${idPrefix}-subject`} className={label}>Subject</label>
      <select id={`${idPrefix}-subject`} name="subject" required defaultValue={video?.subjectName ?? ""} className="form-control">
        <option value="" disabled>Select a subject</option>
        {LESSON_VIDEO_SUBJECTS.map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
    </div>
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${idPrefix}-grade`} className={label}>Made for</label>
      <select id={`${idPrefix}-grade`} name="grade" required defaultValue={video?.grade ?? ""} className="form-control">
        <option value="" disabled>Select a grade</option>
        {LESSON_VIDEO_GRADES.map((g) => (
          <option key={g} value={g}>Grade {g}</option>
        ))}
      </select>
    </div>
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${idPrefix}-topic`} className={label}>
        Topic <span className="text-gray-400 font-normal">(on the cover)</span>
      </label>
      <input id={`${idPrefix}-topic`} name="topic" maxLength={80} defaultValue={video?.topic ?? ""} className="form-control" placeholder="e.g. Algebra" />
    </div>
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${idPrefix}-subtopic`} className={label}>
        Subtopic <span className="text-gray-400 font-normal">(on the cover)</span>
      </label>
      <input id={`${idPrefix}-subtopic`} name="subtopic" maxLength={120} defaultValue={video?.subtopic ?? ""} className="form-control" placeholder="e.g. Factorising trinomials" />
    </div>
  </>
);

const VideoForm = ({ video, onDone }: { video?: EditableVideo; onDone: () => void }) => {
  const [state, action, pending] = useActionState(saveVideo, initial);
  useFormResult(state, onDone);

  return (
    <form action={action} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {video ? (
        <input type="hidden" name="id" value={video.id} />
      ) : (
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="vf-url" className={label}>YouTube link</label>
          <input id="vf-url" name="youtubeUrl" required className="form-control" placeholder="https://www.youtube.com/watch?v=..." />
        </div>
      )}
      <VideoDetailsFields video={video} idPrefix="vf" />
      {state.error && <p role="alert" className="sm:col-span-2 text-sm text-red-500">{state.message}</p>}
      <button className="btn-primary sm:col-span-2" disabled={pending}>
        {pending ? "Saving..." : video ? "Save" : "Add video"}
      </button>
    </form>
  );
};

// Adds an existing YouTube video. It waits for an admin to publish it.
export const VideoAdd = () => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
        Add YouTube video
      </button>
      {open && (
        <Dialog title="Add a YouTube video" onClose={close}>
          <p className="text-sm text-gray-500 mb-4">Learners see it once an admin publishes it.</p>
          <VideoForm onDone={close} />
        </Dialog>
      )}
    </>
  );
};

// Uploads an MP4 a teacher recorded. The browser sends the file straight to
// storage (Vercel Blob when `direct`, else this server), then the video is
// saved waiting for approval; publishing it puts it on YouTube.
export const VideoUpload = ({ direct }: { direct: boolean }) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
        Upload video
      </button>
      {open && (
        <Dialog title="Upload a video" onClose={close}>
          <p className="text-sm text-gray-500 mb-4">
            An MP4 you recorded, up to {MAX_VIDEO_UPLOAD_MB / 1024} GB. Once an admin approves it, it goes on the
            school&apos;s YouTube channel, its playlists, and (if they choose) Facebook and TikTok.
          </p>
          <VideoUploadForm direct={direct} onDone={close} />
        </Dialog>
      )}
    </>
  );
};

const VideoUploadForm = ({ direct, onDone }: { direct: boolean; onDone: () => void }) => {
  const [state, action, pending] = useActionState(saveUploadedVideo, initial);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  useFormResult(state, onDone);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get("video");
    if (!(file instanceof File) || file.size === 0) return setProblem("Choose a video file.");
    if (file.type !== "video/mp4" && !file.name.toLowerCase().endsWith(".mp4")) return setProblem("Upload an MP4 video.");
    if (file.size > MAX_VIDEO_UPLOAD_MB * 1024 * 1024) {
      return setProblem(`Videos can be at most ${MAX_VIDEO_UPLOAD_MB / 1024} GB.`);
    }
    setProblem(null);
    setProgress(0);
    const name = `${crypto.randomUUID()}.mp4`;
    try {
      if (direct) {
        const { upload } = await import("@vercel/blob/client");
        await upload(`videos/${name}`, file, {
          access: "private",
          contentType: "video/mp4",
          handleUploadUrl: "/api/videos/upload",
          multipart: true,
          onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
        });
      } else {
        await putWithProgress(`/api/videos/upload?file=${name}`, file, setProgress);
      }
    } catch (err) {
      setProgress(null);
      return setProblem(err instanceof Error && err.message ? err.message : "The upload failed. Please try again.");
    }
    form.delete("video");
    form.set("file", name);
    startTransition(() => action(form));
  };

  const busy = pending || (progress !== null && !state.error);
  return (
    <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor="vu-file" className={label}>Video (MP4)</label>
        <input id="vu-file" name="video" type="file" accept="video/mp4,.mp4" required className="form-control" />
      </div>
      <VideoDetailsFields idPrefix="vu" />
      {progress !== null && !state.error && (
        <div className="sm:col-span-2" role="status">
          <div className="h-2 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full bg-indigo-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {progress < 100 ? `Uploading... ${progress}%. Keep this window open.` : "Saving..."}
          </p>
        </div>
      )}
      {(problem || state.error) && (
        <p role="alert" className="sm:col-span-2 text-sm text-red-500">{problem ?? state.message}</p>
      )}
      <button className="btn-primary sm:col-span-2" disabled={busy}>
        {busy ? "Uploading..." : "Upload video"}
      </button>
    </form>
  );
};

// fetch() can't report upload progress, so this uses XMLHttpRequest
const putWithProgress = (url: string, file: File, onProgress: (percent: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", "video/mp4");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status < 400) return resolve();
      let message = "The upload failed. Please try again.";
      try {
        message = JSON.parse(xhr.responseText).error ?? message;
      } catch {}
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    xhr.send(file);
  });

export const VideoEdit = ({ video }: { video: EditableVideo }) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        title="Edit"
        onClick={() => setOpen(true)}
        className="w-7 h-7 flex items-center justify-center rounded-full bg-lamaSky hover:brightness-95"
      >
        <Image src="/update.png" alt="Edit" width={16} height={16} />
      </button>
      {open && (
        <Dialog title="Edit video" onClose={close}>
          <VideoForm video={video} onDone={close} />
        </Dialog>
      )}
    </>
  );
};

// Which term a video or material belongs to: its test counts towards that
// term's XP and exam. Shared with the material upload form.
export const TermSelect = ({
  id,
  terms,
  defaultValue,
}: {
  id: string;
  terms: { id: number; name: string }[];
  defaultValue: number | null;
}) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={id} className={label}>Term</label>
    <select id={id} name="termId" defaultValue={defaultValue ?? ""} className="form-control">
      <option value="">The term its test is published in</option>
      {terms.map((t) => (
        <option key={t.id} value={t.id}>{t.name}</option>
      ))}
    </select>
    <p className="text-xs text-gray-400">Its test counts towards this term&apos;s XP and term exam.</p>
  </div>
);

// An admin picks the grades that see a video, publishing it if it was waiting
export const VideoPublish = ({
  id,
  title,
  published,
  grades,
  selected,
  terms,
  termId,
}: {
  id: number;
  title: string;
  published: boolean;
  grades: { id: number; level: number }[];
  selected: number[];
  terms: { id: number; name: string }[];
  termId: number | null;
}) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, action, pending] = useActionState(publishVideo, initial);
  useFormResult(state, close);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          published
            ? "rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
            : "rounded-md bg-green-600 px-2 py-1 text-xs font-medium text-white hover:bg-green-700"
        }
      >
        {published ? "Grades & term" : "Approve"}
      </button>
      {open && (
        <Dialog title={published ? "Change who sees this video" : "Approve and publish"} onClose={close}>
          <p className="text-sm text-gray-500 mb-4">
            &quot;{title}&quot; shows for students and parents in the grades you tick.
          </p>
          <form action={action} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={id} />
            <fieldset className="flex flex-wrap gap-3">
              <legend className={`${label} mb-2`}>Grades</legend>
              {grades.map((g) => (
                <label key={g.id} className="flex items-center gap-2 rounded-md border border-gray-200 px-3 py-2 text-sm">
                  <input type="checkbox" name="grades" value={g.id} defaultChecked={selected.includes(g.id)} />
                  Grade {g.level}
                </label>
              ))}
            </fieldset>
            {grades.length === 0 && <p className="text-sm text-gray-500">Add the school&apos;s grades first.</p>}
            <TermSelect id={`vp-term-${id}`} terms={terms} defaultValue={termId} />
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" name="share" defaultChecked={!published} className="mt-1" />
              <span>
                Also post it to the school&apos;s Facebook Page and TikTok
                <span className="block text-xs text-gray-500">
                  It&apos;s always added to its subject, grade and topic playlists, here and on YouTube.
                </span>
              </span>
            </label>
            {state.error && <p role="alert" className="text-sm text-red-500">{state.message}</p>}
            <button className="btn-primary" disabled={pending || grades.length === 0}>
              {pending ? "Publishing..." : published ? "Save grades" : "Publish"}
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
};
