import { matchesMcpOrigin, mcpOrigin } from "@/lib/mcp/config";
import { authenticateAgent } from "@/lib/mcp/credentials";
import { serveMcp } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

function reject(status: number, headers: Record<string, string> = {}) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

async function handle(request: Request) {
  const expected = mcpOrigin();
  if (!expected) return reject(404);
  if (!matchesMcpOrigin(request, expected)) return reject(403);
  if (request.method !== "POST") return reject(405, { Allow: "POST" });
  try {
    const access = await authenticateAgent(request.headers.get("authorization"));
    if (!access) return reject(401, { "WWW-Authenticate": 'Bearer realm="castrum"' });
    const response = await serveMcp(request, access);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return reject(500);
  }
}

export { handle as POST, handle as GET, handle as DELETE, handle as OPTIONS };
