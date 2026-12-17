import { recordActivity } from "@/lib/services/activity";
import { NextResponse } from "next/server";
import { changePassword, login, logout, PasswordError, touch, type SessionInfo } from "@/lib/auth/core";
import { COOKIE, getSession, validOrigin } from "@/lib/auth/server";

type Context = { params: Promise<{ action: string }> };
const headers = { "Cache-Control": "no-store" };
const error = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status, headers });
const unauthorized = () => error("Please sign in again.", 401);

function describe(session: SessionInfo) {
  const { mustChange, idleExpiresAt, absoluteExpiresAt, lastLogin } = session;
  return NextResponse.json({
    mustChange, idleExpiresAt, absoluteExpiresAt, lastLogin,
    serverNow: Date.now(),
    warningMs: Math.min(120000, Number(process.env.AUTH_IDLE_TIMEOUT_MINUTES ?? 30) * 30000),
  }, { headers });
}

function setSession(request: Request, session: SessionInfo | null) {
  const response = session ? describe(session) : NextResponse.json({}, { headers });
  response.cookies.set(COOKIE, session?.token ?? "", {
    httpOnly: true,
    sameSite: "lax",
    secure: request.headers.get("origin")?.startsWith("https://"),
    path: "/",
    ...(!session && { maxAge: 0 }),
  });
  return response;
}

export async function GET(_: Request, { params }: Context) {
  if ((await params).action !== "session") return error("Not found", 404);
  const session = await getSession();
  return session ? describe(session) : unauthorized();
}

export async function POST(request: Request, { params }: Context) {
  if (!validOrigin(request)) return error("Invalid origin", 403);
  const { action } = await params;
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return error("Invalid request");
  if (action === "login") {
    const { username, password } = data;
    if (typeof username !== "string" || typeof password !== "string") return error("Invalid request");
    const session = await login(username, password);
    console.info(session ? "Authentication succeeded" : "Authentication failed");
    if (!session) return error("Invalid username or password.", 401);
    return setSession(request, session);
  }

  const session = await getSession();
  if (!session) return unauthorized();
  switch (action) {
    case "touch": {
      const updated = await touch(session.token);
      return updated ? describe(updated) : unauthorized();
    }
    case "logout":
      await logout(session.token, data.all === true);
      await recordActivity(session.userId, data.all === true ? "logout_all" : "logout");
      console.info(data.all === true ? "Signed out all sessions" : "Signed out");
      return setSession(request, null);
    case "change": {
      const { current = "", next } = data;
      if (typeof current !== "string" || typeof next !== "string") return error("Invalid request");
      try {
        const renewed = await changePassword(session.token, current, next);
        if (renewed) console.info("Password changed and previous sessions revoked");
        return renewed ? setSession(request, renewed) : error("Incorrect current password.");
      } catch (cause) {
        if (cause instanceof PasswordError) return error(cause.message);
        throw cause;
      }
    }
    default:
      return error("Not found", 404);
  }
}
