import { validId } from "./project-access";
import { validWriteTarget, type WorkspaceWrite } from "./workspace-write";
import { z } from "zod";
import { FINDING_SEVERITIES, FINDING_STATUSES } from "../finding-meta";

export type FindingActionState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  findingId?: string;
};

const findingSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(300),
  description: z.string().max(20000).optional().nullable(),
  severity: z.enum(FINDING_SEVERITIES),
  status: z.enum(FINDING_STATUSES).default("unverified"),
  cvss: z
    .number()
    .min(0)
    .max(10)
    .optional()
    .nullable(),
  references: z.array(z.string().max(500)).max(32).default([]),
  tags: z.array(z.string().max(64)).max(32).default([]),
  hostIds: z.array(z.string().min(1)).default([]),
});

type FindingResult = FindingActionState & { affectedHostIds?: string[] };

async function assertProjectHosts(prisma: WorkspaceWrite["db"], projectId: string, hostIds: string[]) {
  if (hostIds.length === 0) return [] as string[];
  const hosts = await prisma.host.findMany({
    where: { projectId, id: { in: hostIds } },
    select: { id: true },
  });
  return hosts.map((h) => h.id);
}

export async function createFinding(
  access: WorkspaceWrite,
  projectId: string,
  raw: unknown
): Promise<FindingResult> {
  if (!validWriteTarget(access, projectId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) return { error: "Project not found" };

  const parsed = findingSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  const hostIds = await assertProjectHosts(prisma, projectId, parsed.data.hostIds);

  try {
    const finding = await prisma.finding.create({
      data: {
        projectId,
        title: parsed.data.title.trim(),
        description: parsed.data.description,
        severity: parsed.data.severity,
        cvss: parsed.data.cvss,
        references: parsed.data.references,
        tags: parsed.data.tags,
        hosts: hostIds.length
          ? {
              create: hostIds.map(hostId => ({ hostId, status: parsed.data.status })),
            }
          : undefined,
      },
    });

    return { success: true, affectedHostIds: hostIds, findingId: finding.id };
  } catch (e) {
    console.error("createFinding failed:", e);
    return { error: "Failed to create finding" };
  }
}

export async function updateFinding(
  access: WorkspaceWrite,
  projectId: string,
  findingId: string,
  raw: unknown
): Promise<FindingResult> {
  if (!validWriteTarget(access, projectId, findingId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const existing = await prisma.finding.findFirst({
    where: { id: findingId, projectId },
    include: { hosts: { select: { hostId: true } } },
  });
  if (!existing) return { error: "Finding not found" };

  // Existing imports may exceed the manual-entry limits. A host-link or tag
  // edit must not reject or shorten a report's title, description or references.
  const editSchema = findingSchema.partial({ title: true, description: true, references: true })
    .extend({ hostIds: z.array(z.string().min(1)) });
  const schema = existing.pluginId ? editSchema.extend({
    title: z.string().trim().min(1).optional(),
    description: z.string().nullable().optional(),
    references: z.array(z.string()).optional(),
  }) : editSchema;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  const hostIds = await assertProjectHosts(prisma, projectId, parsed.data.hostIds);
  if (hostIds.length !== new Set(parsed.data.hostIds).size) return { error: "Host not found" };
  const previousHostIds = existing.hosts.map((h) => h.hostId);

  try {
    const retained = new Set(hostIds);
    const removed = previousHostIds.filter(id => !retained.has(id));
    await prisma.finding.update({
      where: { id: findingId, projectId },
      data: {
        title: parsed.data.title?.trim(),
        description: parsed.data.description,
        severity: parsed.data.severity,
        cvss: parsed.data.cvss,
        references: parsed.data.references,
        tags: parsed.data.tags,
        hosts: {
          deleteMany: { hostId: { in: removed } },
          createMany: { data: hostIds.map(hostId => ({ hostId })), skipDuplicates: true },
        },
      },
    });
    return {
      success: true,
      affectedHostIds: [...new Set([...previousHostIds, ...hostIds])],
      findingId,
    };
  } catch (e) {
    console.error("updateFinding failed:", e);
    return { error: "Failed to update finding" };
  }
}

export async function deleteFinding(
  access: WorkspaceWrite,
  projectId: string,
  findingId: string
): Promise<FindingResult> {
  if (!validWriteTarget(access, projectId, findingId)) return { error: "Invalid write target." };
  const prisma = access.db;
  try {
    const existing = await prisma.finding.findFirst({
      where: { id: findingId, projectId },
      include: { hosts: { select: { hostId: true } } },
    });
    if (!existing) return { error: "Finding not found" };

    await prisma.finding.delete({ where: { id: findingId, projectId } });
    return { success: true, affectedHostIds: existing.hosts.map((h) => h.hostId) };
  } catch (e) {
    console.error("deleteFinding failed:", e);
    return { error: "Failed to delete finding" };
  }
}

export async function deleteFindings(
  access: WorkspaceWrite,
  projectId: string,
  findingIds: string[]
): Promise<FindingResult & { deleted?: number }> {
  if (!validWriteTarget(access, projectId)) return { error: "Invalid write target." };
  const prisma = access.db;
  if (!Array.isArray(findingIds) || !findingIds.every(validId)) return { error: "Invalid selection." };
  const ids = Array.from(new Set(findingIds.filter(Boolean)));
  if (ids.length === 0) {
    return { error: "No findings selected" };
  }

  try {
    const existing = await prisma.finding.findMany({
      where: { projectId, id: { in: ids } },
      include: { hosts: { select: { hostId: true } } },
    });
    if (existing.length === 0) {
      return { error: "No matching findings found" };
    }

    const hostIds = [
      ...new Set(existing.flatMap((f) => f.hosts.map((h) => h.hostId))),
    ];
    const result = await prisma.finding.deleteMany({
      where: {
        projectId,
        id: { in: existing.map((f) => f.id) },
      },
    });

    return { success: true, affectedHostIds: hostIds, deleted: result.count };
  } catch (e) {
    console.error("deleteFindings failed:", e);
    return { error: "Failed to delete findings" };
  }
}

export async function updateOccurrence(
  access: WorkspaceWrite,
  projectId: string,
  findingId: string,
  hostId: string,
  change: unknown
): Promise<FindingResult> {
  if (!validWriteTarget(access, projectId, findingId, hostId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const parsed = z.union([
    z.object({ status: z.enum(FINDING_STATUSES) }).strict(),
    z.object({ notes: z.string().trim().max(20000) }).strict(),
  ]).safeParse(change);
  if (!parsed.success || !projectId || !findingId || !hostId) return { error: "Invalid occurrence update" };
  const data = "status" in parsed.data
    ? { status: parsed.data.status, statusChangedAt: new Date() }
    : { notes: parsed.data.notes || null };
  try {
    const changed = await prisma.$transaction(async tx => {
      const result = await tx.findingOccurrence.updateMany({
        where: { findingId, hostId, host: { projectId }, finding: { projectId } },
        data,
      });
      if (result.count) await tx.finding.update({
        where: { id: findingId, projectId }, data: { updatedAt: new Date() },
      });
      return result.count;
    });
    if (!changed) return { error: "Occurrence no longer linked" };
    return { success: true, affectedHostIds: [hostId] };
  } catch {
    return { error: "Could not save this occurrence" };
  }
}

export async function updateFindingSeverity(
  access: WorkspaceWrite,
  projectId: string,
  findingId: string,
  severity: string
): Promise<FindingResult> {
  if (!validWriteTarget(access, projectId, findingId)) return { error: "Invalid write target." };
  const prisma = access.db;
  if (
    !FINDING_SEVERITIES.includes(severity as (typeof FINDING_SEVERITIES)[number])
  ) {
    return { error: "Invalid severity" };
  }

  try {
    const existing = await prisma.finding.findFirst({
      where: { id: findingId, projectId },
      include: { hosts: { select: { hostId: true } } },
    });
    if (!existing) return { error: "Finding not found" };

    await prisma.finding.update({
      where: { id: findingId, projectId },
      data: { severity },
    });

    return { success: true, affectedHostIds: existing.hosts.map((h) => h.hostId), findingId };
  } catch (e) {
    console.error("updateFindingSeverity failed:", e);
    return { error: "Failed to update severity" };
  }
}
