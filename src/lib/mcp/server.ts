import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { readFindingDetails, readHostDetails, readServiceDetails, readReviewDetails, readServiceFindings, searchProject } from "../services/assessment-reads";
import { readFindingHosts, readHostFindings, readHostServices, readHostsByPort } from "../services/asset-queries";
import { HOST_STATUSES } from "../host-meta";
import { readFindingQueue, readHostQueue, readServiceQueue } from "../services/review-queues";
import { FINDING_SEVERITIES, FINDING_STATUSES } from "../finding-meta";
import { IMPORT_STATUSES, readImportPage } from "../services/import-history";
import { readFindingSummary, readProjectProgress, readReviewSummary } from "../services/project-reports";
import { prisma } from "../prisma";
import type { ProjectAccess } from "../services/project-access";
import { listProjects, readProjectSummary } from "../services/project-summary";

function text(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
}

function failure(message: string) {
  return { ...text(message), isError: true };
}

const projectId = z.string().trim().min(1).max(128).describe("Project ID from list_projects");
const pagination = {
  limit: z.number().int().min(1).max(50).default(10),
  offset: z.number().int().min(0).max(2147483647).default(0).describe("Use nextOffset from the previous page until null"),
};
const workflow = z.strictObject({
  projectId, ...pagination, status: z.enum([...HOST_STATUSES, "other"]).optional(),
});
const hostSelector = {
  projectId,
  hostId: z.string().trim().min(1).max(128).optional(),
  ip: z.string().trim().min(1).max(120).optional(),
  ...pagination,
};
const annotations = { readOnlyHint: true, openWorldHint: false };

async function report(load: () => Promise<unknown>) {
  try {
    const result = await load();
    return result === null ? failure("Project not found.") : text(result);
  } catch {
    return failure("Could not load report.");
  }
}

// Each stateless request gets a fresh server closed over its own grants.
export async function serveMcp(request: Request, access: ProjectAccess) {
  const server = new McpServer({ name: "castrum", version: "0.1.0-alpha.3" });
  server.registerTool("list_projects", {
    description: "List the IDs and names of projects shared with this agent.",
    inputSchema: {}, annotations,
  }, async () => {
    try {
      const projects = await listProjects(prisma, access);
      return text(projects.map(({ id, name }) => ({ id, name })));
    } catch {
      return failure("Could not load projects.");
    }
  });
  server.registerTool("get_project_summary", {
    description: "Read the project name, dates and aggregate host, finding and note counts.",
    inputSchema: { projectId },
    annotations,
  }, async ({ projectId }) => {
    try {
      const project = await readProjectSummary(prisma, access, projectId);
      if (!project) return failure("Project not found.");
      const { id, name, createdAt, updatedAt, _count } = project;
      return text({ id, name, createdAt, updatedAt, counts: _count });
    } catch {
      return failure("Could not load project.");
    }
  });
  server.registerTool("get_finding_summary", {
    description: "Count distinct findings by severity. Includes findings with no linked hosts.",
    inputSchema: { projectId }, annotations,
  }, ({ projectId }) => report(() => readFindingSummary(prisma, access, projectId)));

  server.registerTool("get_review_summary", {
    description: "Count reviews by status, optionally filtered by severity. Counts one review per finding and host pair.",
    inputSchema: { projectId, severity: z.enum(FINDING_SEVERITIES).optional() }, annotations,
  }, ({ projectId, severity }) => report(() => readReviewSummary(prisma, access, projectId, severity)));

  server.registerTool("get_project_progress", {
    description: "Count hosts and services separately by workflow status. Custom statuses count as other.",
    inputSchema: { projectId }, annotations,
  }, ({ projectId }) => report(() => readProjectProgress(prisma, access, projectId)));

  server.registerTool("list_findings", {
    description: "Search findings by title and list their IDs, titles, Castrum paths, severity, last update and matching review counts. A status matches if any review has that status. Each finding appears once.",
    inputSchema: z.strictObject({
      projectId, ...pagination,
      severity: z.enum(FINDING_SEVERITIES).optional(),
      status: z.enum(FINDING_STATUSES).optional(),
      title: z.string().trim().min(1).max(300).optional(),
    }),
    annotations,
  }, ({ projectId, ...options }) => report(() => readFindingQueue(prisma, access, projectId, options)));

  server.registerTool("list_hosts", {
    description: "List host workflow records by status, newest updates first. Returns internal IDs, status and update dates only.",
    inputSchema: workflow, annotations,
  }, ({ projectId, ...options }) => report(() => readHostQueue(prisma, access, projectId, options)));

  server.registerTool("list_services", {
    description: "List service workflow records by status, newest updates first. Returns internal IDs, status and update dates only. No port filtering.",
    inputSchema: workflow, annotations,
  }, ({ projectId, ...options }) => report(() => readServiceQueue(prisma, access, projectId, options)));

  server.registerTool("find_hosts_by_port", {
    description: "Find hosts in an assigned project with a service on a given port. Returns host address, hostname, service and workflow status. Filter by TCP or UDP if needed.",
    inputSchema: z.strictObject({
      projectId, port: z.number().int().min(0).max(65535),
      protocol: z.enum(["tcp", "udp"]).optional(), ...pagination,
    }),
    annotations,
  }, ({ projectId, port, protocol, ...page }) =>
    report(() => readHostsByPort(prisma, access, projectId, port, protocol, page)));

  server.registerTool("get_host_findings", {
    description: "List findings linked to a host in an assigned project. Identify the host by ID or exact IP address. Returns finding titles, severity and the review status for that host.",
    inputSchema: z.strictObject({
      ...hostSelector,
    }),
    annotations,
  }, ({ projectId, hostId, ip, ...page }) =>
    report(() => readHostFindings(prisma, access, projectId, { hostId, ip }, page)));

  server.registerTool("get_finding_hosts", {
    description: "List affected hosts for a finding. Returns hostname when available, IP address and review status for each host.",
    inputSchema: z.strictObject({ projectId, findingId: z.string().trim().min(1).max(128), ...pagination }),
    annotations,
  }, ({ projectId, findingId, ...page }) =>
    report(() => readFindingHosts(prisma, access, projectId, findingId, page)));

  server.registerTool("get_host_services", {
    description: "List recorded ports and services for a host identified by ID or exact IP address. Returns port, protocol, service, product, version and workflow status.",
    inputSchema: z.strictObject(hostSelector), annotations,
  }, ({ projectId, hostId, ip, ...page }) =>
    report(() => readHostServices(prisma, access, projectId, { hostId, ip }, page)));

  server.registerTool("get_finding_details", {
    description: "Read a finding's description, severity, CVSS, references, tags and recent finding notes.",
    inputSchema: z.strictObject({ projectId, findingId: z.string().min(1).max(128) }), annotations,
  }, ({ projectId, findingId }) => report(() => readFindingDetails(prisma, access, projectId, findingId)));

  server.registerTool("get_host_details", {
    description: "Read a host's IP, hostname, OS, tags, workflow status and notes. Identify by host ID or exact IP.",
    inputSchema: z.strictObject({ projectId, hostId: hostSelector.hostId, ip: hostSelector.ip }), annotations,
  }, ({ projectId, hostId, ip }) => report(() => readHostDetails(prisma, access, projectId, { hostId, ip })));

  server.registerTool("get_service_details", {
    description: "Read a service's host, port, protocol, product, version, banner, workflow status and notes.",
    inputSchema: z.strictObject({ projectId, serviceId: z.string().min(1).max(128) }), annotations,
  }, ({ projectId, serviceId }) => report(() => readServiceDetails(prisma, access, projectId, serviceId)));

  server.registerTool("get_review_details", {
    description: "Read one finding review on one host, including notes, status, dates and linked services.",
    inputSchema: z.strictObject({ projectId, findingId: z.string().min(1).max(128), hostId: z.string().min(1).max(128) }), annotations,
  }, ({ projectId, findingId, hostId }) => report(() => readReviewDetails(prisma, access, projectId, findingId, hostId)));

  server.registerTool("get_service_findings", {
    description: "List findings linked to a service, including each review's status on its host.",
    inputSchema: z.strictObject({ projectId, serviceId: z.string().min(1).max(128), ...pagination }), annotations,
  }, ({ projectId, serviceId, ...page }) => report(() => readServiceFindings(prisma, access, projectId, serviceId, page)));

  server.registerTool("search_project", {
    description: "Search hosts by address, hostname or OS, services by name, product or version, and findings by title or description. Choose one record type per call.",
    inputSchema: z.strictObject({ projectId, kind: z.enum(["hosts", "services", "findings"]),
      query: z.string().trim().min(2).max(120), ...pagination }), annotations,
  }, ({ projectId, kind, query, ...page }) => report(() => searchProject(prisma, access, projectId, kind, query, page)));

  server.registerTool("list_imports", {
    description: "List import job IDs, statuses, progress, host counts and timestamps, newest first. Pass nextOffset as offset until null.",
    inputSchema: {
      projectId,
      status: z.enum(IMPORT_STATUSES).optional(),
      ...pagination,
    },
    annotations,
  }, ({ projectId, ...options }) => report(() => readImportPage(prisma, access, projectId, options)));

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: 65536,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
