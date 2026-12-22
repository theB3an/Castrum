import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { FINDING_SEVERITIES, FINDING_STATUSES } from "../finding-meta";
import { HOST_STATUSES, SERVICE_PROTOCOLS } from "../host-meta";
import type { AgentAccess } from "./credentials";

const id = z.string().trim().min(1).max(128);
const notes = z.string().trim().min(1);
const severity = z.enum(FINDING_SEVERITIES);
const reviewStatus = z.enum(FINDING_STATUSES);
const serviceStatus = z.enum(HOST_STATUSES);
export const writeInputs = {
  set_finding_severity: z.strictObject({ projectId: id, findingId: id, severity }),
  add_finding: z.strictObject({ projectId: id, title: z.string().trim().min(1).max(300),
    severity, description: z.string().max(20000).optional(), cvss: z.number().min(0).max(10).optional(),
    references: z.array(z.string().max(500)).max(32).default([]),
    tags: z.array(z.string().max(64)).max(32).default([]) }),
  add_occurrence: z.strictObject({ projectId: id, findingId: id, hostId: id,
    status: reviewStatus.default("unverified") }),
  add_occurrence_note: z.strictObject({ projectId: id, findingId: id, hostId: id,
    note: notes.max(20000) }),
  set_occurrence_status: z.strictObject({ projectId: id, findingId: id, hostId: id, status: reviewStatus }),
  add_service: z.strictObject({ projectId: id, hostId: id, port: z.number().int().min(0).max(65535),
    protocol: z.enum(SERVICE_PROTOCOLS).default("tcp"), serviceName: z.string().max(120).optional(),
    product: z.string().max(255).optional(), version: z.string().max(120).optional() }),
  set_service_status: z.strictObject({ projectId: id, hostId: id, serviceId: id, status: serviceStatus }),
  set_host_status: z.strictObject({ projectId: id, hostId: id, status: z.string().trim().min(1).max(64) }),
  add_host_note: z.strictObject({ projectId: id, hostId: id, note: notes.max(10000) }),
  add_service_note: z.strictObject({ projectId: id, serviceId: id, note: notes.max(10000) }),
  add_finding_note: z.strictObject({ projectId: id, findingId: id, note: notes.max(20000) }),
  update_finding_details: z.strictObject({ projectId: id, findingId: id,
    expectedUpdatedAt: z.iso.datetime(), title: z.string().trim().min(1).max(300).optional(),
    description: z.string().max(20000).nullable().optional(), cvss: z.number().min(0).max(10).nullable().optional(),
    references: z.array(z.string().max(500)).max(32).optional(), tags: z.array(z.string().max(64)).max(32).optional() }),
  link_service_to_occurrence: z.strictObject({ projectId: id, findingId: id, hostId: id, serviceId: id }),
  add_host: z.strictObject({ projectId: id, ip: z.string().trim().min(1).max(120),
    hostname: z.string().max(255).nullable().optional(), os: z.string().max(255).nullable().optional(),
    tags: z.array(z.string().max(64)).max(32).default([]) }),
  update_host_details: z.strictObject({ projectId: id, hostId: id, expectedUpdatedAt: z.iso.datetime(),
    hostname: z.string().max(255).nullable().optional(), os: z.string().max(255).nullable().optional(),
    tags: z.array(z.string().max(64)).max(32).optional() }),
  update_service_details: z.strictObject({ projectId: id, serviceId: id, expectedUpdatedAt: z.iso.datetime(),
    serviceName: z.string().max(120).nullable().optional(), product: z.string().max(255).nullable().optional(),
    version: z.string().max(120).nullable().optional(), banner: z.string().max(4000).nullable().optional() }),
  delete_finding: z.strictObject({ projectId: id, findingId: id,
    expectedUpdatedAt: z.iso.datetime(), confirm: z.literal(true) }),
  delete_host: z.strictObject({ projectId: id, hostId: id,
    expectedUpdatedAt: z.iso.datetime(), confirm: z.literal(true) }),
  delete_service: z.strictObject({ projectId: id, hostId: id, serviceId: id,
    expectedUpdatedAt: z.iso.datetime(), confirm: z.literal(true) }),
};
export type WriteTool = keyof typeof writeInputs;
type Input = { projectId: string; [key: string]: unknown };

export async function canAgentWrite(db: Pick<Prisma.TransactionClient, "agent" | "agentToken">,
  access: AgentAccess, projectId: string) {
  if (!access.canWrite || access.kind !== "projects" || !access.projectIds.has(projectId)) return false;
  const agent = await db.agent.findFirst({ where: { id: access.agentId, enabled: true, canWrite: true,
    grants: { some: { projectId } }, owner: { temporaryExpiresAt: null } }, select: { id: true } });
  if (!agent) return false;
  const token = await db.agentToken.findFirst({ where: { id: access.tokenId, agentId: agent.id,
    revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } });
  return !!token;
}

export async function executeWrite(access: AgentAccess, action: WriteTool, input: Input) {
  if (!access.canWrite || access.kind !== "projects" || !access.projectIds.has(input.projectId)) {
    return { error: "Write access denied." };
  }
  try {
    return await prisma.$transaction(async tx => {
      if (!await canAgentWrite(tx, access, input.projectId)) return { error: "Write access denied." };
      let targetId = "";
      let result: Record<string, unknown> = {};
      let fields: string[] = [];
      if (action === "set_finding_severity") {
        const changed = await tx.finding.updateMany({ where: { id: input.findingId as string, projectId: input.projectId },
          data: { severity: input.severity as string } });
        if (!changed.count) return { error: "Finding not found." };
        targetId = input.findingId as string;
      } else if (action === "add_finding") {
        const project = await tx.project.findUnique({ where: { id: input.projectId }, select: { id: true } });
        if (!project) return { error: "Project not found." };
        const created = await tx.finding.create({ data: { projectId: input.projectId,
          title: input.title as string, severity: input.severity as string,
          description: input.description as string | undefined, cvss: input.cvss as number | undefined,
          references: input.references as string[], tags: input.tags as string[] }, select: { id: true } });
        targetId = created.id; result = { findingId: created.id };
        fields = Object.keys(input).filter(key => key !== "projectId");
      } else if (action === "add_occurrence") {
        const [finding, host] = await Promise.all([
          tx.finding.findFirst({ where: { id: input.findingId as string, projectId: input.projectId }, select: { id: true } }),
          tx.host.findFirst({ where: { id: input.hostId as string, projectId: input.projectId }, select: { id: true } }),
        ]);
        if (!finding || !host) return { error: "Finding or host not found." };
        const created = await tx.findingOccurrence.createMany({ data: [{ findingId: finding.id, hostId: host.id,
          status: input.status as string }], skipDuplicates: true });
        if (!created.count) return { error: "Occurrence already exists." };
        await tx.finding.update({ where: { id: finding.id }, data: { updatedAt: new Date() } });
        targetId = `${finding.id}/${host.id}`;
      } else if (action === "add_occurrence_note" || action === "set_occurrence_status") {
        const findingId = input.findingId as string, hostId = input.hostId as string;
        const [row] = await tx.$queryRaw<{ notes: string | null }[]>`
          SELECT o.notes FROM "FindingOccurrence" o
          JOIN "Finding" f ON f.id = o."findingId"
          JOIN "Host" h ON h.id = o."hostId"
          WHERE o."findingId" = ${findingId} AND o."hostId" = ${hostId}
            AND f."projectId" = ${input.projectId} AND h."projectId" = ${input.projectId}
          FOR UPDATE OF o`;
        if (!row) return { error: "Occurrence not found." };
        if (action === "add_occurrence_note") {
          const combined = [row.notes, input.note as string].filter(Boolean).join("\n\n");
          if (combined.length > 20000) return { error: "Occurrence notes would exceed 20000 characters." };
          await tx.findingOccurrence.update({ where: { findingId_hostId: { findingId, hostId } }, data: { notes: combined } });
        } else {
          await tx.findingOccurrence.update({ where: { findingId_hostId: { findingId, hostId } },
            data: { status: input.status as string, statusChangedAt: new Date() } });
        }
        await tx.finding.update({ where: { id: findingId }, data: { updatedAt: new Date() } });
        targetId = `${findingId}/${hostId}`;
      } else if (action === "add_service") {
        const host = await tx.host.findFirst({ where: { id: input.hostId as string, projectId: input.projectId }, select: { id: true } });
        if (!host) return { error: "Host not found." };
        const created = await tx.service.create({ data: { hostId: host.id, port: input.port as number,
          protocol: input.protocol as string, serviceName: input.serviceName as string | undefined,
          product: input.product as string | undefined, version: input.version as string | undefined },
          select: { id: true } });
        targetId = created.id; result = { serviceId: created.id };
        fields = Object.keys(input).filter(key => key !== "projectId" && key !== "hostId");
      } else if (action === "set_service_status") {
        const changed = await tx.service.updateMany({ where: { id: input.serviceId as string,
          hostId: input.hostId as string, host: { projectId: input.projectId } },
          data: { status: input.status as string } });
        if (!changed.count) return { error: "Service not found." };
        targetId = input.serviceId as string;
      } else if (action === "set_host_status") {
        const changed = await tx.host.updateMany({ where: { id: input.hostId as string, projectId: input.projectId },
          data: { status: input.status as string } });
        if (!changed.count) return { error: "Host not found." };
        targetId = input.hostId as string;
      } else if (action === "add_host_note") {
        const hostId = input.hostId as string;
        const [row] = await tx.$queryRaw<{ notes: string | null }[]>`
          SELECT notes FROM "Host" WHERE id = ${hostId} AND "projectId" = ${input.projectId} FOR UPDATE`;
        if (!row) return { error: "Host not found." };
        const combined = [row.notes, input.note as string].filter(Boolean).join("\n\n");
        if (combined.length > 10000) return { error: "Host notes would exceed 10000 characters." };
        await tx.host.update({ where: { id: hostId }, data: { notes: combined } });
        targetId = hostId;
      } else if (action === "add_service_note") {
        const serviceId = input.serviceId as string;
        const [row] = await tx.$queryRaw<{ notes: string | null }[]>`
          SELECT s.notes FROM "Service" s JOIN "Host" h ON h.id = s."hostId"
          WHERE s.id = ${serviceId} AND h."projectId" = ${input.projectId} FOR UPDATE OF s`;
        if (!row) return { error: "Service not found." };
        const combined = [row.notes, input.note as string].filter(Boolean).join("\n\n");
        if (combined.length > 10000) return { error: "Service notes would exceed 10000 characters." };
        await tx.service.update({ where: { id: serviceId }, data: { notes: combined } });
        targetId = serviceId; fields = ["notes"];
      } else if (action === "add_finding_note") {
        const findingId = input.findingId as string;
        const finding = await tx.finding.findFirst({ where: { id: findingId, projectId: input.projectId }, select: { id: true } });
        if (!finding) return { error: "Finding not found." };
        const note = await tx.note.create({ data: { projectId: input.projectId, findingId,
          content: input.note as string }, select: { id: true } });
        targetId = findingId; result = { noteId: note.id }; fields = ["notes"];
      } else if (action === "update_finding_details") {
        const keys = ["title", "description", "cvss", "references", "tags"] as const;
        fields = keys.filter(key => input[key] !== undefined);
        if (!fields.length) return { error: "Provide at least one field to update." };
        const changed = await tx.finding.updateMany({ where: { id: input.findingId as string,
          projectId: input.projectId, updatedAt: new Date(input.expectedUpdatedAt as string) },
          data: { ...Object.fromEntries(fields.map(key => [key, input[key]])),
            updatedAt: new Date(Math.max(Date.now(), Date.parse(input.expectedUpdatedAt as string) + 1)) } });
        if (!changed.count) return { error: "Finding not found or changed. Read it again before editing." };
        targetId = input.findingId as string;
      } else if (action === "link_service_to_occurrence") {
        const findingId = input.findingId as string, hostId = input.hostId as string;
        const [occurrence, service] = await Promise.all([
          tx.findingOccurrence.findFirst({ where: { findingId, hostId, finding: { projectId: input.projectId },
            host: { projectId: input.projectId } }, select: { findingId: true } }),
          tx.service.findFirst({ where: { id: input.serviceId as string, hostId, host: { projectId: input.projectId } },
            select: { id: true } }),
        ]);
        if (!occurrence || !service) return { error: "Occurrence or service not found on this host." };
        const created = await tx.findingService.createMany({ data: [{ findingId, hostId, serviceId: service.id }],
          skipDuplicates: true });
        if (!created.count) return { error: "Service already linked to this finding." };
        await tx.finding.update({ where: { id: findingId }, data: { updatedAt: new Date() } });
        targetId = `${findingId}/${service.id}`; fields = ["services"];
      } else if (action === "add_host") {
        const project = await tx.project.findUnique({ where: { id: input.projectId }, select: { id: true } });
        if (!project) return { error: "Project not found." };
        const host = await tx.host.create({ data: { projectId: input.projectId, ip: input.ip as string,
          hostname: input.hostname as string | null | undefined, os: input.os as string | null | undefined,
          tags: input.tags as string[] }, select: { id: true } });
        targetId = host.id; result = { hostId: host.id };
        fields = Object.keys(input).filter(key => key !== "projectId");
      } else if (action === "update_host_details") {
        const keys = ["hostname", "os", "tags"] as const;
        fields = keys.filter(key => input[key] !== undefined);
        if (!fields.length) return { error: "Provide at least one field to update." };
        const changed = await tx.host.updateMany({ where: { id: input.hostId as string, projectId: input.projectId,
          updatedAt: new Date(input.expectedUpdatedAt as string) },
          data: { ...Object.fromEntries(fields.map(key => [key, input[key]])),
            updatedAt: new Date(Math.max(Date.now(), Date.parse(input.expectedUpdatedAt as string) + 1)) } });
        if (!changed.count) return { error: "Host not found or changed. Read it again before editing." };
        targetId = input.hostId as string;
      } else if (action === "update_service_details") {
        const keys = ["serviceName", "product", "version", "banner"] as const;
        fields = keys.filter(key => input[key] !== undefined);
        if (!fields.length) return { error: "Provide at least one field to update." };
        const changed = await tx.service.updateMany({ where: { id: input.serviceId as string,
          host: { projectId: input.projectId }, updatedAt: new Date(input.expectedUpdatedAt as string) },
          data: { ...Object.fromEntries(fields.map(key => [key, input[key]])),
            updatedAt: new Date(Math.max(Date.now(), Date.parse(input.expectedUpdatedAt as string) + 1)) } });
        if (!changed.count) return { error: "Service not found or changed. Read it again before editing." };
        targetId = input.serviceId as string;
      } else if (action === "delete_finding") {
        if (input.confirm !== true) return { error: "Confirm deletion first." };
        const changed = await tx.finding.deleteMany({ where: { id: input.findingId as string,
          projectId: input.projectId, updatedAt: new Date(input.expectedUpdatedAt as string) } });
        if (!changed.count) return { error: "Finding not found or changed. Read it again before deleting." };
        targetId = input.findingId as string; fields = ["deleted"];
      } else if (action === "delete_host") {
        if (input.confirm !== true) return { error: "Confirm deletion first." };
        const changed = await tx.host.deleteMany({ where: { id: input.hostId as string,
          projectId: input.projectId, updatedAt: new Date(input.expectedUpdatedAt as string) } });
        if (!changed.count) return { error: "Host not found or changed. Read it again before deleting." };
        targetId = input.hostId as string; fields = ["deleted"];
      } else if (action === "delete_service") {
        if (input.confirm !== true) return { error: "Confirm deletion first." };
        const changed = await tx.service.deleteMany({ where: { id: input.serviceId as string,
          hostId: input.hostId as string, host: { projectId: input.projectId },
          updatedAt: new Date(input.expectedUpdatedAt as string) } });
        if (!changed.count) return { error: "Service not found or changed. Read it again before deleting." };
        targetId = input.serviceId as string; fields = ["deleted"];
      }
      if (!fields.length) fields = ({
        set_finding_severity: ["severity"], add_finding: ["title", "severity", "description", "cvss", "references", "tags"],
        add_occurrence: ["hosts"], add_occurrence_note: ["notes"], set_occurrence_status: ["status"],
        add_service: ["port", "protocol", "serviceName", "product", "version"], set_service_status: ["status"],
        set_host_status: ["status"], add_host_note: ["notes"],
      } as Partial<Record<WriteTool, string[]>>)[action] ?? [];
      await tx.agentChange.create({ data: { agentId: access.agentId, projectId: input.projectId, action, targetId, fields } });
      return { success: true, ...result };
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      return { error: "A record with this identity already exists." };
    }
    return { error: "Could not save the change." };
  }
}
