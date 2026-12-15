"use server";

import { requireMutation, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { readServiceGroups } from "@/lib/services/service-groups";
import { prisma } from "@/lib/prisma";
import { setServiceStatus } from "@/lib/service-status";

export type ServiceActionState = {
  success?: boolean;
  error?: string;
  updated?: number;
};

export type ServiceGroupKey = {
  port: number;
  protocol: string;
  serviceName: string | null;
};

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

/**
 * Rename/combine service groups by updating serviceName on all matching rows.
 * Use to merge e.g. 443/tcp "www" + 443/tcp "https" → "https".
 * Groups should typically share the same port+protocol when combining.
 */
export async function renameServiceGroups(
  projectId: string,
  groups: ServiceGroupKey[],
  newServiceName: string
): Promise<ServiceActionState> {
  await requireMutation();
  if (!groups.length) {
    return { error: "No service groups selected" };
  }

  const nextName = newServiceName.trim() || null;
  if (nextName && nextName.length > 120) {
    return { error: "Service name is too long" };
  }

  // Normalize protocols
  const normalized = groups.map((g) => ({
    port: g.port,
    protocol: g.protocol.toLowerCase(),
    serviceName: g.serviceName?.trim() || null,
  }));

  // Same port+protocol required when renaming multiple groups (combine case)
  if (normalized.length > 1) {
    const port = normalized[0].port;
    const protocol = normalized[0].protocol;
    if (
      normalized.some((g) => g.port !== port || g.protocol !== protocol)
    ) {
      return {
        error:
          "Can only combine groups that share the same port and protocol (e.g. 443/tcp www + 443/tcp https)",
      };
    }
  }

  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) return { error: "Project not found" };

    // Collect matching service IDs in this project
    const orClause = normalized.map((g) => ({
      port: g.port,
      protocol: g.protocol,
      ...(g.serviceName == null
        ? { OR: [{ serviceName: null }, { serviceName: "" }] }
        : { serviceName: g.serviceName }),
    }));

    const matches = await prisma.service.findMany({
      where: {
        host: { projectId },
        OR: orClause,
      },
      select: { id: true },
    });

    if (matches.length === 0) {
      return { error: "No matching services found" };
    }

    const result = await prisma.service.updateMany({
      where: { id: { in: matches.map((m) => m.id) } },
      data: { serviceName: nextName },
    });

    revalidateServicePaths(projectId);
    return { success: true, updated: result.count };
  } catch (e) {
    console.error("renameServiceGroups failed:", e);
    return { error: "Failed to rename services" };
  }
}

export async function updateServiceStatus(
  projectId: string, hostId: string, serviceId: string, status: string
): Promise<ServiceActionState> {
  await requireMutation();
  const result = await setServiceStatus({ projectId, hostId, serviceId, status });
  if (result.success) {
    revalidatePath(`/projects/${projectId}/hosts/${hostId}`);
    revalidatePath(`/projects/${projectId}/services`);
  }
  return result;
}
