import { redirect } from "next/navigation";
import { SignInPanel } from "@/components/auth/credentials";
import { getSession } from "@/lib/auth/server";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect(session.mustChange ? "/change-password" : "/");
  return <SignInPanel mode="login" />;
}
