import { prisma } from "../prisma";

// The public address is deployment configuration; the on/off switch is stored
// with this engagement's data so it can change without recreating containers.
export function configuredMcpOrigin(): URL | null {
  const value = process.env.MCP_ORIGIN ?? "http://127.0.0.1:3000";
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (value !== url.origin) return null;
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return url.protocol === "https:" || (loopback && url.protocol === "http:") ? url : null;
}

export async function mcpEnabled(): Promise<boolean> {
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
  return settings?.mcpEnabled ?? false;
}

export async function mcpOrigin(): Promise<URL | null> {
  return await mcpEnabled() ? configuredMcpOrigin() : null;
}

export async function changeMcpEnabled(enabled: boolean): Promise<{ error?: string }> {
  if (enabled && !configuredMcpOrigin()) {
    return { error: "MCP_ORIGIN must be a valid HTTPS origin or a loopback HTTP origin." };
  }
  await prisma.appSettings.upsert({
    where: { id: 1 },
    create: { id: 1, mcpEnabled: enabled },
    update: { mcpEnabled: enabled },
  });
  return {};
}

export function matchesMcpOrigin(request: Request, expected: URL) {
  const origin = request.headers.get("origin");
  const protocol = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.slice(0, -1);
  return request.headers.get("host") === expected.host && protocol + ":" === expected.protocol &&
    (origin === null || origin === expected.origin);
}
