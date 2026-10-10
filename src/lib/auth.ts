// Shared helpers for the auth screens: readable Thai error messages
// and a safe post-login redirect path. Never fake a session — when
// Supabase is not configured the UI says so instead.

/** Same text for an unknown username and a wrong password. */
export const INVALID_LOGIN_MESSAGE = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";

export const USERNAME_TAKEN_MESSAGE = "ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น";

export const WRONG_CURRENT_PASSWORD_MESSAGE = "รหัสผ่านปัจจุบันไม่ถูกต้อง";

export const SAME_PASSWORD_MESSAGE = "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม";

export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_TOO_SHORT_MESSAGE = `รหัสผ่านต้องมีความยาวอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`;

export const PASSWORD_MISMATCH_MESSAGE = "รหัสผ่านทั้งสองช่องไม่ตรงกัน";

/** Must stay identical to the CHECK in 030_profile_username.sql. */
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,20}$/;

export type UsernameParse =
  | { ok: true; username: string }
  | { ok: false; message: string };

/** Usernames are stored lowercase; input is trimmed and lowercased first. */
export function parseUsername(raw: string): UsernameParse {
  const username = raw.trim().toLowerCase();
  if (!username) return { ok: false, message: "กรุณากรอกชื่อผู้ใช้" };
  if (username.length < 3 || username.length > 20) {
    return { ok: false, message: "ชื่อผู้ใช้ต้องยาว 3–20 ตัวอักษร" };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return {
      ok: false,
      message: "ชื่อผู้ใช้ใช้ได้เฉพาะ a–z ตัวเลข ขีดล่าง (_) และจุด (.)",
    };
  }
  return { ok: true, username };
}

export type RegistrationInput = {
  username: string;
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

export type RegistrationErrors = Partial<Record<keyof RegistrationInput, string>>;

/** Field errors for the registration form; empty when it can be submitted. */
export function validateRegistration(input: RegistrationInput): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const username = parseUsername(input.username);
  if (!username.ok) errors.username = username.message;
  if (!input.displayName.trim()) {
    errors.displayName = "กรุณาระบุชื่อที่ต้องการแสดง";
  } else if (input.displayName.trim().length > 100) {
    errors.displayName = "ชื่อที่แสดงยาวได้ไม่เกิน 100 ตัวอักษร";
  }
  if (!input.email.trim() || !input.email.includes("@")) {
    errors.email = "กรุณากรอกอีเมลที่ถูกต้อง";
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = PASSWORD_TOO_SHORT_MESSAGE;
  }
  if (input.confirmPassword !== input.password || !input.confirmPassword) {
    errors.confirmPassword = PASSWORD_MISMATCH_MESSAGE;
  }
  return errors;
}

export type PasswordChangeInput = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export type PasswordChangeErrors = Partial<Record<keyof PasswordChangeInput, string>>;

/** Field errors for the change-password form; empty when it can be submitted. */
export function validatePasswordChange(input: PasswordChangeInput): PasswordChangeErrors {
  const errors: PasswordChangeErrors = {};
  if (!input.currentPassword) {
    errors.currentPassword = "กรุณากรอกรหัสผ่านปัจจุบัน";
  }
  if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    errors.newPassword = PASSWORD_TOO_SHORT_MESSAGE;
  } else if (input.newPassword === input.currentPassword) {
    errors.newPassword = SAME_PASSWORD_MESSAGE;
  }
  if (input.confirmPassword !== input.newPassword || !input.confirmPassword) {
    errors.confirmPassword = PASSWORD_MISMATCH_MESSAGE;
  }
  return errors;
}

/** Maps common Supabase Auth errors to readable Thai messages. */
export function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  if (/invalid login credentials/i.test(message)) {
    return INVALID_LOGIN_MESSAGE;
  }
  if (/email not confirmed/i.test(message)) {
    return "กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ (ตรวจสอบกล่องจดหมายของคุณ)";
  }
  if (/already (registered|been registered)/i.test(message)) {
    return "อีเมลนี้ถูกใช้สมัครสมาชิกแล้ว ลองเข้าสู่ระบบแทน";
  }
  if (/should be different from the old password/i.test(message)) {
    return SAME_PASSWORD_MESSAGE;
  }
  if (/password should be at least/i.test(message)) {
    return `รหัสผ่านสั้นเกินไป (ต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร)`;
  }
  if (/known to be weak|easy to guess|password should contain/i.test(message)) {
    return "รหัสผ่านนี้คาดเดาง่ายเกินไป กรุณาใช้รหัสผ่านที่ยาวขึ้นหรือผสมตัวอักษร ตัวเลข และสัญลักษณ์";
  }
  if (/reauthenticat/i.test(message)) {
    return "เพื่อความปลอดภัย กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่ก่อนเปลี่ยนรหัสผ่าน";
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
