import type { PrismaClient } from "@prisma/client";
import { canReadProject, validId, type ProjectAccess } from "./project-access";

export async function readHosts(
  db: Pick<PrismaClient, "host">,
  access: ProjectAccess,
  projectId: string
) {
  if (!canReadProject(access, projectId)) return [];
  return db.host.findMany({
    where: { projectId },
    orderBy: [{ ip: "asc" }],
    include: {
      _count: {
        select: {
          services: true,
          findings: { where: { finding: { projectId } } },
        },
      },
      services: {
        orderBy: [{ port: "asc" }, { protocol: "asc" }],
        take: 8,
        select: {
          id: true,
          port: true,
          protocol: true,
          serviceName: true,
        },
      },
    },
  });
}

export async function readHost(
  db: Pick<PrismaClient, "host">,
  access: ProjectAccess,
  projectId: string,
  hostId: string
) {
  if (!canReadProject(access, projectId) || !validId(hostId)) return null;
  return db.host.findFirst({
    where: { id: hostId, projectId },
    include: {
      services: {
        orderBy: [{ port: "asc" }, { protocol: "asc" }],
      },
      findings: {
        where: { finding: { projectId } },
        select: {
          status: true,
          finding: {
            select: {
              id: true,
              title: true,
              severity: true,
            },
          },
        },
      },
    },
  });
}

export async function readProjectHostsForPicker(
  db: Pick<PrismaClient, "host">,
  access: ProjectAccess,
  projectId: string
) {
  if (!canReadProject(access, projectId)) return [];
  return db.host.findMany({
    where: { projectId },
    orderBy: { ip: "asc" },
    select: {
      id: true,
      ip: true,
      hostname: true,
      color: true,
      status: true,
    },
  });
}
