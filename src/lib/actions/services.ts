"use server";

import { recordActivity } from "@/lib/services/activity";

import { requireWorkspaceWrite, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { readServiceGroups } from "@/lib/services/service-groups";
import { prisma } from "@/lib/prisma";
import * as writes from "@/lib/services/service-writes";
import type { ServiceActionState, ServiceGroupKey } from "@/lib/services/service-writes";
export type { ServiceActionState, ServiceGroupKey };

export type { ServiceHostInstance, ServiceGroup } from "@/lib/services/service-groups";

export async function getServicesGrouped(projectId: string) {
  await requireSession();
  return readServiceGroups(prisma, { kind: "workspace" }, projectId);
}

function revalidateServicePaths(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/hosts`);
  revalidatePath(`/projects/${projectId}/services`);
  revalidatePath(`/projects/${projectId}/findings`);
}

export async function renameServiceGroups(
  projectId: string,
  groups: ServiceGroupKey[],
  newServiceName: string
): Promise<ServiceActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.renameServiceGroups(access, projectId, groups, newServiceName);
  if (result.success) {
    await recordActivity(access.userId, "rename_service_groups", projectId);
    revalidateServicePaths(projectId);
  }
  return result;
}

export async function updateServiceStatus(
  projectId: string, hostId: string, serviceId: string, status: string
): Promise<ServiceActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.updateServiceStatus(access, projectId, hostId, serviceId, status);
  if (result.success) {
    await recordActivity(access.userId, "set_service_status", projectId, serviceId);
    revalidatePath(`/projects/${projectId}/hosts/${hostId}`);
    revalidatePath(`/projects/${projectId}/services`);
  }
  return result;
}
