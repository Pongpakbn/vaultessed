// POST /api/account/delete   body: { email }
//
// Permanently deletes the signed-in user's auth account. Every table
// references profiles, and profiles references auth.users, all with
// ON DELETE CASCADE, so this removes all of the user's data. The user
// must type their own email; the id comes from the server session.

import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";

import { deleteConfirmationMatches } from "@/lib/auth";
import { captureException } from "@/lib/monitoring";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  let user: User | null = null;
  let supabase: SupabaseClient;
  let service: SupabaseClient;
  try {
    supabase = await createSupabaseServerClient();
    ({ data: { user } } = await supabase.auth.getUser());
    service = getSupabaseServiceRoleClient();
  } catch {
    return NextResponse.json(
      { error: "not_configured", message: "ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล" },
      { status: 503 }
    );
  }

  if (!user) {
    return NextResponse.json(
      { error: "not_authenticated", message: "กรุณาเข้าสู่ระบบก่อน" },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const typed = typeof body?.email === "string" ? body.email : "";
  if (!deleteConfirmationMatches(typed, user.email)) {
    return NextResponse.json(
      { error: "confirmation_mismatch", message: "อีเมลที่พิมพ์ไม่ตรงกับบัญชีนี้" },
      { status: 400 }
    );
  }

  // End the session first (clears the auth cookies on this response):
  // once the user is gone, a sign-out from the browser gets a 403.
  await supabase.auth.signOut();
  const { error } = await service.auth.admin.deleteUser(user.id);
  if (error) {
    await captureException(error, { path: "account_delete" });
    return NextResponse.json(
      { error: "database", message: "ลบบัญชีไม่สำเร็จ โปรดลองอีกครั้ง" },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}
