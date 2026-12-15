import type { PrismaClient } from "@prisma/client";
import { canReadProject, type ProjectAccess } from "./project-access";

export async function readImportHistory(
  db: Pick<PrismaClient, "importJob">,
  access: ProjectAccess,
  projectId: string,
  retention: number
) {
  if (!canReadProject(access, projectId)) return [];
  const jobs = await db.importJob.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: { id: true, filename: true, status: true, hosts: true, progress: true,
      createdAt: true, updatedAt: true, result: true, error: true },
  });
  const cutoff = Date.now() - retention;
  return jobs.map(job => ({
    ...job,
    retryable: job.status === "failed" && +job.updatedAt > cutoff,
  }));
}

export const IMPORT_STATUSES = ["queued", "running", "completed", "failed", "cancelled"] as const;

// Keep filenames, raw errors and result payloads out of the agent projection.
export async function readImportPage(
  db: Pick<PrismaClient, "importJob">,
  access: ProjectAccess,
  projectId: string,
  { status, limit, offset }: { status?: typeof IMPORT_STATUSES[number]; limit: number; offset: number }
) {
  if (!canReadProject(access, projectId)) return null;
  const jobs = await db.importJob.findMany({
    where: { projectId, status },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: offset,
    take: limit + 1,
    select: { id: true, status: true, progress: true, hosts: true, createdAt: true, updatedAt: true },
  });
  return { jobs: jobs.slice(0, limit), nextOffset: jobs.length > limit ? offset + limit : null };
}
