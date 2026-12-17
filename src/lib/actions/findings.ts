"use server";

import { recordActivity } from "@/lib/services/activity";

import { requireWorkspaceWrite, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { readFindings, readFinding, readOccurrence } from "@/lib/services/findings";
import { readProjectHostsForPicker } from "@/lib/services/hosts";
import { prisma } from "@/lib/prisma";
import { parseTags } from "@/lib/host-meta";
import { parseReferences } from "@/lib/finding-meta";
import * as writes from "@/lib/services/finding-writes";
import type { FindingActionState } from "@/lib/services/finding-writes";
export type { FindingActionState };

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

export async function getFindings(projectId: string) {
  await requireSession();
  return readFindings(prisma, { kind: "workspace" }, projectId);
}

export async function getFinding(projectId: string, findingId: string) {
  await requireSession();
  return readFinding(prisma, { kind: "workspace" }, projectId, findingId);
}

// Output and source metadata are fetched separately when a result is opened.
export async function getOccurrence(projectId: string, findingId: string, hostId: string) {
  await requireSession();
  return readOccurrence(prisma, { kind: "workspace" }, projectId, findingId, hostId);
}

/** Lightweight host list for link pickers */
export async function getProjectHostsForPicker(projectId: string) {
  await requireSession();
  return readProjectHostsForPicker(prisma, { kind: "workspace" }, projectId);
}

function findingInput(formData: FormData, editing: boolean) {
  const references = String(formData.get("references") ?? "");
  return {
    title: formData.has("title") ? String(formData.get("title")) : undefined,
    description: formData.has("description") ? emptyToNull(formData.get("description")) : undefined,
    severity: String(formData.get("severity") || "medium"),
    status: String(formData.get("status") || "unverified"),
    cvss: parseCvss(formData.get("cvss")),
    references: !formData.has("references") ? undefined : editing
      ? references.split(/\r?\n/).map(value => value.trim()).filter(Boolean)
      : parseReferences(references),
    tags: parseTags(String(formData.get("tags") ?? "")),
    hostIds: parseHostIds(formData),
  };
}

export async function createFinding(
  projectId: string,
  _prev: FindingActionState,
  formData: FormData
): Promise<FindingActionState> {
  const access = await requireWorkspaceWrite();
  const { affectedHostIds, ...result } = await writes.createFinding(access, projectId, findingInput(formData, false));
  if (result.success) {
    await recordActivity(access.userId, "create_finding", projectId, result.findingId);
    revalidateFindingPaths(projectId, affectedHostIds);
  }
  return result;
}

export async function updateFinding(
  projectId: string,
  findingId: string,
  _prev: FindingActionState,
  formData: FormData
): Promise<FindingActionState> {
  const access = await requireWorkspaceWrite();
  const { affectedHostIds, ...result } = await writes.updateFinding(access, projectId, findingId, findingInput(formData, true));
  if (result.success) {
    await recordActivity(access.userId, "update_finding", projectId, findingId);
    revalidatePath(`/projects/${projectId}/findings/${findingId}`);
    revalidateFindingPaths(projectId, affectedHostIds);
  }
  return result;
}

export async function deleteFinding(
  projectId: string,
  findingId: string
): Promise<FindingActionState> {
  const access = await requireWorkspaceWrite();
  const { affectedHostIds, ...result } = await writes.deleteFinding(access, projectId, findingId);
  if (result.success) {
    await recordActivity(access.userId, "delete_finding", projectId, findingId);
    revalidateFindingPaths(projectId, affectedHostIds);
  }
  return result;
}

export async function deleteFindings(
  projectId: string,
  findingIds: string[]
): Promise<FindingActionState & { deleted?: number }> {
  const access = await requireWorkspaceWrite();
  const { affectedHostIds, ...result } = await writes.deleteFindings(access, projectId, findingIds);
  if (result.success) {
    await recordActivity(access.userId, "delete_findings", projectId);
    revalidateFindingPaths(projectId, affectedHostIds);
  }
  return result;
}

export async function updateOccurrence(
  projectId: string, findingId: string, hostId: string, change: unknown
): Promise<FindingActionState> {
  const access = await requireWorkspaceWrite();
  const { affectedHostIds, ...result } = await writes.updateOccurrence(access, projectId, findingId, hostId, change);
  if (result.success) {
    await recordActivity(access.userId, "update_occurrence", projectId, findingId + "/" + hostId);
    revalidatePath(`/projects/${projectId}/findings/${findingId}`);
    revalidateFindingPaths(projectId, affectedHostIds);
  }
  return result;
}

export async function updateFindingSeverity(
  projectId: string,
  findingId: string,
  severity: string
): Promise<FindingActionState> {
  const access = await requireWorkspaceWrite();
  const { affectedHostIds, ...result } = await writes.updateFindingSeverity(access, projectId, findingId, severity);
  if (result.success) {
    await recordActivity(access.userId, "set_finding_severity", projectId, findingId);
    revalidateFindingPaths(projectId, affectedHostIds);
  }
  return result;
}
