"use server";

import { requireMutation, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { parseTags } from "@/lib/host-meta";
import {
  FINDING_SEVERITIES,
  FINDING_STATUSES,
  parseReferences,
} from "@/lib/finding-meta";
import { z } from "zod";

export type FindingActionState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  findingId?: string;
};

const findingSchema = z.object({
  title: z.string().min(1, "Title is required").max(300),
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

function emptyToNull(v: FormDataEntryValue | null): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length ? s : null;
}

function parseCvss(raw: FormDataEntryValue | null): number | null {
  const s = emptyToNull(raw);
  if (s == null) return null;
  const n = Number(s);
  if (Number.isNaN(n)) return null;
  return n;
}

function parseHostIds(formData: FormData): string[] {
  const multi = formData.getAll("hostIds").map(String).filter(Boolean);
  if (multi.length) return multi;
  // also accept comma-separated hidden field
  const joined = emptyToNull(formData.get("hostIdsCsv"));
  if (!joined) return [];
  return joined.split(",").map((s) => s.trim()).filter(Boolean);
}

function revalidateFindingPaths(projectId: string, hostIds: string[] = []) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/findings`);
  revalidatePath(`/projects/${projectId}/hosts`);
  for (const hostId of hostIds) {
    revalidatePath(`/projects/${projectId}/hosts/${hostId}`);
  }
  revalidatePath("/projects");
  revalidatePath("/");
}

async function assertProjectHosts(projectId: string, hostIds: string[]) {
  if (hostIds.length === 0) return [] as string[];
  const hosts = await prisma.host.findMany({
    where: { projectId, id: { in: hostIds } },
    select: { id: true },
  });
  return hosts.map((h) => h.id);
}

const hostSummary = { id: true, ip: true, hostname: true } as const;

export async function getFindings(projectId: string) {
  await requireSession();
  return prisma.finding.findMany({
    where: { projectId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, title: true, description: true, severity: true, cvss: true,
      tags: true, updatedAt: true, pluginId: true,
      hosts: { select: { status: true, host: { select: hostSummary } } },
    },
  });
}

export async function getFinding(projectId: string, findingId: string) {
  await requireSession();
  return prisma.finding.findFirst({
    where: { id: findingId, projectId },
    include: {
      hosts: {
        orderBy: { host: { ip: "asc" } },
        select: {
          host: { select: hostSummary },
          status: true,
          firstSeen: true,
          lastImported: true,
          statusChangedAt: true,
          services: {
            orderBy: { service: { port: "asc" } },
            select: { service: { select: { port: true, protocol: true, serviceName: true } } },
          },
        },
      },
    },
  });
}

// Output and source metadata are fetched separately when a result is opened.
export async function getOccurrence(projectId: string, findingId: string, hostId: string) {
  await requireSession();
  return prisma.findingOccurrence.findFirst({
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

/** Lightweight host list for link pickers */
export async function getProjectHostsForPicker(projectId: string) {
  await requireSession();
  return prisma.host.findMany({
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

export async function createFinding(
  projectId: string,
  _prev: FindingActionState,
  formData: FormData
): Promise<FindingActionState> {
  await requireMutation();
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) return { error: "Project not found" };

  const hostIdsRaw = parseHostIds(formData);
  const raw = {
    title: String(formData.get("title") ?? ""),
    description: emptyToNull(formData.get("description")),
    severity: String(formData.get("severity") || "medium"),
    status: String(formData.get("status") || "unverified"),
    cvss: parseCvss(formData.get("cvss")),
    references: parseReferences(String(formData.get("references") ?? "")),
    tags: parseTags(String(formData.get("tags") ?? "")),
    hostIds: hostIdsRaw,
  };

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

  const hostIds = await assertProjectHosts(projectId, parsed.data.hostIds);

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

    revalidateFindingPaths(projectId, hostIds);
    return { success: true, findingId: finding.id };
  } catch (e) {
    console.error("createFinding failed:", e);
    return { error: "Failed to create finding" };
  }
}

export async function updateFinding(
  projectId: string,
  findingId: string,
  _prev: FindingActionState,
  formData: FormData
): Promise<FindingActionState> {
  await requireMutation();
  const existing = await prisma.finding.findFirst({
    where: { id: findingId, projectId },
    include: { hosts: { select: { hostId: true } } },
  });
  if (!existing) return { error: "Finding not found" };

  const hostIdsRaw = parseHostIds(formData);
  const raw = {
    title: String(formData.get("title") ?? existing.title),
    description: formData.has("description") ? emptyToNull(formData.get("description")) : existing.description,
    severity: String(formData.get("severity") || "medium"),
    status: String(formData.get("status") || "unverified"),
    cvss: parseCvss(formData.get("cvss")),
    references: formData.has("references")
      ? String(formData.get("references")).split(/\r?\n/).map(value => value.trim()).filter(Boolean)
      : existing.references,
    tags: parseTags(String(formData.get("tags") ?? "")),
    hostIds: hostIdsRaw,
  };

  // Existing imports may exceed the manual-entry limits. A host-link or tag
  // edit must not reject or shorten a report's title, description or references.
  const schema = existing.pluginId ? findingSchema.extend({
    title: z.string().trim().min(1),
    description: z.string().nullable(),
    references: z.array(z.string()),
  }) : findingSchema;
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

  const hostIds = await assertProjectHosts(projectId, parsed.data.hostIds);
  const previousHostIds = existing.hosts.map((h) => h.hostId);

  try {
    const retained = new Set(hostIds);
    const removed = previousHostIds.filter(id => !retained.has(id));
    await prisma.finding.update({
      where: { id: findingId, projectId },
      data: {
        title: formData.has("title") ? parsed.data.title.trim() : undefined,
        description: formData.has("description") ? parsed.data.description : undefined,
        severity: parsed.data.severity,
        cvss: parsed.data.cvss,
        references: formData.has("references") ? parsed.data.references : undefined,
        tags: parsed.data.tags,
        hosts: {
          deleteMany: { hostId: { in: removed } },
          createMany: { data: hostIds.map(hostId => ({ hostId })), skipDuplicates: true },
        },
      },
    });
    revalidatePath(`/projects/${projectId}/findings/${findingId}`);
    revalidateFindingPaths(projectId, [
      ...new Set([...previousHostIds, ...hostIds]),
    ]);
    return { success: true, findingId };
  } catch (e) {
    console.error("updateFinding failed:", e);
    return { error: "Failed to update finding" };
  }
}

export async function deleteFinding(
  projectId: string,
  findingId: string
): Promise<FindingActionState> {
  await requireMutation();
  try {
    const existing = await prisma.finding.findFirst({
      where: { id: findingId, projectId },
      include: { hosts: { select: { hostId: true } } },
    });
    if (!existing) return { error: "Finding not found" };

    await prisma.finding.delete({ where: { id: findingId } });
    revalidateFindingPaths(
      projectId,
      existing.hosts.map((h) => h.hostId)
    );
    return { success: true };
  } catch (e) {
    console.error("deleteFinding failed:", e);
    return { error: "Failed to delete finding" };
  }
}

export async function deleteFindings(
  projectId: string,
  findingIds: string[]
): Promise<FindingActionState & { deleted?: number }> {
  await requireMutation();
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

    revalidateFindingPaths(projectId, hostIds);
    return { success: true, deleted: result.count };
  } catch (e) {
    console.error("deleteFindings failed:", e);
    return { error: "Failed to delete findings" };
  }
}

export async function updateOccurrence(
  projectId: string, findingId: string, hostId: string, change: unknown
): Promise<FindingActionState> {
  await requireMutation();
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
    revalidatePath(`/projects/${projectId}/findings/${findingId}`);
    revalidateFindingPaths(projectId, [hostId]);
    return { success: true };
  } catch {
    return { error: "Could not save this occurrence" };
  }
}

export async function updateFindingSeverity(
  projectId: string,
  findingId: string,
  severity: string
): Promise<FindingActionState> {
  await requireMutation();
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
      where: { id: findingId },
      data: { severity },
    });

    revalidateFindingPaths(
      projectId,
      existing.hosts.map((h) => h.hostId)
    );
    return { success: true, findingId };
  } catch (e) {
    console.error("updateFindingSeverity failed:", e);
    return { error: "Failed to update severity" };
  }
}
