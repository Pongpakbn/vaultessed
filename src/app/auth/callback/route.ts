// Auth callback: Supabase sends users here with a `code` after they
// click the confirmation link in their email (and after OAuth flows
// once configured). We exchange the code for a session cookie, then
// continue to the page they came for.

import { NextResponse } from "next/server";

import { sanitizeNextPath } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = sanitizeNextPath(searchParams.get("next")) ?? "/";

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${nextPath}`);
    }
  }

  // Missing/expired code — back to login with a visible flag.
  return NextResponse.redirect(`${origin}/login?error=callback`);
}
