import "server-only";
import { del, get, head, issueSignedToken, presignUrl, put } from "@vercel/blob";
import { createReadStream, createWriteStream } from "fs";
import { mkdir, readFile, stat, unlink, writeFile } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";

// Where uploaded files (study materials, gallery photos, the school logo,
// videos teachers upload)
// are kept. On a normal server they go in ./storage (or the *_DIR folders).
// Hosts without a lasting disk, like Vercel, set BLOB_READ_WRITE_TOKEN to
// keep them in a private Vercel Blob store instead. Either way they're only
// ever served through the app's own routes, which check access first.

export type FileArea = "materials" | "gallery" | "branding" | "videos";

const DIR_ENV: Record<FileArea, string> = {
  materials: "MATERIALS_DIR",
  gallery: "GALLERY_DIR",
  branding: "BRANDING_DIR",
  videos: "VIDEOS_DIR",
};

export const usesBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

const areaDir = (area: FileArea) =>
  process.env[DIR_ENV[area]] || path.join(process.cwd(), "storage", area);

// basename() keeps a stored name from reaching outside its folder
const diskPath = (area: FileArea, name: string) => path.join(areaDir(area), path.basename(name));
const blobPath = (area: FileArea, name: string) => `${area}/${path.basename(name)}`;

export const saveFile = async (area: FileArea, name: string, bytes: Uint8Array, contentType: string) => {
  if (usesBlob()) {
    await put(blobPath(area, name), Buffer.from(bytes), {
      access: "private",
      contentType,
      addRandomSuffix: false,
    });
    return;
  }
  await mkdir(areaDir(area), { recursive: true });
  await writeFile(diskPath(area, name), bytes);
};

// Large files on disk (with Blob, the browser uploads them itself, see
// /api/videos/upload). Removes a half-written file.
export const saveStreamToDisk = async (area: FileArea, name: string, body: ReadableStream<Uint8Array>) => {
  await mkdir(areaDir(area), { recursive: true });
  const file = diskPath(area, name);
  try {
    await pipeline(Readable.fromWeb(body as import("stream/web").ReadableStream<Uint8Array>), createWriteStream(file));
  } catch (err) {
    await unlink(file).catch(() => {});
    throw err;
  }
};

// The file's size, or null when it's missing
export const storedFileSize = async (area: FileArea, name: string): Promise<number | null> => {
  if (usesBlob()) {
    const info = await head(blobPath(area, name)).catch(() => null);
    return info ? info.size : null;
  }
  const info = await stat(diskPath(area, name)).catch(() => null);
  return info ? info.size : null;
};

// With Blob: a link that reads the file directly for the next hour, so big
// files (uploaded videos) don't have to pass through the app. null on disk.
export const signedFileUrl = async (area: FileArea, name: string): Promise<string | null> => {
  if (!usesBlob()) return null;
  const pathname = blobPath(area, name);
  const validUntil = Date.now() + 60 * 60 * 1000;
  try {
    const token = await issueSignedToken({ pathname, operations: ["get"], validUntil });
    return (await presignUrl(token, { operation: "get", pathname, access: "private", validUntil })).presignedUrl;
  } catch (err) {
    // Callers then stream the file through the app instead
    console.log(err);
    return null;
  }
};

// The file as a stream, or null when it's missing
export const openFile = async (
  area: FileArea,
  name: string
): Promise<{ stream: ReadableStream<Uint8Array>; size: number } | null> => {
  if (usesBlob()) {
    const found = await get(blobPath(area, name), { access: "private" }).catch(() => null);
    return found?.statusCode === 200 ? { stream: found.stream, size: found.blob.size } : null;
  }
  const file = diskPath(area, name);
  const info = await stat(file).catch(() => null);
  if (!info) return null;
  return { stream: Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>, size: info.size };
};

export const readStoredFile = async (area: FileArea, name: string): Promise<Uint8Array | null> => {
  if (usesBlob()) {
    const file = await openFile(area, name);
    return file ? new Uint8Array(await new Response(file.stream).arrayBuffer()) : null;
  }
  const bytes = await readFile(diskPath(area, name)).catch(() => null);
  return bytes ? new Uint8Array(bytes) : null;
};

// Never throws: a file that's already gone is fine
export const deleteFile = async (area: FileArea, name: string) => {
  try {
    if (usesBlob()) await del(blobPath(area, name));
    else await unlink(diskPath(area, name));
  } catch {}
};
