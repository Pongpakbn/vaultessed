import type { Metadata } from "next";
import { AuthLayout, AuthStatus } from "@pongpakbn/auth";
import { AlertTriangleIcon } from "@pongpakbn/icons";

export const metadata: Metadata = { title: "Could not sign in", robots: { index: false, follow: false } };

const LINK_CLASS = "wds-focus-ring inline-flex h-control-lg items-center justify-center rounded-control-md bg-action-primary-default px-inline-lg text-label-md text-action-primary-foreground";

// Where the auth routes send someone when sign-in could not finish: an expired or reused link, a lost transaction, or
// (reason=unconfigured) a copy of the app that has no sign-in set up, as in local development and the sample mode.
export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const unconfigured = reason === "unconfigured";
  return (
    <AuthLayout lang="en">
      <AuthStatus
        icon={<AlertTriangleIcon size="lg" />}
        tone="warning"
        title={unconfigured ? "Sign-in is not set up yet" : "This sign-in link no longer works"}
        body={unconfigured ? "This app is not connected to the sign-in service, so you cannot sign in. Use demo mode to look around without signing in" : "The link has expired or was already used. Please sign in again"}
        hint={unconfigured ? "Demo data is not saved and disappears when you reload the page" : "Open the link in the same browser where you started signing in"}
        actions={
          // /auth/login is a route handler that redirects off-site, so it needs a full navigation, not <Link>.
          <a className={LINK_CLASS} href={unconfigured ? "/" : "/auth/login"}>
            {unconfigured ? "Back to demo mode" : "Sign in again"}
          </a>
        }
      />
    </AuthLayout>
  );
}
