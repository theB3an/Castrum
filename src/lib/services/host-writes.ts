import { validId } from "./project-access";
import { validWriteTarget, type WorkspaceWrite } from "./workspace-write";
import { z } from "zod";
import { Prisma } from "@prisma/client";

export type HostActionState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  hostId?: string;
  serviceId?: string;
};

const hostSchema = z.object({
  ip: z
    .string()
    .trim()
    .min(1, "IP or address is required")
    .max(120, "Address is too long"),
  hostname: z.string().max(255).optional().nullable(),
  os: z.string().max(255).optional().nullable(),
  status: z.string().min(1).max(64).default("new"),
  tags: z.array(z.string().max(64)).max(32).default([]),
  notes: z.string().max(10000).optional().nullable(),
});

const serviceSchema = z.object({
  port: z.coerce.number().int().min(0).max(65535),
  protocol: z.enum(["tcp", "udp"]).default("tcp"),
  serviceName: z.string().max(120).optional().nullable(),
  product: z.string().max(255).optional().nullable(),
  version: z.string().max(120).optional().nullable(),
  banner: z.string().max(4000).optional().nullable(),
  status: z.string().min(1).max(64).default("new"),
  notes: z.string().max(10000).optional().nullable(),
});

function uniqueHostError(e: unknown): string | null {
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    e.code === "P2002"
  ) {
    return "A host with this IP already exists in the project";
  }
  return null;
}

function uniqueServiceError(e: unknown): string | null {
  if (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    e.code === "P2002"
  ) {
    return "A service with this port/protocol already exists on the host";
  }
  return null;
}

export async function createHost(
  access: WorkspaceWrite,
  projectId: string,
  raw: unknown,
  firstService?: unknown
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    return { error: "Project not found" };
  }

  const parsed = hostSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  // Optional first service on create
  let initialService: z.infer<typeof serviceSchema> | null = null;
  if (firstService !== undefined) {
    const svcParsed = serviceSchema.safeParse(firstService);
    if (!svcParsed.success) {
      return {
        error: "Invalid service fields",
        fieldErrors: z.flattenError(svcParsed.error).fieldErrors as Record<
          string,
          string[]
        >,
      };
    }
    initialService = svcParsed.data;
  }

  try {
    const host = await prisma.host.create({
      data: {
        projectId,
        ip: parsed.data.ip,
        hostname: parsed.data.hostname,
        os: parsed.data.os,
        status: parsed.data.status,
        tags: parsed.data.tags,
        notes: parsed.data.notes,
        ...(initialService
          ? {
              services: {
                create: {
                  port: initialService.port,
                  protocol: initialService.protocol,
                  serviceName: initialService.serviceName,
                  product: initialService.product,
                  version: initialService.version,
                },
              },
            }
          : {}),
      },
    });

    return { success: true, hostId: host.id };
  } catch (e) {
    const unique = uniqueHostError(e);
    if (unique) return { error: unique, fieldErrors: { ip: [unique] } };
    console.error("createHost failed:", e);
    return { error: "Failed to create host" };
  }
}

export async function updateHost(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string,
  raw: unknown
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId, hostId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const existing = await prisma.host.findFirst({
    where: { id: hostId, projectId },
  });
  if (!existing) {
    return { error: "Host not found" };
  }

  const parsed = hostSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  try {
    await prisma.host.update({
      where: { id: hostId, projectId },
      data: {
        ip: parsed.data.ip,
        hostname: parsed.data.hostname,
        os: parsed.data.os,
        status: parsed.data.status,
        tags: parsed.data.tags,
        notes: parsed.data.notes,
      },
    });

    return { success: true, hostId };
  } catch (e) {
    const unique = uniqueHostError(e);
    if (unique) return { error: unique, fieldErrors: { ip: [unique] } };
    console.error("updateHost failed:", e);
    return { error: "Failed to update host" };
  }
}

export async function deleteHost(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId, hostId)) return { error: "Invalid write target." };
  const prisma = access.db;
  try {
    const result = await prisma.host.deleteMany({
      where: { id: hostId, projectId },
    });
    if (result.count === 0) {
      return { error: "Host not found" };
    }
    return { success: true };
  } catch (e) {
    console.error("deleteHost failed:", e);
    return { error: "Failed to delete host" };
  }
}

export async function deleteHosts(
  access: WorkspaceWrite,
  projectId: string,
  hostIds: string[]
): Promise<HostActionState & { deleted?: number }> {
  if (!validWriteTarget(access, projectId)) return { error: "Invalid write target." };
  const prisma = access.db;
  if (!Array.isArray(hostIds) || !hostIds.every(validId)) return { error: "Invalid selection." };
  const ids = Array.from(new Set(hostIds.filter(Boolean)));
  if (ids.length === 0) {
    return { error: "No hosts selected" };
  }

  try {
    const result = await prisma.host.deleteMany({
      where: { projectId, id: { in: ids } },
    });
    if (result.count === 0) {
      return { error: "No matching hosts found" };
    }
    return { success: true, deleted: result.count };
  } catch (e) {
    console.error("deleteHosts failed:", e);
    return { error: "Failed to delete hosts" };
  }
}

export async function updateHostStatus(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string,
  status: string
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId, hostId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const next = typeof status === "string" ? status.trim() : "";
  if (!next || next.length > 64) {
    return { error: "Invalid status" };
  }

  try {
    const result = await prisma.host.updateMany({
      where: { id: hostId, projectId },
      data: { status: next },
    });
    if (result.count === 0) {
      return { error: "Host not found" };
    }
    return { success: true, hostId };
  } catch (e) {
    console.error("updateHostStatus failed:", e);
    return { error: "Failed to update status" };
  }
}

export async function createService(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string,
  raw: unknown
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId, hostId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const host = await prisma.host.findFirst({
    where: { id: hostId, projectId },
  });
  if (!host) {
    return { error: "Host not found" };
  }

  const parsed = serviceSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  try {
    const service = await prisma.service.create({
      data: {
        hostId,
        port: parsed.data.port,
        protocol: parsed.data.protocol,
        serviceName: parsed.data.serviceName,
        product: parsed.data.product,
        version: parsed.data.version,
        banner: parsed.data.banner,
        status: parsed.data.status,
        notes: parsed.data.notes,
      },
    });

    return { success: true, hostId, serviceId: service.id };
  } catch (e) {
    const unique = uniqueServiceError(e);
    if (unique) return { error: unique, fieldErrors: { port: [unique] } };
    console.error("createService failed:", e);
    return { error: "Failed to create service" };
  }
}

export async function updateService(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string,
  serviceId: string,
  raw: unknown
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId, hostId, serviceId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const service = await prisma.service.findFirst({
    where: {
      id: serviceId,
      hostId,
      host: { projectId },
    },
  });
  if (!service) {
    return { error: "Service not found" };
  }

  const parsed = serviceSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  try {
    await prisma.service.update({
      where: { id: serviceId, hostId, host: { projectId } },
      data: {
        port: parsed.data.port,
        protocol: parsed.data.protocol,
        serviceName: parsed.data.serviceName,
        product: parsed.data.product,
        version: parsed.data.version,
        banner: parsed.data.banner,
        status: parsed.data.status,
        notes: parsed.data.notes,
      },
    });

    return { success: true, hostId, serviceId };
  } catch (e) {
    const unique = uniqueServiceError(e);
    if (unique) return { error: unique, fieldErrors: { port: [unique] } };
    console.error("updateService failed:", e);
    return { error: "Failed to update service" };
  }
}

export async function deleteService(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string,
  serviceId: string
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId, hostId, serviceId)) return { error: "Invalid write target." };
  const prisma = access.db;
  try {
    const result = await prisma.service.deleteMany({
      where: {
        id: serviceId,
        hostId,
        host: { projectId },
      },
    });
    if (result.count === 0) {
      return { error: "Service not found" };
    }
    return { success: true, hostId };
  } catch (e) {
    console.error("deleteService failed:", e);
    return { error: "Failed to delete service" };
  }
}

export async function updateAssetNotes(
  access: WorkspaceWrite,
  projectId: string,
  hostId: string,
  serviceId: string | null,
  notes: string
): Promise<HostActionState> {
  if (!validWriteTarget(access, projectId, hostId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const id = z.string().min(1);
  const parsed = z.object({
    projectId: id, hostId: id, serviceId: id.nullable(), notes: z.string().trim().max(10000),
  }).safeParse({ projectId, hostId, serviceId, notes });
  if (!parsed.success) return { error: "Invalid note or target." };

  const data = { notes: parsed.data.notes || null };
  try {
    const result = serviceId
      ? await prisma.service.updateMany({
          where: { id: serviceId, hostId, host: { projectId } }, data,
        })
      : await prisma.host.updateMany({ where: { id: hostId, projectId }, data });
    if (!result.count) return { error: "This record no longer exists." };
    return { success: true };
  } catch {
    return { error: "Could not save notes. Please try again." };
  }
}
