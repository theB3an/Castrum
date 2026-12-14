import Link from "next/link";
import { Shield } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="text-center space-y-4 max-w-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-brass/30 bg-brass/10 text-brass">
          <Shield className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold">Not found</h1>
        <p className="text-sm text-muted-foreground">
          This fort section doesn&apos;t exist or the project was removed.
        </p>
        <Button asChild variant="brass" size="sm">
          <Link href="/">Return to base</Link>
        </Button>
      </div>
    </div>
  );
}
