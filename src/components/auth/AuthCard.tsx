import Link from "next/link";
import { Wallet } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { APP_NAME } from "@/lib/navigation";

/** Centered branded card used by the login and register screens. */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-md">
      <div className="mb-6 flex items-center justify-center gap-2.5">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Wallet className="size-5" />
        </span>
        <span className="text-lg font-semibold">{APP_NAME}</span>
      </div>

      <Card>
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="space-y-1">
            <h1 className="text-xl font-bold">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>

          {children}

          {footer ? (
            <p className="text-center text-sm text-muted-foreground">
              {footer}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        <Link href="/" className="hover:underline">
          ← กลับหน้าแดชบอร์ด
        </Link>
      </p>
    </div>
  );
}
