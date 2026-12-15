export type Session = {
  mustChange: boolean;
  serverNow: number;
  warningMs: number;
  idleExpiresAt: number;
  absoluteExpiresAt: number;
  lastLogin: string | null;
};

export function returnToLogin() {
  const next = location.pathname + location.search + location.hash;
  location.replace("/login?next=" + encodeURIComponent(next));
}

export function authRequest(action: "logout", body: { all: boolean }): Promise<void>;
export function authRequest(
  action: "session" | "touch" | "login" | "change",
  body?: Record<string, string>
): Promise<Session>;
export async function authRequest(
  action: "session" | "touch" | "login" | "change" | "logout",
  body: Record<string, string | boolean> = {}
): Promise<Session | void> {
  const response = await fetch("/api/auth/" + action, action === "session"
    ? { cache: "no-store" }
    : {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
  if (response.status === 401 && action === "logout") return;
  if (response.status === 401 && action !== "login") {
    returnToLogin();
    throw new Error("Session expired. Please sign in again.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed. Please try again.");
  return data;
}

export async function signOut(all = false) {
  try {
    await authRequest("logout", { all });
    // Notify other tabs sharing the same session cookie.
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel("castrum:session");
      channel.postMessage("logout");
      channel.close();
    }
    location.replace("/login");
  } catch (error) {
    window.alert(error instanceof Error ? error.message : "Could not sign out.");
  }
}
