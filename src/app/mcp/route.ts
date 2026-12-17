import { handleAgentRequest } from "@/lib/mcp/http";
import { serveMcp } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

function handle(request: Request) {
  return handleAgentRequest(request, "mcp", (access, trace) => serveMcp(request, access, trace));
}

export { handle as POST, handle as GET, handle as DELETE, handle as OPTIONS };
