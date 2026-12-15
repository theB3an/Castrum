import type { PrismaClient } from "@prisma/client";
import { canReadProject, validId, type ProjectAccess } from "./project-access";

const hostSummary = { id: true, ip: true, hostname: true } as const;

export async function readFindings(
  db: Pick<PrismaClient, "finding">,
  access: ProjectAccess,
  projectId: string
) {
  if (!canReadProject(access, projectId)) return [];
  return db.finding.findMany({
    where: { projectId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, title: true, description: true, severity: true, cvss: true,
      tags: true, updatedAt: true, pluginId: true,
      hosts: { where: { host: { projectId } }, select: { status: true, host: { select: hostSummary } } },
    },
  });
}

export async function readFinding(
  db: Pick<PrismaClient, "finding">,
  access: ProjectAccess,
  projectId: string,
  findingId: string
) {
  if (!canReadProject(access, projectId) || !validId(findingId)) return null;
  return db.finding.findFirst({
    where: { id: findingId, projectId },
    include: {
      hosts: {
        where: { host: { projectId } },
        orderBy: { host: { ip: "asc" } },
        select: {
          host: { select: hostSummary },
          status: true,
          firstSeen: true,
          lastImported: true,
          statusChangedAt: true,
          services: {
            where: { service: { host: { projectId } } },
            orderBy: { service: { port: "asc" } },
            select: { service: { select: { port: true, protocol: true, serviceName: true } } },
          },
        },
      },
    },
  });
}

export async function readOccurrence(
  db: Pick<PrismaClient, "findingOccurrence">,
  access: ProjectAccess,
  projectId: string,
  findingId: string,
  hostId: string
) {
  if (!canReadProject(access, projectId) || !validId(findingId) || !validId(hostId)) return null;
  return db.findingOccurrence.findFirst({
    where: { findingId, hostId, finding: { projectId }, host: { projectId } },
    select: {
      notes: true,
      results: {
        orderBy: { position: "asc" },
        select: {
          id: true, port: true, protocol: true, serviceName: true, hostStart: true,
          hostEnd: true, metadataId: true,
        },
      },
    },
  });
}
