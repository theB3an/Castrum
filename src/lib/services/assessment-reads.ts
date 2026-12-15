import type { PrismaClient } from "@prisma/client";
import { canReadProject, validId, type ProjectAccess } from "./project-access";

type Page = { limit: number; offset: number };
const paged = ({ limit, offset }: Page) => ({ skip: offset, take: limit + 1 });
const page = <T>(items: T[], { limit, offset }: Page) => ({
  items: items.slice(0, limit), nextOffset: items.length > limit ? offset + limit : null,
});

export async function readFindingDetails(
  db: Pick<PrismaClient, "finding">, access: ProjectAccess, projectId: string, findingId: string
) {
  if (!canReadProject(access, projectId) || !validId(findingId)) return null;
  return db.finding.findFirst({
    where: { id: findingId, projectId },
    select: {
      id: true, title: true, description: true, severity: true, cvss: true,
      references: true, tags: true, pluginId: true, createdAt: true, updatedAt: true,
      notes: { where: { OR: [{ projectId }, { projectId: null }] },
        orderBy: { createdAt: "desc" }, take: 20, select: { content: true, createdAt: true } },
    },
  });
}

export async function readHostDetails(
  db: Pick<PrismaClient, "host">, access: ProjectAccess, projectId: string,
  host: { hostId?: string; ip?: string }
) {
  if (!canReadProject(access, projectId) || Boolean(host.hostId) === Boolean(host.ip)) return null;
  return db.host.findFirst({
    where: { id: host.hostId, ip: host.ip, projectId },
    select: { id: true, ip: true, hostname: true, os: true, status: true,
      tags: true, notes: true, createdAt: true, updatedAt: true },
  });
}

export async function readServiceDetails(
  db: Pick<PrismaClient, "service">, access: ProjectAccess, projectId: string, serviceId: string
) {
  if (!canReadProject(access, projectId) || !validId(serviceId)) return null;
  return db.service.findFirst({
    where: { id: serviceId, host: { projectId } },
    select: { id: true, port: true, protocol: true, serviceName: true,
      product: true, version: true, banner: true, status: true, notes: true,
      createdAt: true, updatedAt: true,
      host: { select: { id: true, ip: true, hostname: true } } },
  });
}

export async function readReviewDetails(
  db: Pick<PrismaClient, "findingOccurrence">, access: ProjectAccess,
  projectId: string, findingId: string, hostId: string
) {
  if (!canReadProject(access, projectId) || !validId(findingId) || !validId(hostId)) return null;
  return db.findingOccurrence.findFirst({
    where: { findingId, hostId, finding: { projectId }, host: { projectId } },
    select: { status: true, notes: true, firstSeen: true, lastImported: true,
      statusChangedAt: true,
      finding: { select: { id: true, title: true, severity: true } },
      host: { select: { ip: true, hostname: true } },
      services: { where: { service: { hostId, host: { projectId } } },
        take: 50, orderBy: { service: { port: "asc" } },
        select: { service: { select: { id: true, port: true, protocol: true, serviceName: true } } } },
    },
  });
}

export async function readServiceFindings(
  db: Pick<PrismaClient, "service" | "findingService">, access: ProjectAccess,
  projectId: string, serviceId: string, options: Page
) {
  if (!canReadProject(access, projectId) || !validId(serviceId)) return null;
  const service = await db.service.findFirst({
    where: { id: serviceId, host: { projectId } },
    select: { id: true, hostId: true, port: true, protocol: true,
      host: { select: { ip: true, hostname: true } } },
  });
  if (!service) return null;
  const rows = await db.findingService.findMany({
    where: { serviceId, hostId: service.hostId, service: { host: { projectId } },
      occurrence: { finding: { projectId }, host: { projectId } } },
    orderBy: [{ occurrence: { finding: { updatedAt: "desc" } } }, { findingId: "desc" }],
    ...paged(options),
    select: { occurrence: { select: { status: true,
      finding: { select: { id: true, title: true, severity: true } } } } },
  });
  return { service: { id: service.id, port: service.port, protocol: service.protocol, host: service.host },
    ...page(rows.map(row => ({ ...row.occurrence.finding,
    reviewStatus: row.occurrence.status })), options) };
}

export async function searchProject(
  db: Pick<PrismaClient, "host" | "service" | "finding">, access: ProjectAccess,
  projectId: string, kind: "hosts" | "services" | "findings", query: string, options: Page
) {
  if (!canReadProject(access, projectId)) return null;
  const contains = { contains: query, mode: "insensitive" as const };
  if (kind === "hosts") {
    const rows = await db.host.findMany({ where: { projectId, OR: [{ ip: contains }, { hostname: contains }, { os: contains }] },
      orderBy: [{ ip: "asc" }, { id: "asc" }], ...paged(options),
      select: { id: true, ip: true, hostname: true, os: true, status: true } });
    return { kind, ...page(rows, options) };
  }
  if (kind === "services") {
    const rows = await db.service.findMany({ where: { host: { projectId }, OR: [
      { serviceName: contains }, { product: contains }, { version: contains }] },
      orderBy: [{ host: { ip: "asc" } }, { port: "asc" }, { id: "asc" }], ...paged(options),
      select: { id: true, port: true, protocol: true, serviceName: true, product: true, version: true,
        host: { select: { ip: true, hostname: true } } } });
    return { kind, ...page(rows, options) };
  }
  const rows = await db.finding.findMany({ where: { projectId, OR: [{ title: contains }, { description: contains }] },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }], ...paged(options),
    select: { id: true, title: true, severity: true, updatedAt: true } });
  return { kind, ...page(rows, options) };
}
