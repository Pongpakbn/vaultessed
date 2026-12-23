import { NotFoundIllustration } from "@pongpakbn/illustrations";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <NotFoundIllustration className="w-full max-w-60" />
        <div>
          <h1 className="text-heading-sm">Page not found</h1>
          <p className="mt-1 text-sm text-text-secondary">
            This page may have been moved or deleted, or the address was mistyped
          </p>
        </div>
        <Button render={<Link href="/" />}>Back to the dashboard</Button>
      </CardContent>
    </Card>
  );
}
