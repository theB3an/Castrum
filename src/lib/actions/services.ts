"use server";

import { requireMutation, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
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

export type ServiceHostInstance = {
  serviceId: string;
  hostId: string;
  ip: string;
  hostname: string | null;
  hostStatus: string;
  product: string | null;
  version: string | null;
  banner: string | null;
  status: string;
  notes: string | null;
};

export type ServiceGroup = {
  /** Stable key: port/protocol|serviceName */
  key: string;
  port: number;
  protocol: string;
  serviceName: string | null;
  hostCount: number;
  hosts: ServiceHostInstance[];
  /** Distinct product strings seen across hosts */
  products: string[];
};

/**
 * All services in a project, grouped by port + protocol + service name.
 * Each group lists every host that exposes that service.
 */
export async function getServicesGrouped(
  projectId: string
): Promise<ServiceGroup[]> {
  await requireSession();
  const rows = await prisma.service.findMany({
    where: { host: { projectId } },
    orderBy: [{ port: "asc" }, { protocol: "asc" }],
    select: {
      id: true,
      port: true,
      protocol: true,
      serviceName: true,
      product: true,
      version: true,
      banner: true,
      status: true,
      notes: true,
      host: {
        select: {
          id: true,
          ip: true,
          hostname: true,
          status: true,
        },
      },
    },
  });

  const map = new Map<string, ServiceGroup>();

  for (const row of rows) {
    const name = row.serviceName?.trim() || null;
    const key = serviceGroupKey(row.port, row.protocol, name);

    let group = map.get(key);
    if (!group) {
      group = {
        key,
        port: row.port,
        protocol: row.protocol.toLowerCase(),
        serviceName: name,
        hostCount: 0,
        hosts: [],
        products: [],
      };
      map.set(key, group);
    }

    group.hosts.push({
      serviceId: row.id,
      hostId: row.host.id,
      ip: row.host.ip,
      hostname: row.host.hostname,
      hostStatus: row.host.status,
      product: row.product,
      version: row.version,
      banner: row.banner,
      status: row.status,
      notes: row.notes,
    });
  }

  const groups = Array.from(map.values());

  for (const g of groups) {
    // Sort hosts by IP (numeric when possible)
    g.hosts.sort((a, b) => compareIp(a.ip, b.ip));
    g.hostCount = g.hosts.length;

    const productSet = new Set<string>();
    for (const h of g.hosts) {
      const label = [h.product, h.version].filter(Boolean).join(" ");
      if (label) productSet.add(label);
    }
    g.products = Array.from(productSet).sort((a, b) => a.localeCompare(b));
  }

  groups.sort((a, b) => {
    if (a.port !== b.port) return a.port - b.port;
    const p = a.protocol.localeCompare(b.protocol);
    if (p !== 0) return p;
    return (a.serviceName || "").localeCompare(b.serviceName || "");
  });

  return groups;
}

function serviceGroupKey(
  port: number,
  protocol: string,
  serviceName: string | null
): string {
  return `${port}/${protocol.toLowerCase()}|${(serviceName || "").toLowerCase()}`;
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

function compareIp(a: string, b: string): number {
  const pa = a.split(".").map((p) => Number(p));
  const pb = b.split(".").map((p) => Number(p));
  const aV4 =
    pa.length === 4 &&
    pa.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
  const bV4 =
    pb.length === 4 &&
    pb.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
  if (aV4 && bV4) {
    for (let i = 0; i < 4; i++) {
      if (pa[i] !== pb[i]) return pa[i] - pb[i];
    }
    return 0;
  }
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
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
