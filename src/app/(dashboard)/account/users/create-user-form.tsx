"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createUser } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateUserForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState<{ username: string; password: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const username = String(new FormData(form).get("username") ?? "").trim().toLowerCase();
    setBusy(true);
    setError("");
    setIssued(null);
    try {
      const result = await createUser(username);
      if (result.error) setError(result.error);
      else if (result.username && result.password) {
        setIssued({ username: result.username, password: result.password });
        form.reset();
        router.refresh();
      }
    } catch {
      setError("Could not create the user. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card/60 p-5">
      <div>
        <h2 className="font-semibold">Create user</h2>
        <p className="mt-1 text-sm text-muted-foreground">A temporary password will be shown once and expires after 24 hours. The new user must change it at first sign-in.</p>
      </div>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="new-username">Username</Label>
          <Input id="new-username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false}
            pattern="[a-zA-Z][a-zA-Z0-9._-]{2,31}" title="3 to 32 letters, numbers, dots, hyphens or underscores; start with a letter"
            minLength={3} maxLength={32} required disabled={busy} />
        </div>
        <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create user"}</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {issued && <div role="status" className="space-y-2 rounded-md border border-brass/40 bg-brass/10 p-4 text-sm">
        <p className="font-medium">Copy these credentials now. The password will not be shown again.</p>
        <p>Username: <code className="font-mono select-all">{issued.username}</code></p>
        <p>Temporary password: <code className="font-mono select-all break-all">{issued.password}</code></p>
      </div>}
    </section>
  );
}
