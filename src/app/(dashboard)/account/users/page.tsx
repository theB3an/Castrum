import { AccountLink } from "@/components/layout/account-link";
import { requireSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { CreateUserForm } from "./create-user-form";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  await requireSession();
  const users = await prisma.user.findMany({
    select: { id: true, username: true, lastLogin: true, temporaryExpiresAt: true },
    orderBy: { username: "asc" },
  });
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div>
        <AccountLink href="/account" className="text-sm text-brass hover:underline">← Account settings</AccountLink>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Users</h1>
        <p className="mt-1 text-sm text-muted-foreground">All users can access and change every project. Any signed-in user can create another account.</p>
      </div>
      <CreateUserForm />
      <section className="space-y-3">
        <h2 className="font-semibold">Accounts</h2>
        <ul className="divide-y divide-border rounded-lg border border-border bg-card/60">
          {users.map(user => (
            <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span className="font-mono">{user.username}</span>
              <span className="text-muted-foreground">
                {user.temporaryExpiresAt
                  ? user.temporaryExpiresAt.getTime() > Date.now() ? "Temporary password pending" : "Temporary password expired"
                  : user.lastLogin ? `Last signed in ${user.lastLogin.toUTCString()}` : "Has not signed in"}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">To issue a new temporary password, run <code className="font-mono">docker compose exec app castrum reset-password &lt;username&gt;</code> on the Docker host.</p>
      </section>
    </div>
  );
}
