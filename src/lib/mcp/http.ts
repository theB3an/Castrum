import { configuredMcpOrigin, matchesMcpOrigin, mcpOrigin } from "./config";
import { authenticateAgent, type AgentAccess } from "./credentials";
import { diagnostics, type Diagnostics } from "./diagnostics";

export async function handleAgentRequest(request: Request, endpoint: "mcp" | "upload",
  run: (access: AgentAccess, trace: Diagnostics) => Promise<Response>) {
  const trace = diagnostics(endpoint);
  function reject(status: number, reason: string) {
    trace.log(status === 405 && request.method === "GET" ? "debug" : "error", "rejected", { status, reason });
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (status === 401) headers.set("WWW-Authenticate", 'Bearer realm="castrum"');
    if (status === 405) headers.set("Allow", "POST");
    return new Response(null, { status, headers });
  }
  const expected = await mcpOrigin();
  if (!expected) return reject(404, configuredMcpOrigin() ? "disabled" : "invalid_config");
  if (!matchesMcpOrigin(request, expected)) return reject(403, "origin_mismatch");
  // Streamable HTTP clients can probe GET for an optional event stream.
  if (request.method !== "POST") return reject(405, "method_not_allowed");
  try {
    const header = request.headers.get("authorization");
    const access = await authenticateAgent(header);
    if (!access) return reject(401, header ? "invalid_token" : "missing_token");
    trace.identify(access.agentId);
    trace.log("debug", "authenticated", { canWrite: access.canWrite });
    const response = await run(access, trace);
    response.headers.set("Cache-Control", "no-store");
    const status = response.status;
    if (!response.ok) {
      const reason = status === 403 ? "write_denied" : status === 413 ? "too_large"
        : status === 409 ? "project_changed" : "request_failed";
      trace.log("error", "response", { status, reason });
    } else trace.log(endpoint === "upload" ? "info" : "debug", "response", { status });
    return response;
  } catch {
    return reject(500, "internal_error");
  }
}
