// Deployment policy stays separate from credentials and project grants.
export function mcpOrigin(): URL | null {
  if (process.env.MCP_ENABLED !== "true") return null;
  const value = process.env.MCP_ORIGIN ?? "http://127.0.0.1:3000";
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (value !== url.origin) return null;
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return url.protocol === "https:" || (loopback && url.protocol === "http:") ? url : null;
}

export function matchesMcpOrigin(request: Request, expected: URL) {
  const origin = request.headers.get("origin");
  const protocol = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.slice(0, -1);
  return request.headers.get("host") === expected.host && protocol + ":" === expected.protocol &&
    (origin === null || origin === expected.origin);
}
