"use server";

import { requireMutation, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseTags } from "@/lib/host-meta";
import { z } from "zod";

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
    .min(1, "IP or address is required")
    .max(120, "Address is too long")
    .trim(),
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

export async function getHosts(projectId: string) {
  await requireSession();
  return prisma.host.findMany({
    where: { projectId },
    orderBy: [{ ip: "asc" }],
    include: {
      _count: {
        select: {
          services: true,
          findings: true,
        },
      },
      services: {
        orderBy: [{ port: "asc" }, { protocol: "asc" }],
        take: 8,
        select: {
          id: true,
          port: true,
          protocol: true,
          serviceName: true,
        },
      },
    },
  });
}

export async function getHost(projectId: string, hostId: string) {
  await requireSession();
  return prisma.host.findFirst({
    where: { id: hostId, projectId },
    include: {
      services: {
        orderBy: [{ port: "asc" }, { protocol: "asc" }],
      },
      findings: {
        select: {
          status: true,
          finding: {
            select: {
              id: true,
              title: true,
              severity: true,
            },
          },
        },
      },
    },
  });
}

export async function createHost(
  projectId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  await requireMutation();
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    return { error: "Project not found" };
  }

  const raw = {
    ip: String(formData.get("ip") ?? ""),
    hostname: emptyToNull(formData.get("hostname")),
    os: emptyToNull(formData.get("os")),
    status: String(formData.get("status") || "new"),
    tags: parseTags(String(formData.get("tags") ?? "")),
    notes: emptyToNull(formData.get("notes")),
  };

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
  const portRaw = emptyToNull(formData.get("port"));
  let initialService: z.infer<typeof serviceSchema> | null = null;
  if (portRaw) {
    const svcParsed = serviceSchema.safeParse({
      port: portRaw,
      protocol: String(formData.get("protocol") || "tcp"),
      serviceName: emptyToNull(formData.get("serviceName")),
      product: emptyToNull(formData.get("product")),
      version: emptyToNull(formData.get("version")),
      banner: null,
      status: "new",
      notes: null,
    });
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

    revalidateHostPaths(projectId, host.id);
    return { success: true, hostId: host.id };
  } catch (e) {
    const unique = uniqueHostError(e);
    if (unique) return { error: unique, fieldErrors: { ip: [unique] } };
    console.error("createHost failed:", e);
    return { error: "Failed to create host" };
  }
}

export async function updateHost(
  projectId: string,
  hostId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  await requireMutation();
  const existing = await prisma.host.findFirst({
    where: { id: hostId, projectId },
  });
  if (!existing) {
    return { error: "Host not found" };
  }

  const raw = {
    ip: String(formData.get("ip") ?? ""),
    hostname: emptyToNull(formData.get("hostname")),
    os: emptyToNull(formData.get("os")),
    status: String(formData.get("status") || "new"),
    tags: parseTags(String(formData.get("tags") ?? "")),
    notes: emptyToNull(formData.get("notes")),
  };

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
      where: { id: hostId },
      data: {
        ip: parsed.data.ip,
        hostname: parsed.data.hostname,
        os: parsed.data.os,
        status: parsed.data.status,
        tags: parsed.data.tags,
        notes: parsed.data.notes,
      },
    });

    revalidateHostPaths(projectId, hostId);
    return { success: true, hostId };
  } catch (e) {
    const unique = uniqueHostError(e);
    if (unique) return { error: unique, fieldErrors: { ip: [unique] } };
    console.error("updateHost failed:", e);
    return { error: "Failed to update host" };
  }
}

export async function deleteHost(
  projectId: string,
  hostId: string
): Promise<HostActionState> {
  await requireMutation();
  try {
    const result = await prisma.host.deleteMany({
      where: { id: hostId, projectId },
    });
    if (result.count === 0) {
      return { error: "Host not found" };
    }
    revalidateHostPaths(projectId);
    return { success: true };
  } catch (e) {
    console.error("deleteHost failed:", e);
    return { error: "Failed to delete host" };
  }
}

export async function deleteHosts(
  projectId: string,
  hostIds: string[]
): Promise<HostActionState & { deleted?: number }> {
  await requireMutation();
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
    revalidateHostPaths(projectId);
    return { success: true, deleted: result.count };
  } catch (e) {
    console.error("deleteHosts failed:", e);
    return { error: "Failed to delete hosts" };
  }
}

/** One-click status change from host detail / list badge. */
export async function updateHostStatus(
  projectId: string,
  hostId: string,
  status: string
): Promise<HostActionState> {
  await requireMutation();
  const next = status.trim();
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
    revalidateHostPaths(projectId, hostId);
    return { success: true, hostId };
  } catch (e) {
    console.error("updateHostStatus failed:", e);
    return { error: "Failed to update status" };
  }
}

export async function createService(
  projectId: string,
  hostId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  await requireMutation();
  const host = await prisma.host.findFirst({
    where: { id: hostId, projectId },
  });
  if (!host) {
    return { error: "Host not found" };
  }

  const parsed = serviceSchema.safeParse({
    port: formData.get("port"),
    protocol: String(formData.get("protocol") || "tcp"),
    serviceName: emptyToNull(formData.get("serviceName")),
    product: emptyToNull(formData.get("product")),
    version: emptyToNull(formData.get("version")),
    banner: emptyToNull(formData.get("banner")),
    status: String(formData.get("status") || "new"),
    notes: emptyToNull(formData.get("notes")),
  });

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

    revalidateHostPaths(projectId, hostId);
    return { success: true, hostId, serviceId: service.id };
  } catch (e) {
    const unique = uniqueServiceError(e);
    if (unique) return { error: unique, fieldErrors: { port: [unique] } };
    console.error("createService failed:", e);
    return { error: "Failed to create service" };
  }
}

export async function updateService(
  projectId: string,
  hostId: string,
  serviceId: string,
  _prev: HostActionState,
  formData: FormData
): Promise<HostActionState> {
  await requireMutation();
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

  const parsed = serviceSchema.safeParse({
    port: formData.get("port"),
    protocol: String(formData.get("protocol") || "tcp"),
    serviceName: emptyToNull(formData.get("serviceName")),
    product: emptyToNull(formData.get("product")),
    version: emptyToNull(formData.get("version")),
    banner: emptyToNull(formData.get("banner")),
    status: String(formData.get("status") || "new"),
    notes: emptyToNull(formData.get("notes")),
  });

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
      where: { id: serviceId },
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

    revalidateHostPaths(projectId, hostId);
    return { success: true, hostId, serviceId };
  } catch (e) {
    const unique = uniqueServiceError(e);
    if (unique) return { error: unique, fieldErrors: { port: [unique] } };
    console.error("updateService failed:", e);
    return { error: "Failed to update service" };
  }
}

export async function deleteService(
  projectId: string,
  hostId: string,
  serviceId: string
): Promise<HostActionState> {
  await requireMutation();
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
    revalidateHostPaths(projectId, hostId);
    return { success: true, hostId };
  } catch (e) {
    console.error("deleteService failed:", e);
    return { error: "Failed to delete service" };
  }
}

// Keep note edits independent of the host and service detail forms.
export async function updateAssetNotes(
  projectId: string, hostId: string, serviceId: string | null, notes: string
): Promise<HostActionState> {
  await requireMutation();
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
    revalidatePath(`/projects/${projectId}/hosts/${hostId}`);
    if (serviceId) revalidatePath(`/projects/${projectId}/services`);
    return { success: true };
  } catch {
    return { error: "Could not save notes. Please try again." };
  }
}
