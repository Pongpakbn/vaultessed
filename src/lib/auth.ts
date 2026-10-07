// Shared helpers for the auth screens: readable Thai error messages
// and a safe post-login redirect path. Never fake a session — when
// Supabase is not configured the UI says so instead.

/** Maps common Supabase Auth errors to readable Thai messages. */
export function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  if (/invalid login credentials/i.test(message)) {
    return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
  }
  if (/email not confirmed/i.test(message)) {
    return "กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ (ตรวจสอบกล่องจดหมายของคุณ)";
  }
  if (/already (registered|been registered)/i.test(message)) {
    return "อีเมลนี้ถูกใช้สมัครสมาชิกแล้ว ลองเข้าสู่ระบบแทน";
  }
  if (/should be different from the old password/i.test(message)) {
    return "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม";
  }
  if (/password should be at least/i.test(message)) {
    return "รหัสผ่านสั้นเกินไป (ต้องมีอย่างน้อย 8 ตัวอักษร)";
  }
  if (/unable to validate email/i.test(message)) {
    return "รูปแบบอีเมลไม่ถูกต้อง";
  }
  if (/rate limit|too many/i.test(message)) {
    return "พยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองอีกครั้ง";
  }
  if (/failed to fetch|networkerror|fetch failed/i.test(message)) {
    return "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่";
  }
  return `เกิดข้อผิดพลาด: ${message}`;
}

/** Deleting an account needs the user to type their own email. */
export function deleteConfirmationMatches(
  typed: string,
  accountEmail: string | undefined
): boolean {
  if (!accountEmail) return false;
  return typed.trim().toLowerCase() === accountEmail.trim().toLowerCase();
}

/**
 * Keeps only same-site app paths ("/expenses" ok, "//evil.com" and
 * "https://…" rejected). Browsers read a backslash as "/" and drop tabs
 * and newlines, so those would let "/\evil.com" leave the site too.
 */
export function sanitizeNextPath(value: string | null): string | null {
  if (!value || !value.startsWith("/")) return null;
  if (/[\\\x00-\x1f\x7f]/.test(value)) return null;
  if (/^\/(\/|%5c)/i.test(value)) return null;
  return value;
}
