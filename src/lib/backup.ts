import "server-only";
import { del, list, put } from "@vercel/blob";
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import prisma from "./prisma";

// NIGHTLY BACKUP: the whole database as a gzipped SQL file, kept for 30
// days. On Vercel it goes to a PRIVATE Blob store (BACKUP_BLOB_TOKEN: a
// separate store created with access "private", so nobody can open a backup
// from a link); without one, to storage/backups on this computer.
// Restore into a fresh Turso database with:
//   gunzip -c cms-2027-01-05.sql.gz | turso db shell <new-db>

export const KEEP = 30;

const quote = (v: unknown): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "boolean") return v ? "1" : "0";
  if (v instanceof Date) return `'${v.toISOString()}'`;
  if (v instanceof Uint8Array || v instanceof ArrayBuffer) return `X'${Buffer.from(v as Uint8Array).toString("hex")}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
};

export const dumpDatabase = async () => {
  const objects = await prisma.$queryRawUnsafe<{ type: string; name: string; sql: string | null }[]>(
    "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'libsql_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name"
  );
  const out: string[] = [`-- CMS backup ${new Date().toISOString()}`, "PRAGMA foreign_keys=OFF;", "BEGIN TRANSACTION;"];
  let rows = 0;
  for (const t of objects.filter((o) => o.type === "table")) {
    out.push(`${t.sql};`);
    const data = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "${t.name.replace(/"/g, '""')}"`);
    for (const row of data) {
      const cols = Object.keys(row);
      out.push(`INSERT INTO "${t.name}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${cols.map((c) => quote(row[c])).join(",")});`);
      rows++;
    }
  }
  for (const o of objects.filter((o) => o.type !== "table")) out.push(`${o.sql};`);
  out.push("COMMIT;");
  return { sql: out.join("\n") + "\n", rows, tables: objects.filter((o) => o.type === "table").length };
};

const stamp = (d = new Date()) => new Date(d.getTime() + 2 * 3600 * 1000).toISOString().slice(0, 10);

export const backupDatabase = async () => {
  const { sql, rows, tables } = await dumpDatabase();
  const file = gzipSync(Buffer.from(sql, "utf8"));
  const name = `cms-${stamp()}.sql.gz`;
  const token = process.env.BACKUP_BLOB_TOKEN;

  if (token) {
    await put(`backups/${name}`, file, { access: "private", token, addRandomSuffix: false, allowOverwrite: true, contentType: "application/gzip" });
    const { blobs } = await list({ prefix: "backups/", token, limit: 1000 });
    const old = blobs.sort((a, b) => b.pathname.localeCompare(a.pathname)).slice(KEEP);
    if (old.length) await del(old.map((b) => b.url), { token });
    return { saved: `blob:backups/${name}`, bytes: file.length, rows, tables, removed: old.length };
  }
  if (process.env.VERCEL) throw new Error("Backups need BACKUP_BLOB_TOKEN (a private Blob store) on Vercel.");
  const dir = path.join(process.cwd(), "storage", "backups");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), file);
  const old = (await readdir(dir)).filter((f) => /^cms-.*\.sql\.gz$/.test(f)).sort().reverse().slice(KEEP);
  await Promise.all(old.map((f) => unlink(path.join(dir, f))));
  return { saved: `storage/backups/${name}`, bytes: file.length, rows, tables, removed: old.length };
};
