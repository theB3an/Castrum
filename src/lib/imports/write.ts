import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { isServiceProtocol, type ServiceProtocol } from "../host-meta";
import { mergeServiceDetails, type ServiceDetails } from "./service-details";
import type { ImportFileResult } from "./types";
import type { ParsedNessusHost } from "../parsers/nessus";
import type { ParsedNmapHost } from "../parsers/nmap";

async function upsertHostShell(
  prisma: Prisma.TransactionClient,
  projectId: string,
  data: {
    ip: string;
    hostname: string | null;
    os: string | null;
    status?: string;
  }
): Promise<{ hostId: string; created: boolean }> {
  const existing = await prisma.host.findUnique({
    where: { projectId_ip: { projectId, ip: data.ip } },
  });

  if (existing) {
    await prisma.host.update({
      where: { id: existing.id },
      data: {
        hostname: existing.hostname || data.hostname,
        os: existing.os || data.os,
      },
    });
    return { hostId: existing.id, created: false };
  }

  const created = await prisma.host.create({
    data: {
      projectId,
      ip: data.ip,
      hostname: data.hostname,
      os: data.os,
      status: data.status || "new",
    },
  });
  return { hostId: created.id, created: true };
}

async function upsertService(
  prisma: Prisma.TransactionClient,
  hostId: string,
  data: ServiceDetails & { port: number; protocol: ServiceProtocol },
  source: ImportFileResult["format"]
): Promise<{ id: string; created: boolean }> {
  const protocol = data.protocol;
  const existing = await prisma.service.findUnique({
    where: {
      hostId_port_protocol: {
        hostId,
        port: data.port,
        protocol,
      },
    },
  });

  if (existing) {
    // Nmap reports provide the primary inventory. Nessus fills its gaps.
    const details = source === "nessus"
      ? mergeServiceDetails(existing, data)
      : mergeServiceDetails(data, existing);
    await prisma.service.update({ where: { id: existing.id }, data: details });
    return { id: existing.id, created: false };
  }

  const service = await prisma.service.create({
    data: {
      hostId,
      port: data.port,
      protocol,
      ...mergeServiceDetails(data),
      status: "new",
    },
  });
  return { id: service.id, created: true };
}

// Cache only IDs. Descriptions and individual host links need not stay in memory.
export async function writer(tx: Prisma.TransactionClient, projectId: string, stats: ImportFileResult) {
  const plugins = new Map<string, string>();
  const batch = randomUUID();
  let position = 0;
  if (stats.format === "nessus") {
    const existing = await tx.finding.findMany({
      where: { projectId, pluginId: { not: null } },
      select: { id: true, pluginId: true },
    });
    for (const row of existing) if (row.pluginId) plugins.set(row.pluginId, row.id);
  }

  return async (host: ParsedNessusHost | ParsedNmapHost) => {
    const { hostId, created } = await upsertHostShell(tx, projectId, host);
    stats.hostsSeen++;
    if (created) stats.hostsCreated++;
    else stats.hostsUpdated++;
    const services = new Map<string, string>();
    for (const service of host.services) {
      const protocol = service.protocol.toLowerCase();
      if (!isServiceProtocol(protocol)) {
        const warning = "Skipped scan entries that are not TCP, UDP or SCTP port services.";
        if (!stats.warnings.includes(warning)) stats.warnings.push(warning);
        continue;
      }
      const row = await upsertService(tx, hostId, { ...service, protocol }, stats.format);
      services.set(service.port + "/" + protocol, row.id);
      if (row.created) stats.servicesCreated++;
      else stats.servicesUpdated++;
    }
    if (!("findings" in host) || !host.findings.length) return;
    const fresh: Prisma.FindingCreateManyInput[] = [];
    const links = new Set<string>();
    const metadata = new Map<string, Prisma.NessusMetadataCreateManyInput>();
    const results: Prisma.ReportResultCreateManyInput[] = [];
    const serviceLinks: Prisma.FindingServiceCreateManyInput[] = [];
    for (const f of host.findings) {
      let findingId = plugins.get(f.pluginId);
      if (!findingId) {
        findingId = randomUUID();
        plugins.set(f.pluginId, findingId);
        fresh.push({ id: findingId, projectId, pluginId: f.pluginId, title: f.title, description: f.description,
          severity: f.severity, cvss: f.cvss, references: f.references, tags: f.tags });
      }
      links.add(findingId);
      const metadataId = createHash("sha256").update(JSON.stringify([findingId, f.metadata])).digest("hex");
      metadata.set(metadataId, { id: metadataId, findingId, ...f.metadata });
      results.push({
        findingId, hostId, metadataId, batch, position: position++,
        port: f.port, protocol: f.protocol, serviceName: f.serviceName,
        hostStart: host.hostStart, hostEnd: host.hostEnd, output: f.output,
      });
      const serviceId = services.get(f.port + "/" + (f.protocol || "tcp").toLowerCase());
      if (serviceId) serviceLinks.push({ findingId, serviceId, hostId });
    }
    if (fresh.length) await tx.finding.createMany({ data: fresh });
    const ids = [...links];
    const { count } = await tx.findingOccurrence.createMany({
      data: ids.map(findingId => ({ findingId, hostId })), skipDuplicates: true,
    });
    const where = { hostId, findingId: { in: ids } };
    await tx.findingOccurrence.updateMany({ where, data: { lastImported: new Date() } });
    // Replace the previous snapshot only for occurrences present in this file.
    // A host repeated in the same import contributes additional report items.
    await tx.reportResult.deleteMany({ where: { ...where, batch: { not: batch } } });
    await tx.nessusMetadata.createMany({ data: [...metadata.values()], skipDuplicates: true });
    await tx.reportResult.createMany({ data: results });
    if (serviceLinks.length) await tx.findingService.createMany({ data: serviceLinks, skipDuplicates: true });
    stats.findingsCreated += fresh.length;
    stats.findingsLinked += count - fresh.length;
    stats.findingsSkipped += host.findings.length - count;
  };
}
