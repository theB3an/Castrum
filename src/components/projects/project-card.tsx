"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Server, Bug, ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DeleteProjectButton } from "./delete-project-button";
import { formatRelative } from "@/lib/utils";

type ProjectCardProps = {
  project: {
    id: string;
    name: string;
    description: string | null;
    updatedAt: Date | string;
    _count: {
      hosts: number;
      findings: number;
    };
  };
  index?: number;
  showDelete?: boolean;
};

export function ProjectCard({ project, index = 0, showDelete = false }: ProjectCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
    >
      <Card className="flex h-full flex-col transition-all duration-200 hover:border-brass/35 hover:shadow-brass-sm bg-card/80">
        <Link href={`/projects/${project.id}`} className="block flex-1 group">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <CardTitle className="text-base group-hover:text-brass transition-colors line-clamp-1">
                {project.name}
              </CardTitle>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-brass" />
            </div>
            {project.description && (
              <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                {project.description}
              </p>
            )}
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="gap-1 font-normal">
                  <Server className="h-3 w-3" />
                  {project._count.hosts}
                </Badge>
                <Badge variant="secondary" className="gap-1 font-normal">
                  <Bug className="h-3 w-3" />
                  {project._count.findings}
                </Badge>
              </div>
              <span className="text-xs text-muted-foreground font-mono">
                {formatRelative(project.updatedAt)}
              </span>
            </div>
          </CardContent>
        </Link>
        {showDelete && (
          <div className="flex justify-end border-t border-border/60 px-5 py-2">
            <DeleteProjectButton projectId={project.id} projectName={project.name} />
          </div>
        )}
      </Card>
    </motion.div>
  );
}
