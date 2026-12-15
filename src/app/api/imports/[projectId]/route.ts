import { checkApiAccess } from "@/lib/auth/server";
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm, access } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { prisma } from "@/lib/prisma";
import { directory, filePath, maxBytes, retention } from "@/lib/imports/storage";

type Context = { params: Promise<{ projectId: string }> };
const error = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function GET(request: Request, { params }: Context) {
  const denied = await checkApiAccess(request);
  if (denied) return denied;
  const { projectId } = await params;
  const jobs = await prisma.importJob.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, filename: true, status: true, hosts: true, progress: true,
      createdAt: true, updatedAt: true, result: true, error: true },
  });
  return Response.json({ maxBytes, jobs: jobs.map(job => ({
    ...job, retryable: job.status === "failed" && +job.updatedAt > Date.now() - retention,
  })) }, { headers: { "Cache-Control": "no-store" } });
}

// One raw request per file. Require a custom header to prevent cross-site form posts.
export async function POST(request: Request, { params }: Context) {
  const denied = await checkApiAccess(request);
  if (denied) return denied;
  const { projectId } = await params;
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
      if (!current || +current.updatedAt !== +project.updatedAt) return false;
      await tx.importJob.create({ data: { id, projectId, filename, bytes } });
      return true;
    });
    if (!queued) {
      await rm(path, { force: true });
      return error("Project changed during upload. Refresh before importing again.", 409);
    }
    return Response.json({ id }, { status: 202 });
  } catch {
    await reader.cancel().catch(() => {});
    await rm(path, { force: true }).catch(() => {});
    if (bytes > maxBytes) return error("File exceeds the upload limit.", 413);
    return error("Upload failed. Check the file and available disk space.", 500);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const denied = await checkApiAccess(request);
  if (denied) return denied;
  const { projectId } = await params;
  const { id, action } = await request.json().catch(() => ({})) ?? {};
  if (typeof id !== "string" || !["cancel", "retry"].includes(action)) return error("Invalid action.");
  const job = await prisma.importJob.findFirst({ where: { id, projectId } });
  if (!job) return error("Import not found.", 404);
  const retry = action === "retry";
  if (retry) {
    if (job.status !== "failed" || +job.updatedAt <= Date.now() - retention ||
        !await access(filePath(job.id)).then(() => true, () => false)) return error("Please upload the file again.");
  }
  const changed = await prisma.importJob.updateMany({
    where: { id, projectId, status: retry ? "failed" : { in: ["queued", "running"] } },
    data: retry ? { status: "queued", progress: 0, hosts: 0, error: null } : { status: "cancelled" },
  });
  if (!changed.count) return error("Import status changed. Refresh and try again.", 409);
  if (!retry) await rm(filePath(id), { force: true }).catch(() => {});
  return Response.json({ id });
}
