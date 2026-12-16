import { authenticateAgent } from "@/lib/mcp/credentials";
import { matchesMcpOrigin, mcpOrigin } from "@/lib/mcp/config";
import { queueAgentImport } from "@/lib/mcp/imports";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ projectId: string }> };

export async function POST(request: Request, { params }: Context) {
  const expected = mcpOrigin();
  if (!expected) return new Response(null, { status: 404 });
  if (!matchesMcpOrigin(request, expected)) return new Response(null, { status: 403 });
  const access = await authenticateAgent(request.headers.get("authorization"));
  if (!access) return new Response(null, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="castrum"' } });
  const { projectId } = await params;
  if (!access.canWrite || access.kind !== "projects" || !access.projectIds.has(projectId)) {
    return Response.json({ error: "Write access denied." }, { status: 403 });
  }
  const response = await queueAgentImport(request, access, projectId);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
