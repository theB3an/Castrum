import { readImportHistory } from "@/lib/services/import-history";
import { recordActivity } from "@/lib/services/activity";
import { checkApiAccess, requireSession } from "@/lib/auth/server";
import { rm, access } from "node:fs/promises";
import { prisma } from "@/lib/prisma";
import { filePath, maxBytes, retention } from "@/lib/imports/storage";
import { queueImport } from "@/lib/imports/queue";

type Context = { params: Promise<{ projectId: string }> };
const error = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function GET(request: Request, { params }: Context) {
  const denied = await checkApiAccess(request);
  if (denied) return denied;
  const { projectId } = await params;
  const jobs = await readImportHistory(prisma, { kind: "workspace" }, projectId, retention);
  return Response.json({ maxBytes, jobs }, { headers: { "Cache-Control": "no-store" } });
}

// One raw request per file. Require a custom header to prevent cross-site form posts.
export async function POST(request: Request, { params }: Context) {
  const denied = await checkApiAccess(request);
  if (denied) return denied;
  const { projectId } = await params;
  const { userId } = await requireSession();
  return queueImport(request, projectId, async (tx, targetId) => {
    await tx.userChange.create({ data: { userId, projectId, targetId, action: "import_scan" } });
    return true;
  });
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
  await recordActivity((await requireSession()).userId, retry ? "retry_import" : "cancel_import", projectId, id);
  if (!retry) await rm(filePath(id), { force: true }).catch(() => {});
  return Response.json({ id });
}
