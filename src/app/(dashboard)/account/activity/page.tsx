import { AccountLink } from "@/components/layout/account-link";
import { requireSession } from "@/lib/auth/server";
import { recentActivity } from "@/lib/services/activity";
import { RefreshControl } from "./refresh-control";

export const metadata = { title: "Activity history" };

// Keep names on one line even when pasted from a multiline source.
function label(value: string) {
  return value.replace(/[\s\u202a-\u202e\u2066-\u2069]+/gu, " ");
}

export default async function ActivityPage() {
  const { userId } = await requireSession();
  const entries = await recentActivity(userId);
  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-8">
      <AccountLink href="/account" className="text-sm text-brass hover:underline">← Account settings</AccountLink>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Activity history</h1>
          <p className="mt-1 text-sm text-muted-foreground">Latest 100 actions by you and your agents · Newest first · UTC</p>
        </div>
        <RefreshControl />
      </div>
      <ol aria-label="Activity history" className="max-h-[65vh] overflow-auto rounded-lg border border-border bg-secondary/30 p-4 font-mono text-xs leading-6">
        {entries.length === 0 && <li className="text-muted-foreground">No activity recorded yet.</li>}
        {entries.map(entry => (
          <li key={entry.id} className="[overflow-wrap:anywhere] hover:bg-secondary">
            <time className="text-muted-foreground" dateTime={entry.time}>{entry.time.slice(0, 19).replace("T", " ")}</time>
            {"  "}<span className="text-brass">[{label(entry.actor)}]</span>
            {entry.project && " [" + label(entry.project) + "]"}
            {" " + entry.action.replaceAll("_", " ")}
            {entry.target && " · " + label(entry.target)}
            {entry.fields && <span className="text-muted-foreground"> ({entry.fields})</span>}
          </li>
        ))}
      </ol>
    </main>
  );
}
