"use server";

import { recordActivity } from "@/lib/services/activity";

import { requireWorkspaceWrite, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { readHosts, readHost } from "@/lib/services/hosts";
import { prisma } from "@/lib/prisma";
import { parseTags } from "@/lib/host-meta";
import * as writes from "@/lib/services/host-writes";
import type { HostActionState } from "@/lib/services/host-writes";
export type { HostActionState };

function emptyToNull(v: FormDataEntryValue | null): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length ? s : null;
}

function revalidateHostPaths(projectId: string, hostId?: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/hosts`);
  revalidatePath(`/projects/${projectId}/findings`);
  if (hostId) {
    revalidatePath(`/projects/${projectId}/hosts/${hostId}`);
  }
  revalidatePath("/projects");
  revalidatePath("/");
}

export async function getHosts(projectId: string) {
  await requireSession();
  return readHosts(prisma, { kind: "workspace" }, projectId);
}

export async function getHost(projectId: string, hostId: string) {
  await requireSession();
  return readHost(prisma, { kind: "workspace" }, projectId, hostId);
}

function hostInput(formData: FormData) {
  return {
    ip: String(formData.get("ip") ?? ""),
    hostname: emptyToNull(formData.get("hostname")),
    os: emptyToNull(formData.get("os")),
    status: String(formData.get("status") || "new"),
    tags: parseTags(String(formData.get("tags") ?? "")),
    notes: emptyToNull(formData.get("notes")),
  };
}

function serviceInput(formData: FormData) {
  return {
    port: formData.get("port"),
    protocol: String(formData.get("protocol") || "tcp"),
    serviceName: emptyToNull(formData.get("serviceName")),
    product: emptyToNull(formData.get("product")),
    version: emptyToNull(formData.get("version")),
    banner: emptyToNull(formData.get("banner")),
    status: String(formData.get("status") || "new"),
    notes: emptyToNull(formData.get("notes")),
  };
}

export async function createHost(
  projectId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const port = emptyToNull(formData.get("port"));
  const firstService = port
    ? { ...serviceInput(formData), port, status: "new", banner: null, notes: null }
    : undefined;
  const result = await writes.createHost(access, projectId, hostInput(formData), firstService);
  if (result.success) {
    await recordActivity(access.userId, "create_host", projectId, result.hostId);
    revalidateHostPaths(projectId, result.hostId);
  }
  return result;
}

export async function updateHost(
  projectId: string,
  hostId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.updateHost(access, projectId, hostId, hostInput(formData));
  if (result.success) {
    await recordActivity(access.userId, "update_host", projectId, hostId);
    revalidateHostPaths(projectId, hostId);
  }
  return result;
}

export async function deleteHost(
  projectId: string,
  hostId: string
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.deleteHost(access, projectId, hostId);
  if (result.success) {
    await recordActivity(access.userId, "delete_host", projectId, hostId);
    revalidateHostPaths(projectId);
  }
  return result;
}

export async function deleteHosts(
  projectId: string,
  hostIds: string[]
): Promise<HostActionState & { deleted?: number }> {
  const access = await requireWorkspaceWrite();
  const result = await writes.deleteHosts(access, projectId, hostIds);
  if (result.success) {
    await recordActivity(access.userId, "delete_hosts", projectId);
    revalidateHostPaths(projectId);
  }
  return result;
}

export async function updateHostStatus(
  projectId: string,
  hostId: string,
  status: string
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.updateHostStatus(access, projectId, hostId, status);
  if (result.success) {
    await recordActivity(access.userId, "set_host_status", projectId, hostId);
    revalidateHostPaths(projectId, hostId);
  }
  return result;
}

export async function createService(
  projectId: string,
  hostId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.createService(access, projectId, hostId, serviceInput(formData));
  if (result.success) {
    await recordActivity(access.userId, "create_service", projectId, result.serviceId);
    revalidateHostPaths(projectId, hostId);
  }
  return result;
}

export async function updateService(
  projectId: string,
  hostId: string,
  serviceId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.updateService(access, projectId, hostId, serviceId, serviceInput(formData));
  if (result.success) {
    await recordActivity(access.userId, "update_service", projectId, serviceId);
    revalidateHostPaths(projectId, hostId);
  }
  return result;
}

export async function deleteService(
  projectId: string,
  hostId: string,
  serviceId: string
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.deleteService(access, projectId, hostId, serviceId);
  if (result.success) {
    await recordActivity(access.userId, "delete_service", projectId, serviceId);
    revalidateHostPaths(projectId, hostId);
  }
  return result;
}

export async function updateAssetNotes(
  projectId: string, hostId: string, serviceId: string | null, notes: string
): Promise<HostActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.updateAssetNotes(access, projectId, hostId, serviceId, notes);
  if (result.success) {
    await recordActivity(access.userId, "update_notes", projectId, serviceId ?? hostId);
    revalidatePath(`/projects/${projectId}/hosts/${hostId}`);
    if (serviceId) revalidatePath(`/projects/${projectId}/services`);
  }
  return result;
}
