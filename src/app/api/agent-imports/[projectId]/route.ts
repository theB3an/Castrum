import { handleAgentRequest } from "@/lib/mcp/http";
import { queueAgentImport } from "@/lib/mcp/imports";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ projectId: string }> };

export async function POST(request: Request, { params }: Context) {
  return handleAgentRequest(request, "upload", async access => {
    const { projectId } = await params;
    if (!access.canWrite || access.kind !== "projects" || !access.projectIds.has(projectId)) {
      return Response.json({ error: "Write access denied." }, { status: 403 });
    }
    return queueAgentImport(request, access, projectId);
  });
}
