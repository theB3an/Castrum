import type { PrismaClient } from "@prisma/client";
import type { ServiceProtocol } from "../host-meta";
import { canReadProject, validId, type ProjectAccess } from "./project-access";

type Page = { limit: number; offset: number };

export async function readHostsByPort(
  db: Pick<PrismaClient, "service">,
  access: ProjectAccess,
  projectId: string,
  port: number,
  protocol: ServiceProtocol | undefined,
  { limit, offset }: Page
) {
  if (!canReadProject(access, projectId)) return null;
  const rows = await db.service.findMany({
    where: { port, protocol, host: { projectId } },
    orderBy: [{ host: { ip: "asc" } }, { protocol: "asc" }, { id: "asc" }],
    skip: offset,
    take: limit + 1,
    select: {
      id: true, port: true, protocol: true, serviceName: true,
      status: true,
      host: { select: { id: true, ip: true, hostname: true, status: true } },
    },
  });
  return {
    items: rows.slice(0, limit).map(row => ({
      serviceId: row.id,
      port: row.port,
      protocol: row.protocol,
      serviceName: row.serviceName,
      serviceStatus: row.status,
      host: row.host,
      hostPath: `/projects/${encodeURIComponent(projectId)}/hosts/${encodeURIComponent(row.host.id)}`,
    })),
    nextOffset: rows.length > limit ? offset + limit : null,
  };
}

export async function readHostFindings(
  db: Pick<PrismaClient, "host" | "findingOccurrence">,
  access: ProjectAccess,
  projectId: string,
  host: { hostId?: string; ip?: string },
  { limit, offset }: Page
) {
  if (!canReadProject(access, projectId)) return null;
  const { hostId, ip } = host;
  if ((Boolean(hostId) === Boolean(ip)) || (hostId && !validId(hostId)) || (ip && !validId(ip))) return null;
  const found = await db.host.findFirst({
    where: { id: hostId, ip, projectId },
    select: { id: true, ip: true, hostname: true },
  });
  if (!found) return null;
  const rows = await db.findingOccurrence.findMany({
    where: { hostId: found.id, host: { projectId }, finding: { projectId } },
    orderBy: [{ finding: { updatedAt: "desc" } }, { findingId: "desc" }],
    skip: offset,
    take: limit + 1,
    select: {
      status: true,
      finding: { select: { id: true, title: true, severity: true, updatedAt: true } },
    },
  });
  return {
    host: found,
    items: rows.slice(0, limit).map(row => ({
      ...row.finding,
      reviewStatus: row.status,
      path: `/projects/${encodeURIComponent(projectId)}/findings/${encodeURIComponent(row.finding.id)}?host=${encodeURIComponent(found.id)}`,
    })),
    nextOffset: rows.length > limit ? offset + limit : null,
  };
}

export async function readFindingHosts(
  db: Pick<PrismaClient, "finding" | "findingOccurrence">,
  access: ProjectAccess,
  projectId: string,
  findingId: string,
  { limit, offset }: Page
) {
  if (!canReadProject(access, projectId) || !validId(findingId)) return null;
  const finding = await db.finding.findFirst({
    where: { id: findingId, projectId },
    select: { id: true, title: true, severity: true },
  });
  if (!finding) return null;
  const rows = await db.findingOccurrence.findMany({
    where: { findingId, finding: { projectId }, host: { projectId } },
    orderBy: [{ host: { ip: "asc" } }, { hostId: "asc" }],
    skip: offset,
    take: limit + 1,
    select: { status: true, host: { select: { id: true, ip: true, hostname: true } } },
  });
  return {
    finding,
    items: rows.slice(0, limit).map(row => ({
      hostname: row.host.hostname,
      ip: row.host.ip,
      reviewStatus: row.status,
      hostPath: `/projects/${encodeURIComponent(projectId)}/hosts/${encodeURIComponent(row.host.id)}`,
    })),
    nextOffset: rows.length > limit ? offset + limit : null,
  };
}

export async function readHostServices(
  db: Pick<PrismaClient, "host" | "service">,
  access: ProjectAccess,
  projectId: string,
  host: { hostId?: string; ip?: string },
  { limit, offset }: Page
) {
  if (!canReadProject(access, projectId)) return null;
  const { hostId, ip } = host;
  if (Boolean(hostId) === Boolean(ip) || (hostId && !validId(hostId)) || (ip && !validId(ip))) return null;
  const found = await db.host.findFirst({
    where: { id: hostId, ip, projectId },
    select: { id: true, ip: true, hostname: true },
  });
  if (!found) return null;
  const rows = await db.service.findMany({
    where: { hostId: found.id, host: { projectId } },
    orderBy: [{ port: "asc" }, { protocol: "asc" }, { id: "asc" }],
    skip: offset,
    take: limit + 1,
    select: { port: true, protocol: true, serviceName: true, product: true, version: true, status: true },
  });
  return { host: { hostname: found.hostname, ip: found.ip },
    items: rows.slice(0, limit), nextOffset: rows.length > limit ? offset + limit : null };
}
