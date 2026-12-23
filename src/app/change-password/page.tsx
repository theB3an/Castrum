import { redirect } from "next/navigation";
import { SignInPanel } from "@/components/auth/credentials";
import { SessionMonitor } from "@/components/auth/session-monitor";
import { getSession } from "@/lib/auth/server";

export const metadata = { title: "Set a new password" };

export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.mustChange) redirect("/");
  return (
    <>
      <SessionMonitor />
      <SignInPanel mode="setup" username={session.username} />
    </>
  );
}
