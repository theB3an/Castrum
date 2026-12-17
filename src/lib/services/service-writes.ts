import { logError } from "../log-error";
import { HOST_STATUSES } from "../host-meta";
import { validWriteTarget, type WorkspaceWrite } from "./workspace-write";
import { z } from "zod";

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

/**
 * Rename/combine service groups by updating serviceName on all matching rows.
 * Use to merge e.g. 443/tcp "www" + 443/tcp "https" → "https".
 * Groups should typically share the same port+protocol when combining.
 */
export async function renameServiceGroups(
  access: WorkspaceWrite,
  projectId: string,
  groups: ServiceGroupKey[],
  newServiceName: string
): Promise<ServiceActionState> {
  if (!validWriteTarget(access, projectId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const selection = z.array(z.object({
    port: z.number().int().min(0).max(65535),
    protocol: z.string().min(1),
    serviceName: z.string().nullable(),
  }));
  if (!selection.safeParse(groups).success || typeof newServiceName !== "string") {
    return { error: "Invalid service selection" };
  }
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

    const result = await prisma.service.updateMany({
      where: { host: { projectId }, OR: orClause },
      data: { serviceName: nextName },
    });
    if (!result.count) return { error: "No matching services found" };
    return { success: true, updated: result.count };
  } catch (e) {
    logError("renameServiceGroups", e);
    return { error: "Failed to rename services" };
  }
}

export async function updateServiceStatus(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string,
  serviceId: string,
  status: string
): Promise<ServiceActionState> {
  if (!validWriteTarget(access, projectId, hostId, serviceId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const parsed = z.enum(HOST_STATUSES).safeParse(status);
  if (!parsed.success) return { error: "Invalid service or status." };
  const result = await prisma.service.updateMany({
    where: { id: serviceId, hostId, host: { projectId } },
    data: { status: parsed.data },
  });
  return result.count ? { success: true } : { error: "Service not found." };
}
