import { randomUUID } from "node:crypto";
import type { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { writeInputs } from "./writes";

const levels = ["off", "error", "info", "debug"] as const;
type Level = typeof levels[number];

export function diagnostics(endpoint: "mcp" | "upload") {
  const level = levels.find(value => value === process.env.MCP_LOG_LEVEL) ?? "error";
  const requestId = randomUUID();
  const start = performance.now();
  let agentId: string | undefined;
  function log(severity: Exclude<Level, "off">, event: string, fields: Record<string, string | number | boolean> = {}) {
    if (levels.indexOf(severity) > levels.indexOf(level)) return;
    const line = "[MCP] " + JSON.stringify({ level: severity, event, endpoint, requestId, agentId,
      durationMs: Math.round(performance.now() - start), ...fields });
    if (severity === "error") console.error(line);
    else console.info(line);
  }

  // Observe parsed messages without copying request bodies or serializing tool data.
  function observe(transport: WebStandardStreamableHTTPServerTransport, registered: Set<string>) {
    if (level === "off") return;
    const calls = new Map<string | number, string>();
    const receive = transport.onmessage;
    const send = transport.send.bind(transport);
    transport.onmessage = (message, extra) => {
      if ("method" in message && "id" in message) {
        const method = ["tools/call", "tools/list", "initialize"].includes(message.method) ? message.method : "other";
        log("debug", "request", { method });
        if (method === "tools/call") {
          const name = message.params?.name;
          const known = typeof name === "string" && (registered.has(name) || Object.hasOwn(writeInputs, name)
            || name === "import_scan" || name === "get_import_upload");
          calls.set(message.id, known ? name : "unknown");
        }
      }
      receive?.(message, extra);
    };
    transport.send = async (message, options) => {
      if ("id" in message && message.id != null && !("method" in message)) {
        const tool = calls.get(message.id);
        calls.delete(message.id);
        if (tool) {
          const result = "result" in message ? message.result : undefined;
          if (!result || result.isError) {
            const first = Array.isArray(result?.content) ? result.content[0] : undefined;
            const detail = typeof first?.text === "string" ? first.text : "";
            const reason = tool === "unknown" ? "unknown_tool" : !registered.has(tool) ? "write_disabled"
              : detail.includes("Invalid arguments for tool") ? "invalid_arguments"
              : detail.includes("Write access denied") ? "write_denied"
              : detail.includes("not found or changed") ? "conflict_or_missing"
              : detail.includes("not found") ? "not_found"
              : detail.includes("already exists") ? "duplicate" : "tool_failed";
            log("error", "tool", { tool, reason });
          } else log("info", "tool", { tool, status: "success" });
        } else if ("error" in message) log("error", "protocol_error", { code: message.error.code });
      }
      return send(message, options);
    };
  }
  return { log, observe, identify(id: string) { agentId = id; } };
}
export type Diagnostics = ReturnType<typeof diagnostics>;
