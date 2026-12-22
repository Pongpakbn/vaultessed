// POST /api/account/delete   body: { email }
//
// Permanently deletes the signed-in user's auth account. Every table
// references profiles, and profiles references auth.users, all with
// ON DELETE CASCADE, so this removes all of the user's data. The user
// must type their own email; the id comes from the verified Workspace
// session, never from the request.

import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clearCookie, cookieNames } from "@pongpakbn/auth/core";
import type { AuthUser } from "@pongpakbn/auth";

import { deleteConfirmationMatches } from "@/lib/auth";
import { captureException } from "@/lib/monitoring";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";
import { getAuthConfig, getServerSession } from "@/lib/workspace-auth";

export async function POST(request: Request) {
  let user: AuthUser | null = null;
  let service: SupabaseClient;
  let secure = true;
  try {
    const config = getAuthConfig();
    if (!config) throw new Error("not configured");
    secure = new URL(config.appUrl).protocol === "https:";
    user = (await getServerSession(config))?.user ?? null;
    service = getSupabaseServiceRoleClient();
  } catch {
    return NextResponse.json(
      { error: "not_configured", message: "The app is not connected to a database yet" },
      { status: 503 }
    );
  }

  if (!user) {
    return NextResponse.json(
      { error: "not_authenticated", message: "Please sign in first" },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const typed = typeof body?.email === "string" ? body.email : "";
  if (!deleteConfirmationMatches(typed, user.email)) {
    return NextResponse.json(
      { error: "confirmation_mismatch", message: "The email you typed does not match this account" },
      { status: 400 }
    );
  }

  const { error } = await service.auth.admin.deleteUser(user.id);
  if (error) {
    await captureException(error, { path: "account_delete" });
    return NextResponse.json(
      { error: "database", message: "Could not delete the account. Please try again" },
      { status: 500 }
    );
  }

  // The account is gone: drop this app's session cookies too. (The Workspace's own
  // session for that user stops working the moment the user no longer exists.)
  const names = cookieNames(secure);
  const response = NextResponse.json({ ok: true });
  for (const name of [names.access, names.refresh, names.transaction]) {
    response.headers.append("Set-Cookie", clearCookie(name, { secure, sameSite: "Lax" }));
  }
  return response;
}
