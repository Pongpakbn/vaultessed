import { BrandMark } from "@/components/layout/brand-mark";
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
        <BrandMark size={44} />
        <span className="text-heading-sm">{APP_NAME}</span>
      </div>

      <Card>
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div className="space-y-1">
            <h1 className="text-heading-md">{title}</h1>
            <p className="text-sm text-text-secondary">{description}</p>
          </div>

          {children}

          {footer ? (
            <p className="text-center text-sm text-text-secondary">
              {footer}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
