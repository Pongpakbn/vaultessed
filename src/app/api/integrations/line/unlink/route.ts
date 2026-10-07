// POST /api/integrations/line/unlink
//
// Removes the LINE link from the signed-in user's own profile. Like the
// Discord unlink, the write runs on the service-role client (identity
// columns are server-managed, 012) and the id comes from the server
// session, never the request.

import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import { isLineLinkError, unlinkLineAccount } from "@/lib/data/line-link";
import { captureException } from "@/lib/monitoring";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  let user = null;
  let service: SupabaseClient;
  try {
    const supabase = await createSupabaseServerClient();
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

  try {
    const status = await unlinkLineAccount(service, user.id);
    return NextResponse.json({ ok: true, status });
  } catch (error) {
    await captureException(error, { path: "line_unlink" });
    const kind = isLineLinkError(error) ? error.kind : "database";
    return NextResponse.json(
      { error: kind, message: "ยกเลิกการเชื่อมต่อ LINE ไม่สำเร็จ โปรดลองอีกครั้ง" },
      { status: 400 }
    );
  }
}
