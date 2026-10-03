// POST /api/integrations/discord/unlink
//
// Removes the Discord link from the signed-in user's own profile.
// Runs through the user's authenticated session (RLS owner-only) —
// no service role key, and the id filter comes from the session.

import { NextResponse } from "next/server";

import {
  isDiscordConnectionError,
  unlinkDiscordAccount,
} from "@/lib/data/discord-connection";
import { captureException } from "@/lib/monitoring";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  let supabase = null;
  let user = null;
  try {
    supabase = await createSupabaseServerClient();
    ({ data: { user } } = await supabase.auth.getUser());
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

  try {
    const status = await unlinkDiscordAccount(supabase, user.id);
    return NextResponse.json({ ok: true, status });
  } catch (error) {
    // Monitoring — scrubbed, nothing sensitive involved.
    await captureException(error, { path: "discord_unlink" });
    const kind = isDiscordConnectionError(error) ? error.kind : "database";
    const message = isDiscordConnectionError(error)
      ? error.message
      : "ยกเลิกการเชื่อมต่อไม่สำเร็จ โปรดลองอีกครั้ง";
    return NextResponse.json({ error: kind, message }, { status: 400 });
  }
}
