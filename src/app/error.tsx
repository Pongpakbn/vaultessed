"use client";

// Route-level error boundary: shown when a page throws during render.

import { ErrorIllustration } from "@pongpakbn/illustrations";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <ErrorIllustration className="w-full max-w-60" />
        <div>
          <h2 className="text-heading-sm">Something went wrong</h2>
          <p className="mt-1 text-sm text-text-secondary">
            This page could not be shown. Please try again
          </p>
        </div>
        <Button onClick={() => retry()}>Try again</Button>
      </CardContent>
    </Card>
  );
}
