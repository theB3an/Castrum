import type { PrismaClient } from "@prisma/client";
import { canReadProject, type ProjectAccess } from "./project-access";

export async function readProjectSummary(
  db: Pick<PrismaClient, "project">,
  access: ProjectAccess,
  projectId: string
) {
  if (!canReadProject(access, projectId)) return null;

  return db.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { hosts: true, findings: true, notes: true } },
    },
  });
}

export async function listProjects(db: Pick<PrismaClient, "project">, access: ProjectAccess) {
  return db.project.findMany({
    where: access.kind === "workspace" ? {} : { id: { in: [...access.projectIds] } },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, name: true, description: true, createdAt: true, updatedAt: true,
      _count: {
        select: {
          hosts: true,
          findings: true,
        },
      },
    },
  });
}
