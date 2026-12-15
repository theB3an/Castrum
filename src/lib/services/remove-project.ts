import { rm } from "node:fs/promises";
import { filePath } from "../imports/storage";
import { validWriteTarget, type WorkspaceWrite } from "./workspace-write";

export async function removeProjectData(access: WorkspaceWrite, projectId: string, confirmation: string, mode: "clear" | "delete") {
  if (!validWriteTarget(access, projectId) || (mode !== "clear" && mode !== "delete")) {
    return { error: "Invalid write target." };
  }
  if (typeof confirmation !== "string" || !confirmation) {
    return { error: "Enter the project name to confirm." };
  }

  let files: string[];
  try {
    const result = await access.db.$transaction(async tx => {
      // Serialize with upload finalization, without holding locks while streaming.
      const [project] = await tx.$queryRaw<{ name: string }[]>`
        SELECT name FROM "Project" WHERE id = ${projectId} FOR NO KEY UPDATE
      `;
      if (!project || project.name !== confirmation) {
        return { error: "Project name does not match. Check the name and try again." };
      }

      // Lock the jobs so a retry cannot start between this check and deletion.
      const jobs = await tx.$queryRaw<{ id: string; status: string }[]>`
        SELECT id, status FROM "ImportJob" WHERE "projectId" = ${projectId} FOR UPDATE
      `;
      if (jobs.some(job => job.status === "queued" || job.status === "running")) {
        return { error: "Finish or cancel all active imports first." };
      }

      // Credentials would otherwise be orphaned by the host's SetNull relation.
      await tx.credential.deleteMany({ where: { host: { projectId } } });
      if (mode === "delete") {
        // All remaining dependent records cascade from the project.
        await tx.project.delete({ where: { id: projectId } });
      } else {
        await tx.note.deleteMany({ where: { projectId } });
        await tx.finding.deleteMany({ where: { projectId } });
        await tx.host.deleteMany({ where: { projectId } });
        await tx.importJob.deleteMany({ where: { projectId } });
        await tx.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } });
      }
      return { files: jobs.map(job => job.id) };
    }, { timeout: 60_000 });
    if (!result.files) return { error: result.error };
    files = result.files;
  } catch {
    return { error: `Could not ${mode} the project. No database changes were saved.` };
  }

  // Only remove staged reports after commit. The worker also sweeps orphaned files.
  let cleanupFailed = false;
  for (const id of files) {
    if (!/^[a-f0-9-]{36}$/.test(id)) continue;
    try { await rm(filePath(id), { force: true }); }
    catch { cleanupFailed = true; }
  }

  return { success: true, cleanupFailed };
}
