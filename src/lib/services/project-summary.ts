import type { PrismaClient } from "@prisma/client";

// Derive access from the authenticated caller, never from tool arguments.
type ProjectAccess =
  | { kind: "workspace" }
  | { kind: "projects"; projectIds: ReadonlySet<string> };

export async function readProjectSummary(
  db: Pick<PrismaClient, "project">,
  access: ProjectAccess,
  projectId: string
) {
  if (typeof projectId !== "string" || !projectId.trim()) return null;
  if (access.kind !== "workspace" && !access.projectIds.has(projectId)) return null;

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
