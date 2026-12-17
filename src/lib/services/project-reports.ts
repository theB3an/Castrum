import type { PrismaClient } from "@prisma/client";
import { FINDING_SEVERITIES, FINDING_STATUSES, type FindingSeverity } from "../finding-meta";
import { HOST_STATUSES } from "../host-meta";
import { canReadProject, type ProjectAccess } from "./project-access";

// Only publish known labels. Free-form statuses can contain project data.
function breakdown(labels: readonly string[], rows: { label: string; count: number }[]) {
  const counts: Record<string, number> = Object.fromEntries(labels.map(label => [label, 0]));
  counts.other = 0;
  let total = 0;
  for (const { label, count } of rows) {
    counts[labels.includes(label) ? label : "other"] += count;
    total += count;
  }
  return { total, counts };
}

export async function readFindingSummary(
  db: Pick<PrismaClient, "finding">, access: ProjectAccess, projectId: string
) {
  if (!canReadProject(access, projectId)) return null;
  const groups = await db.finding.groupBy({
    by: ["severity"], where: { projectId }, _count: { _all: true },
  });
  return breakdown(FINDING_SEVERITIES, groups.map(g => ({ label: g.severity, count: g._count._all })));
}

function statuses(labels: readonly string[], rows: { status: string; _count: { _all: number } }[]) {
  return breakdown(labels, rows.map(g => ({ label: g.status, count: g._count._all })));
}

export async function readReviewSummary(
  db: Pick<PrismaClient, "findingOccurrence">, access: ProjectAccess, projectId: string,
  severity?: FindingSeverity
) {
  if (!canReadProject(access, projectId)) return null;
  const groups = await db.findingOccurrence.groupBy({
    by: ["status"],
    where: { finding: { projectId, severity }, host: { projectId } },
    _count: { _all: true },
  });
  return { severity: severity ?? "all", ...statuses(FINDING_STATUSES, groups) };
}

export async function readProjectProgress(
  db: Pick<PrismaClient, "host" | "service">, access: ProjectAccess, projectId: string
) {
  if (!canReadProject(access, projectId)) return null;
  const [hosts, services] = await Promise.all([
    db.host.groupBy({ by: ["status"], where: { projectId }, _count: { _all: true } }),
    db.service.groupBy({ by: ["status"], where: { host: { projectId } }, _count: { _all: true } }),
  ]);
  return { hosts: statuses(HOST_STATUSES, hosts), services: statuses(HOST_STATUSES, services) };
}
