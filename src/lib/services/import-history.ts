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
