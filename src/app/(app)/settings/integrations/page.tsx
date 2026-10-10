// /settings/integrations — external account linking (Discord first).
// Server component: reads the signed-in user's connection state once,
// then hands it to the client component for actions and banners.
// The proxy already keeps this page behind /login.

import { Suspense } from "react";
import type { Metadata } from "next";

import { IntegrationsContent } from "@/components/settings/integrations-content";
import { SETTINGS } from "@/components/settings/settings-sections";
import {
  getDiscordConnectionStatus,
  isDiscordConnectionError,
  type DiscordConnectionStatus,
} from "@/lib/data/discord-connection";
import {
  getLineConnectionStatus,
  type LineLinkStatus,
} from "@/lib/data/line-link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: SETTINGS.integrations.label,
};

export default async function IntegrationsPage() {
  let signedIn = false;
  let initialStatus: DiscordConnectionStatus = {
    connected: false,
    discordUserId: null,
  };
  let initialLineStatus: LineLinkStatus = {
    linked: false,
    lineUserId: null,
  };
  let initialError: string | null = null;

  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      signedIn = true;
      try {
        initialStatus = await getDiscordConnectionStatus(supabase, data.user.id);
        initialLineStatus = await getLineConnectionStatus(supabase, data.user.id);
      } catch (error) {
        initialError = isDiscordConnectionError(error)
          ? error.message
          : "อ่านสถานะการเชื่อมต่อไม่สำเร็จ โปรดลองรีเฟรชหน้า";
      }
    }
  } catch {
    // Supabase not configured (demo mode) — the signed-out card shows.
  }

  return (
    <Suspense fallback={null}>
      <IntegrationsContent
        signedIn={signedIn}
        initialStatus={initialStatus}
        initialLineStatus={initialLineStatus}
        initialError={initialError}
      />
    </Suspense>
  );
}
