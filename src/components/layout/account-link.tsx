"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";

export function useProjectContext() {
  const { projectId } = useParams();
  const pathname = usePathname();
  const query = useSearchParams();
  const inAccount = pathname === "/account" || pathname.startsWith("/account/");
  return { inAccount, selected: inAccount ? query.get("projectId") : projectId };
}

export function AccountLink({ href, ...props }: React.ComponentProps<typeof Link> & { href: string }) {
  const { selected } = useProjectContext();
  const destination = typeof selected === "string" && selected
    ? { pathname: href, query: { projectId: selected } }
    : href;
  return <Link {...props} href={destination} />;
}
