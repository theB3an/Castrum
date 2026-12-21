"use client";

import { SessionMonitor } from "@/components/auth/session-monitor";
import { signOut } from "@/components/auth/client";
import Link from "next/link";
import { AccountLink, useProjectContext } from "./account-link";
import { ProjectNav } from "./project-nav";
import { Shield, ChevronDown, FolderKanban, UserRound, UsersRound, Bot, History, Settings, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export type ProjectSummary = {
  id: string;
  name: string;
};

export function TopBar({ projects, username }: { projects: ProjectSummary[]; username: string }) {
  const { inAccount, selected } = useProjectContext();
  const current = projects.find(project => project.id === selected);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border/80 bg-fort-950/90 backdrop-blur-md">
        <SessionMonitor />
        <div className="flex h-14 items-center gap-1 sm:gap-4 px-4 lg:px-6">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-brass/30 bg-brass/10 text-brass transition-all group-hover:border-brass/50 group-hover:shadow-brass-sm">
              <Shield className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <span className="font-semibold tracking-wide text-foreground">
              Castrum
            </span>
          </Link>

          <div className="h-5 w-px bg-border/80 hidden sm:block" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="min-w-0 gap-1.5 text-muted-foreground hover:text-foreground max-w-[240px]"
              >
                <FolderKanban className="h-3.5 w-3.5 shrink-0 text-brass/80" />
                <span className="truncate">
                  {current?.name ?? "All projects"}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
                Switch project
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/projects" className="cursor-pointer">
                  All projects
                </Link>
              </DropdownMenuItem>
              {projects.length > 0 && <DropdownMenuSeparator />}
              {projects.map((p) => (
                <DropdownMenuItem key={p.id} asChild>
                  <Link
                    href={`/projects/${p.id}`}
                    className={cn(
                      "cursor-pointer",
                      p.id === current?.id && "text-brass"
                    )}
                  >
                    {p.name}
                  </Link>
                </DropdownMenuItem>
              ))}
              {projects.length === 0 && (
                <DropdownMenuItem
                  disabled
                  className="text-muted-foreground text-xs"
                >
                  No projects yet
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="flex-1" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Account menu" className="shrink-0">
                <UserRound className="text-brass" />
                <span className="hidden sm:inline max-w-32 truncate">{username}</span>
                <ChevronDown className="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem asChild>
                <AccountLink href="/account" className="cursor-pointer"><Settings />Account settings</AccountLink>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <AccountLink href="/account/activity" className="cursor-pointer"><History />Activity history</AccountLink>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <AccountLink href="/account/agents" className="cursor-pointer"><Bot />Agents</AccountLink>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <AccountLink href="/account/users" className="cursor-pointer"><UsersRound />Users</AccountLink>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="cursor-pointer" onSelect={() => void signOut()}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {inAccount && current && <ProjectNav projectId={current.id} />}
    </>
  );
}
