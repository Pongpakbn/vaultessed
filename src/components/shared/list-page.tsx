"use client";

// Shared scaffolding for the list screens (expenses, incomes, bills,
// budgets). Each screen used to carry its own copy of these cards,
// skeletons and helpers — byte-identical except for one string — so a
// visual tweak had to be made four times. One home now.


import { AlertTriangleIcon } from "@pongpakbn/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Short unique id for rows added in mock mode. */
export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/** The "ตัวอย่างข้อมูล (Demo)" banner shown while on the mock source. */
export function DemoBanner({
  message,
  onSwitchToReal,
}: {
  message: React.ReactNode;
  /** Omit when real mode is impossible (no Supabase credentials). */
  onSwitchToReal?: () => void;
}) {
  return (
    <div className="mb-4 flex flex-col gap-2 rounded-container-sm border border-feedback-warning-border/40 bg-feedback-warning-solid/10 px-4 py-3 text-sm text-feedback-warning-foreground sm:flex-row sm:items-center sm:justify-between">
      <p>
        <span className="font-medium">ตัวอย่างข้อมูล (Demo)</span> — {message}
      </p>
      {onSwitchToReal ? (
        <Button variant="outline" size="sm" onClick={onSwitchToReal}>
          เชื่อมต่อฐานข้อมูลจริง
        </Button>
      ) : null}
    </div>
  );
}

/** Row-skeleton card shown while the list loads. */
export function ListLoadingCard({ rows = 6 }: { rows?: number }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

/** Load-failure card: empty state + retry (+ dev-only mock escape). */
export function ListErrorCard({
  title,
  description,
  onRetry,
  onUseMock,
}: {
  title: string;
  /** Load-error message from the source hook, null while unset. */
  description?: string | null;
  onRetry: () => void;
  /** Dev-only fallback; omit in production builds. */
  onUseMock?: () => void;
}) {
  return (
    <Card>
      <CardContent>
        <EmptyState
          icon={<AlertTriangleIcon className="size-8 text-feedback-danger-foreground/70" />}
          title={title}
          description={description ?? "กรุณาลองอีกครั้ง"}
        />
        <div className="flex flex-wrap justify-center gap-2 pb-2">
          <Button variant="outline" onClick={onRetry}>
            ลองใหม่
          </Button>
          {onUseMock ? (
            <Button variant="ghost" onClick={onUseMock}>
              ใช้ข้อมูลตัวอย่าง (เฉพาะ Development)
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
