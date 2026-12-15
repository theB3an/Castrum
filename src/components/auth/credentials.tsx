"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authRequest, signOut } from "./client";

type Mode = "login" | "setup" | "account";

function PasswordField({ name, label }: { name: string; label: string }) {
  const [visible, setVisible] = useState(false);
  const current = name === "current" || name === "password";
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name} className="text-foreground">{label}</Label>
      <div className="relative">
        <Input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={current ? "current-password" : "new-password"}
          required
          spellCheck={false}
          autoCapitalize="none"
          className="h-10 pr-11"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-0.5 top-0.5 text-muted-foreground"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </div>
    </div>
  );
}

function destination() {
  const next = new URLSearchParams(location.search).get("next");
  if (!next || !/^\/(?:projects|account)(?:[/?#]|$)/.test(next)) return "/";
  const url = new URL(next, location.origin);
  return url.origin === location.origin ? url.href : "/";
}

export function CredentialsForm({ mode }: { mode: Mode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState(false);
  const login = mode === "login";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "");
    setBusy(true);
    setUpdated(false);
    setError("");
    try {
      if (login) {
        const session = await authRequest("login", {
          username: value("username"),
          password: value("password"),
        });
        location.replace(session.mustChange
          ? "/change-password" + location.search
          : destination());
        return;
      }
      const next = value("next");
      if ([...next].length < 12 || [...next].length > 128) {
        throw new Error("Use 12 to 128 characters for your new password.");
      }
      if (value("confirm") !== next) throw new Error("The new passwords do not match.");
      await authRequest("change", { current: value("current"), next });
      if (mode === "setup") {
        location.replace(destination());
        return;
      }
      form.reset();
      setUpdated(true);
      window.dispatchEvent(new Event("castrum:session-changed"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    }
    setBusy(false);
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-5">
      {login ? (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="username" className="text-foreground">Username</Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              defaultValue="castrum"
              className="h-10"
              required
            />
          </div>
          <PasswordField name="password" label="Password" />
        </>
      ) : (
        <>
          <input type="hidden" name="username" value="castrum" autoComplete="username" />
          {mode === "account" && <PasswordField name="current" label="Current password" />}
          <div className="space-y-2">
            <PasswordField name="next" label="New password" />
            <p className="text-xs text-muted-foreground">Use 12 to 128 characters. Spaces are allowed.</p>
          </div>
          <PasswordField name="confirm" label="Confirm new password" />
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {updated && <p role="status" className="text-sm text-emerald-400">Password changed. All other sessions were signed out.</p>}
      <Button type="submit" className="h-10 w-full" disabled={busy}>
        {login ? "Sign in" : mode === "setup" ? "Change password and continue" : "Change password"}
        {mode !== "account" && <ArrowRight />}
      </Button>
    </form>
  );
}

export function SignInPanel({ mode }: { mode: "login" | "setup" }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm animate-slide-up space-y-7 rounded-xl border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-center gap-3 font-semibold tracking-wide">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-brass/30 bg-brass/10 text-brass shadow-brass-sm">
            <Shield className="h-5 w-5" strokeWidth={1.75} />
          </div>
          Castrum
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "login" ? "Sign in" : "Set a new password"}
          </h1>
          {mode === "setup" && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Replace the temporary password for <span className="font-mono text-foreground">castrum</span> to access your projects.
            </p>
          )}
        </div>
        <CredentialsForm mode={mode} />
        {mode === "setup" && (
          <Button className="w-full" variant="ghost" onClick={() => signOut()}>Sign out</Button>
        )}
      </div>
    </main>
  );
}

export function SignOutAll() {
  return (
    <Button variant="outline" onClick={() => signOut(true)}>Sign out all sessions</Button>
  );
}
