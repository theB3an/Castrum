import { AccountLink } from "@/components/layout/account-link";
import { CredentialsForm, SignOutAll } from "@/components/auth/credentials";
import { Card } from "@/components/ui/card";
import { requireSession } from "@/lib/auth/server";

export const metadata = { title: "Account settings" };

export default async function AccountPage() {
  const { lastLogin, username } = await requireSession();
  return (
    <div className="mx-auto max-w-lg space-y-6 px-4 py-8">
      <div>
        <p className="mb-1 font-mono text-xs uppercase tracking-widest text-brass">{username}</p>
        <h1 className="text-2xl font-semibold tracking-tight">Account settings</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {lastLogin ? "Previous sign-in · " + new Date(lastLogin).toUTCString() : "First sign-in"}
        </p>
      </div>
      <AccountLink href="/account/agents" className="block rounded-lg border border-border p-5 hover:border-brass/50">
        <span className="font-semibold text-brass">Manage agents →</span>
        <p className="mt-1 text-sm text-muted-foreground">Control MCP project access and API tokens.</p>
      </AccountLink>
      <AccountLink href="/account/users" className="block rounded-lg border border-border p-5 hover:border-brass/50">
        <span className="font-semibold text-brass">Users →</span>
        <p className="mt-1 text-sm text-muted-foreground">Create accounts with the same workspace access.</p>
      </AccountLink>
      <AccountLink href="/account/activity" className="block rounded-lg border border-border p-5 hover:border-brass/50">
        <span className="font-semibold text-brass">Activity history →</span>
        <p className="mt-1 text-sm text-muted-foreground">Review your actions and changes made by your agents.</p>
      </AccountLink>
      <Card className="space-y-5 p-6">
        <div className="space-y-1">
          <h2 className="font-semibold">Password</h2>
          <p className="text-sm text-muted-foreground">Changing your password signs out all other sessions.</p>
        </div>
        <CredentialsForm mode="account" />
      </Card>
      <Card className="space-y-4 p-6">
        <div className="space-y-1">
          <h2 className="font-semibold">Sessions</h2>
          <p className="text-sm text-muted-foreground">Sign out everywhere, including this browser.</p>
        </div>
        <SignOutAll />
      </Card>
    </div>
  );
}
