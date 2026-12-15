import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { prisma } from "../prisma";
import type { ProjectAccess } from "../services/project-access";
import { listProjects, readProjectSummary } from "../services/project-summary";

function text(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
}

function failure(message: string) {
  return { ...text(message), isError: true };
}

// Each stateless request gets a fresh server closed over its own grants.
export async function serveMcp(request: Request, access: ProjectAccess) {
  const server = new McpServer({ name: "castrum", version: "0.1.0-alpha.3" });
  server.registerTool("list_projects", {
    description: "List the IDs and names of projects shared with this agent.",
    inputSchema: {}, annotations: { readOnlyHint: true },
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
    inputSchema: { projectId: z.string().min(1).max(128) },
    annotations: { readOnlyHint: true },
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
