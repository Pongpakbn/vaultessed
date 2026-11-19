"use client";

// Route-level error boundary: shown when a page throws during render.

import { AlertTriangleIcon } from "@pongpakbn/icons";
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
        <AlertTriangleIcon className="size-10 text-feedback-warning-foreground" />
        <div>
          <h2 className="text-heading-sm">เกิดข้อผิดพลาด</h2>
          <p className="mt-1 text-sm text-text-secondary">
            ไม่สามารถแสดงหน้านี้ได้ กรุณาลองอีกครั้ง
          </p>
        </div>
        <Button onClick={() => retry()}>ลองใหม่</Button>
      </CardContent>
    </Card>
  );
}
