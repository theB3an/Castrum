import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { directory, filePath, maxBytes } from "./storage";

type BeforeQueue = (tx: Prisma.TransactionClient, id: string) => Promise<boolean>;
const error = (message: string, status = 400) => Response.json({ error: message }, { status });

// Stream to disk before creating a queued job. The worker only sees complete files.
export async function queueImport(request: Request, projectId: string, beforeQueue?: BeforeQueue) {
  const name = request.headers.get("x-import-name");
  if (!name || !request.body) return error("Select a file.");
  let filename: string;
  try { filename = decodeURIComponent(name); } catch { return error("Invalid filename."); }
  if (!filename || filename.length > 255 || filename.includes("\0")) return error("Invalid filename.");
  const size = Number(request.headers.get("content-length"));
  if (size > maxBytes) return error("File exceeds the upload limit.", 413);
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { updatedAt: true } });
  if (!project) return error("Project not found.", 404);

  const id = randomUUID();
  const path = filePath(id);
  let bytes = 0;
  const reader = request.body.getReader();
  async function* chunks() {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maxBytes) throw new Error("oversize");
      yield value;
    }
  }
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await pipeline(chunks(), createWriteStream(path, { flags: "wx", mode: 0o600 }));
    if (!bytes || (size && bytes !== size)) throw new Error("incomplete");
    // A clear in another tab must not be undone by a late upload.
    const queued = await prisma.$transaction(async tx => {
      const [current] = await tx.$queryRaw<{ updatedAt: Date }[]>`
        SELECT "updatedAt" FROM "Project" WHERE id = ${projectId} FOR SHARE
      `;
      if (!current || +current.updatedAt !== +project.updatedAt) return "changed";
      if (beforeQueue && !await beforeQueue(tx, id)) return "denied";
      await tx.importJob.create({ data: { id, projectId, filename, bytes } });
      return "queued";
    });
    if (queued === "changed") {
      await rm(path, { force: true });
      return error("Project changed during upload. Refresh before importing again.", 409);
    }
    if (queued === "denied") {
      await rm(path, { force: true });
      return error("Write access denied.", 403);
    }
    return Response.json({ id }, { status: 202 });
  } catch {
    await reader.cancel().catch(() => {});
    await rm(path, { force: true }).catch(() => {});
    if (bytes > maxBytes) return error("File exceeds the upload limit.", 413);
    return error("Upload failed. Check the file and available disk space.", 500);
  }
}
