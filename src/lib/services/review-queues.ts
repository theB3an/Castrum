import type { PrismaClient } from "@prisma/client";
import { FINDING_SEVERITIES, type FindingSeverity, type FindingStatus } from "../finding-meta";
import { HOST_STATUSES, type HostStatus } from "../host-meta";
import { canReadProject, type ProjectAccess } from "./project-access";

type Page = { limit: number; offset: number };
type Workflow = Page & { status?: HostStatus | "other" };

function newest({ limit, offset }: Page) {
  return {
    orderBy: [{ updatedAt: "desc" as const }, { id: "desc" as const }],
    skip: offset,
    take: limit + 1,
  };
}

function page<T>(rows: T[], { limit, offset }: Page) {
  return { items: rows.slice(0, limit), nextOffset: rows.length > limit ? offset + limit : null };
}

export async function readFindingQueue(
  db: Pick<PrismaClient, "finding">, access: ProjectAccess, projectId: string,
  options: Page & { severity?: FindingSeverity; status?: FindingStatus; title?: string }
) {
  if (!canReadProject(access, projectId)) return null;
  // Match and count the same reviews. Unlinked findings only appear without a status filter.
  const reviews = { host: { projectId }, status: options.status };
  const rows = await db.finding.findMany({
    ...newest(options),
    where: {
      projectId, severity: options.severity,
      title: options.title ? { contains: options.title, mode: "insensitive" } : undefined,
      hosts: options.status ? { some: reviews } : undefined,
    },
    select: {
      id: true, title: true, severity: true, updatedAt: true,
      _count: { select: { hosts: { where: reviews } } },
    },
  });
  return page(rows.map(({ id, title, severity, updatedAt, _count }) => ({
    id, title, updatedAt,
    severity: FINDING_SEVERITIES.some(label => label === severity) ? severity : "other",
    matchingReviews: _count.hosts,
    path: `/projects/${encodeURIComponent(projectId)}/findings/${encodeURIComponent(id)}`,
  })), options);
}

function workflowFilter(status: Workflow["status"]) {
  return status === "other" ? { notIn: [...HOST_STATUSES] } : status;
}

function workflowItem({ id, status, updatedAt }: { id: string; status: string; updatedAt: Date }) {
  return { id, updatedAt, status: HOST_STATUSES.some(label => label === status) ? status : "other" };
}

export async function readHostQueue(
  db: Pick<PrismaClient, "host">, access: ProjectAccess, projectId: string, options: Workflow
) {
  if (!canReadProject(access, projectId)) return null;
  const rows = await db.host.findMany({
    ...newest(options),
    where: { projectId, status: workflowFilter(options.status) },
    select: { id: true, status: true, updatedAt: true },
  });
  return page(rows.map(workflowItem), options);
}

export async function readServiceQueue(
  db: Pick<PrismaClient, "service">, access: ProjectAccess, projectId: string, options: Workflow
) {
  if (!canReadProject(access, projectId)) return null;
  const rows = await db.service.findMany({
    ...newest(options),
    where: { host: { projectId }, status: workflowFilter(options.status) },
    select: { id: true, status: true, updatedAt: true },
  });
  return page(rows.map(workflowItem), options);
}
