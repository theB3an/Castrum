import type { PrismaClient } from "@prisma/client";
import { canReadProject, type ProjectAccess } from "./project-access";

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
export async function readServiceGroups(
  db: Pick<PrismaClient, "service">,
  access: ProjectAccess,
  projectId: string
): Promise<ServiceGroup[]> {
  if (!canReadProject(access, projectId)) return [];
  const rows = await db.service.findMany({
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
