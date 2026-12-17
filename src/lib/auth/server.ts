import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { WorkspaceWrite } from "../services/workspace-write";
import { prisma } from "../prisma";
import { lookup } from "./core";

export const COOKIE = "castrum_session";

// Reuse a lookup across layouts, metadata and data reads within one server render.
// Reads alone never extend the idle deadline (in particular, import polling).
export const getSession = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? lookup(token) : null;
});

export async function requireSession() {
  const session = await getSession();
  if (!session) {
    const path = (await headers()).get("x-return-path") ?? "/";
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }
  if (session.mustChange) redirect("/change-password");
  return session;
}

function sameOrigin(h: Headers, protocol = "http") {
  const host = h.get("host");
  const scheme = h.get("x-forwarded-proto") ?? protocol;
  if (!host || (scheme !== "http" && scheme !== "https")) return false;
  try {
    return h.get("origin") === new URL(`${scheme}://${host}`).origin;
  } catch {
    return false;
  }
}

export function validOrigin(request: Request) {
  return sameOrigin(request.headers, new URL(request.url).protocol.slice(0, -1));
}

// Require an Origin even when a client omits the header on a Server Action.
export async function requireMutation() {
  const session = await requireSession();
  if (!sameOrigin(await headers())) throw new Error("Invalid request origin.");
  return session;
}

export async function checkApiAccess(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });
  if (session.mustChange) return Response.json({ error: "Change your password first." }, { status: 403 });
  if (request.method !== "GET" && request.method !== "HEAD" && !validOrigin(request)) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  return null;
}

export async function requireWorkspaceWrite(): Promise<WorkspaceWrite & { userId: string }> {
  const { userId } = await requireMutation();
  return { kind: "workspace-write", db: prisma, userId };
}
