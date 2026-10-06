// POST /api/integrations/line/code
//
// Issues (or replaces) the signed-in user's 6-digit LINE pairing
// code. The code is displayed on the integrations page and consumed
// by the LINE webhook when the user sends "/link <code>" — the web
// session owns issuance, the chat owns consumption.

import { NextResponse } from "next/server";

import { createLineLinkCode, isLineLinkError } from "@/lib/data/line-link";
import { captureException } from "@/lib/monitoring";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";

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
    // Migration 016 revokes line_link_codes from the authenticated role:
    // the code and its expiry are server-issued, never user-written.
    const { code, expiresAt } = await createLineLinkCode(
      getSupabaseServiceRoleClient(),
      user.id
    );
    return NextResponse.json({ ok: true, code, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    await captureException(error, { path: "line_link_code" });
    const message = isLineLinkError(error)
      ? error.message
      : "สร้างรหัสไม่สำเร็จ โปรดลองอีกครั้ง";
    return NextResponse.json({ error: "failed", message }, { status: 400 });
  }
}
