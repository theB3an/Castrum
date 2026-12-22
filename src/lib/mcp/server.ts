import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { readFindingDetails, readHostDetails, readServiceDetails, readReviewDetails, readServiceFindings, searchProject } from "../services/assessment-reads";
import { readFindingHosts, readHostFindings, readHostServices, readHostsByPort } from "../services/asset-queries";
import { HOST_STATUSES, SERVICE_PROTOCOLS } from "../host-meta";
import { readFindingQueue, readHostQueue, readServiceQueue } from "../services/review-queues";
import { FINDING_SEVERITIES, FINDING_STATUSES } from "../finding-meta";
import { IMPORT_STATUSES, readImportPage } from "../services/import-history";
import { readFindingSummary, readProjectProgress, readReviewSummary } from "../services/project-reports";
import { prisma } from "../prisma";
import type { Diagnostics } from "./diagnostics";
import type { AgentAccess } from "./credentials";
import { executeWrite, writeInputs } from "./writes";
import { queueAgentImport } from "./imports";
import { mcpOrigin } from "./config";
import { maxBytes } from "../imports/storage";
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
export async function serveMcp(request: Request, access: AgentAccess, trace: Diagnostics) {
  const server = new McpServer({ name: "castrum", version: "0.1.0-alpha.3" });
  const registered = new Set<string>();
  const registerTool: McpServer["registerTool"] = (name, config, handler) => {
    registered.add(name);
    return server.registerTool(name, config, handler);
  };
  registerTool("list_projects", {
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
  registerTool("get_project_summary", {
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
  registerTool("get_finding_summary", {
    description: "Count distinct findings by severity. Includes findings with no linked hosts.",
    inputSchema: { projectId }, annotations,
  }, ({ projectId }) => report(() => readFindingSummary(prisma, access, projectId)));

  registerTool("get_review_summary", {
    description: "Count reviews by status, optionally filtered by severity. Counts one review per finding and host pair.",
    inputSchema: { projectId, severity: z.enum(FINDING_SEVERITIES).optional() }, annotations,
  }, ({ projectId, severity }) => report(() => readReviewSummary(prisma, access, projectId, severity)));

  registerTool("get_project_progress", {
    description: "Count hosts and services separately by workflow status. Custom statuses count as other.",
    inputSchema: { projectId }, annotations,
  }, ({ projectId }) => report(() => readProjectProgress(prisma, access, projectId)));

  registerTool("list_findings", {
    description: "Search findings by title and list their IDs, titles, Castrum paths, severity, last update and matching review counts. A status matches if any review has that status. Each finding appears once.",
    inputSchema: z.strictObject({
      projectId, ...pagination,
      severity: z.enum(FINDING_SEVERITIES).optional(),
      status: z.enum(FINDING_STATUSES).optional(),
      title: z.string().trim().min(1).max(300).optional(),
    }),
    annotations,
  }, ({ projectId, ...options }) => report(() => readFindingQueue(prisma, access, projectId, options)));

  registerTool("list_hosts", {
    description: "List host workflow records by status, newest updates first. Returns internal IDs, status and update dates only.",
    inputSchema: workflow, annotations,
  }, ({ projectId, ...options }) => report(() => readHostQueue(prisma, access, projectId, options)));

  registerTool("list_services", {
    description: "List service workflow records by status, newest updates first. Returns internal IDs, status and update dates only. No port filtering.",
    inputSchema: workflow, annotations,
  }, ({ projectId, ...options }) => report(() => readServiceQueue(prisma, access, projectId, options)));

  registerTool("find_hosts_by_port", {
    description: "Find hosts in an assigned project with a service on a given port. Returns host address, hostname, service and workflow status. Filter by TCP, UDP or SCTP if needed.",
    inputSchema: z.strictObject({
      projectId, port: z.number().int().min(0).max(65535),
      protocol: z.enum(SERVICE_PROTOCOLS).optional(), ...pagination,
    }),
    annotations,
  }, ({ projectId, port, protocol, ...page }) =>
    report(() => readHostsByPort(prisma, access, projectId, port, protocol, page)));

  registerTool("get_host_findings", {
    description: "List findings linked to a host in an assigned project. Identify the host by ID or exact IP address. Returns finding titles, severity and the review status for that host.",
    inputSchema: z.strictObject({
      ...hostSelector,
    }),
    annotations,
  }, ({ projectId, hostId, ip, ...page }) =>
    report(() => readHostFindings(prisma, access, projectId, { hostId, ip }, page)));

  registerTool("get_finding_hosts", {
    description: "List affected hosts for a finding. Returns hostname when available, IP address and review status for each host.",
    inputSchema: z.strictObject({ projectId, findingId: z.string().trim().min(1).max(128), ...pagination }),
    annotations,
  }, ({ projectId, findingId, ...page }) =>
    report(() => readFindingHosts(prisma, access, projectId, findingId, page)));

  registerTool("get_host_services", {
    description: "List recorded ports and services for a host identified by ID or exact IP address. Returns port, protocol, service, product, version and workflow status.",
    inputSchema: z.strictObject(hostSelector), annotations,
  }, ({ projectId, hostId, ip, ...page }) =>
    report(() => readHostServices(prisma, access, projectId, { hostId, ip }, page)));

  registerTool("get_finding_details", {
    description: "Read a finding's description, severity, CVSS, references, tags and recent finding notes.",
    inputSchema: z.strictObject({ projectId, findingId: z.string().min(1).max(128) }), annotations,
  }, ({ projectId, findingId }) => report(() => readFindingDetails(prisma, access, projectId, findingId)));

  registerTool("get_host_details", {
    description: "Read a host's IP, hostname, OS, tags, workflow status and notes. Identify by host ID or exact IP.",
    inputSchema: z.strictObject({ projectId, hostId: hostSelector.hostId, ip: hostSelector.ip }), annotations,
  }, ({ projectId, hostId, ip }) => report(() => readHostDetails(prisma, access, projectId, { hostId, ip })));

  registerTool("get_service_details", {
    description: "Read a service's host, port, protocol, product, version, banner, workflow status and notes.",
    inputSchema: z.strictObject({ projectId, serviceId: z.string().min(1).max(128) }), annotations,
  }, ({ projectId, serviceId }) => report(() => readServiceDetails(prisma, access, projectId, serviceId)));

  registerTool("get_review_details", {
    description: "Read one finding review on one host, including notes, status, dates and linked services.",
    inputSchema: z.strictObject({ projectId, findingId: z.string().min(1).max(128), hostId: z.string().min(1).max(128) }), annotations,
  }, ({ projectId, findingId, hostId }) => report(() => readReviewDetails(prisma, access, projectId, findingId, hostId)));

  registerTool("get_service_findings", {
    description: "List findings linked to a service, including each review's status on its host.",
    inputSchema: z.strictObject({ projectId, serviceId: z.string().min(1).max(128), ...pagination }), annotations,
  }, ({ projectId, serviceId, ...page }) => report(() => readServiceFindings(prisma, access, projectId, serviceId, page)));

  registerTool("search_project", {
    description: "Search hosts by address, hostname or OS, services by name, product or version, and findings by title or description. Choose one record type per call.",
    inputSchema: z.strictObject({ projectId, kind: z.enum(["hosts", "services", "findings"]),
      query: z.string().trim().min(2).max(120), ...pagination }), annotations,
  }, ({ projectId, kind, query, ...page }) => report(() => searchProject(prisma, access, projectId, kind, query, page)));

  registerTool("list_imports", {
    description: "List import job IDs, statuses, progress, host counts and timestamps, newest first. Pass nextOffset as offset until null.",
    inputSchema: {
      projectId,
      status: z.enum(IMPORT_STATUSES).optional(),
      ...pagination,
    },
    annotations,
  }, ({ projectId, ...options }) => report(() => readImportPage(prisma, access, projectId, options)));

  if (access.canWrite) {
    registerTool("import_scan", {
      description: "Queue a small UTF-8 nmap XML, nmap greppable or Nessus report. Pass its full text as content. Use get_import_upload for larger files.",
      inputSchema: z.strictObject({ projectId, filename: z.string().min(1).max(255),
        content: z.string().min(1).max(262144) }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ projectId, filename, content }) => {
      if (access.kind !== "projects" || !access.projectIds.has(projectId)) return failure("Write access denied.");
      const bytes = Buffer.byteLength(content, "utf8");
      if (bytes > 262144) return failure("Inline imports are limited to 256 KiB. Use get_import_upload.");
      try {
        const upload = new Request(request.url, { method: "POST", headers: {
          "X-Import-Name": encodeURIComponent(filename), "Content-Length": String(bytes),
        }, body: content });
        const response = await queueAgentImport(upload, access, projectId);
        const result = await response.json() as { id?: string; error?: string };
        return response.ok ? text({ jobId: result.id, status: "queued" }) : failure(result.error ?? "Upload failed.");
      } catch {
        return failure("Could not queue import.");
      }
    });
    registerTool("get_import_upload", {
      description: "Get the raw HTTP upload endpoint for a larger nmap or Nessus file. Use the same agent bearer token used for MCP, and send the file bytes as the request body.",
      inputSchema: { projectId }, annotations,
    }, async ({ projectId }) => {
      if (access.kind !== "projects" || !access.projectIds.has(projectId)) return failure("Project not found.");
      const origin = await mcpOrigin();
      if (!origin) return failure("MCP is disabled.");
      return text({ url: `${origin.origin}/api/agent-imports/${encodeURIComponent(projectId)}`,
        method: "POST", auth: "Authorization: Bearer <same agent token used for MCP>",
        filenameHeader: "X-Import-Name: <URL-encoded filename>", body: "Raw file bytes",
        maxBytes, formats: ["nmap XML", "nmap greppable", "Nessus .nessus"] });
    });
    const writeDescriptions = {
      set_finding_severity: "Change a finding's severity in an assigned project.",
      add_finding: "Create a finding in an assigned project. Link hosts with add_occurrence.",
      add_occurrence: "Link an existing finding to a host in the same project.",
      add_occurrence_note: "Append notes to one finding review on a host.",
      set_occurrence_status: "Change the review status of a finding on a host.",
      add_service: "Add a service to an existing host in the same project.",
      set_service_status: "Change a service's workflow status.",
      set_host_status: "Change a host's workflow status.",
      add_host_note: "Append notes to an existing host.",
      add_service_note: "Append notes to an existing service.",
      add_finding_note: "Add a shared note to an existing finding.",
      update_finding_details: "Update selected finding fields. Pass expectedUpdatedAt from get_finding_details to avoid overwriting a newer edit.",
      link_service_to_occurrence: "Link an existing service to a finding review on the same host.",
      add_host: "Add a host to an assigned project.",
      update_host_details: "Update selected host fields. Pass expectedUpdatedAt from get_host_details.",
      update_service_details: "Update selected service fields. Pass expectedUpdatedAt from get_service_details.",
      delete_finding: "Permanently delete a finding and its linked reviews and report results. Read it first, then pass its updatedAt and confirm true.",
      delete_host: "Permanently delete a host and its linked services and finding reviews. Read it first, then pass its updatedAt and confirm true.",
      delete_service: "Permanently delete a service and its finding links. Read it first, then pass its host ID and updatedAt and confirm true.",
    } as const;
    const writeAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
    const deleteAnnotations = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };
    async function write(action: keyof typeof writeInputs, input: { projectId: string; [key: string]: unknown }) {
      const result = await executeWrite(access, action, input);
      return result.error ? failure(result.error) : text(result);
    }
    registerTool("set_finding_severity", {
      description: writeDescriptions.set_finding_severity, inputSchema: writeInputs.set_finding_severity, annotations: writeAnnotations,
    }, args => write("set_finding_severity", args));
    registerTool("add_finding", {
      description: writeDescriptions.add_finding, inputSchema: writeInputs.add_finding, annotations: writeAnnotations,
    }, args => write("add_finding", args));
    registerTool("add_occurrence", {
      description: writeDescriptions.add_occurrence, inputSchema: writeInputs.add_occurrence, annotations: writeAnnotations,
    }, args => write("add_occurrence", args));
    registerTool("add_occurrence_note", {
      description: writeDescriptions.add_occurrence_note, inputSchema: writeInputs.add_occurrence_note, annotations: writeAnnotations,
    }, args => write("add_occurrence_note", args));
    registerTool("set_occurrence_status", {
      description: writeDescriptions.set_occurrence_status, inputSchema: writeInputs.set_occurrence_status, annotations: writeAnnotations,
    }, args => write("set_occurrence_status", args));
    registerTool("add_service", {
      description: writeDescriptions.add_service, inputSchema: writeInputs.add_service, annotations: writeAnnotations,
    }, args => write("add_service", args));
    registerTool("set_service_status", {
      description: writeDescriptions.set_service_status, inputSchema: writeInputs.set_service_status, annotations: writeAnnotations,
    }, args => write("set_service_status", args));
    registerTool("set_host_status", {
      description: writeDescriptions.set_host_status, inputSchema: writeInputs.set_host_status, annotations: writeAnnotations,
    }, args => write("set_host_status", args));
    registerTool("add_host_note", {
      description: writeDescriptions.add_host_note, inputSchema: writeInputs.add_host_note, annotations: writeAnnotations,
    }, args => write("add_host_note", args));

    registerTool("add_service_note", {
      description: writeDescriptions.add_service_note, inputSchema: writeInputs.add_service_note, annotations: writeAnnotations,
    }, args => write("add_service_note", args));
    registerTool("add_finding_note", {
      description: writeDescriptions.add_finding_note, inputSchema: writeInputs.add_finding_note, annotations: writeAnnotations,
    }, args => write("add_finding_note", args));
    registerTool("update_finding_details", {
      description: writeDescriptions.update_finding_details, inputSchema: writeInputs.update_finding_details, annotations: writeAnnotations,
    }, args => write("update_finding_details", args));
    registerTool("link_service_to_occurrence", {
      description: writeDescriptions.link_service_to_occurrence, inputSchema: writeInputs.link_service_to_occurrence, annotations: writeAnnotations,
    }, args => write("link_service_to_occurrence", args));
    registerTool("add_host", {
      description: writeDescriptions.add_host, inputSchema: writeInputs.add_host, annotations: writeAnnotations,
    }, args => write("add_host", args));
    registerTool("update_host_details", {
      description: writeDescriptions.update_host_details, inputSchema: writeInputs.update_host_details, annotations: writeAnnotations,
    }, args => write("update_host_details", args));
    registerTool("update_service_details", {
      description: writeDescriptions.update_service_details, inputSchema: writeInputs.update_service_details, annotations: writeAnnotations,
    }, args => write("update_service_details", args));
    registerTool("delete_finding", {
      description: writeDescriptions.delete_finding, inputSchema: writeInputs.delete_finding, annotations: deleteAnnotations,
    }, args => write("delete_finding", args));
    registerTool("delete_host", {
      description: writeDescriptions.delete_host, inputSchema: writeInputs.delete_host, annotations: deleteAnnotations,
    }, args => write("delete_host", args));
    registerTool("delete_service", {
      description: writeDescriptions.delete_service, inputSchema: writeInputs.delete_service, annotations: deleteAnnotations,
    }, args => write("delete_service", args));
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: 512 * 1024,
  });
  await server.connect(transport);
  trace.observe(transport, registered);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
