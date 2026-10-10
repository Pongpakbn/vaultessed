"use server";

// Username login, registration, and password change. Supabase Auth signs
// in by email, so the server maps username -> email with the service role
// (or reads it from the session) and signs in through the cookie-bound
// client; the email never reaches the browser.

import { randomUUID } from "node:crypto";

import {
  authErrorMessage,
  INVALID_LOGIN_MESSAGE,
  parseUsername,
  sanitizeNextPath,
  USERNAME_TAKEN_MESSAGE,
  validatePasswordChange,
  validateRegistration,
  WRONG_CURRENT_PASSWORD_MESSAGE,
  type PasswordChangeErrors,
  type PasswordChangeInput,
  type RegistrationErrors,
  type RegistrationInput,
} from "@/lib/auth";
import { captureException } from "@/lib/monitoring";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";

export type LoginInput = {
  username: string;
  password: string;
  next: string | null;
};

export type LoginResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

export type RegisterResult =
  | { status: "signed_in" }
  | { status: "confirm_email" }
  | { status: "invalid"; fieldErrors: RegistrationErrors }
  | { status: "error"; message: string };

export type PasswordChangeResult =
  | { status: "changed" }
  | { status: "invalid"; fieldErrors: PasswordChangeErrors }
  | { status: "error"; message: string };

const SERVICE_UNAVAILABLE = "ระบบสมาชิกขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function emailForUsername(username: string): Promise<string | null> {
  const { data, error } = await getSupabaseServiceRoleClient().rpc(
    "login_email_for_username",
    { p_username: username }
  );
  if (error) throw new Error(`login_email_for_username: ${error.code} ${error.message}`);
  return typeof data === "string" ? data : null;
}

export async function signInWithUsername(input: LoginInput): Promise<LoginResult> {
  const username = text(input?.username).trim().toLowerCase();
  const password = text(input?.password);
  if (!username || !password) {
    return { ok: false, error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" };
  }

  let email: string | null;
  try {
    email = await emailForUsername(username);
  } catch (error) {
    await captureException(error, { path: "login_username_lookup" });
    return { ok: false, error: SERVICE_UNAVAILABLE };
  }

  // An unknown username still makes the sign-in call (with an address
  // no account can have) so it costs the same round trip and comes
  // back with the same error as a wrong password.
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: email ?? `${randomUUID()}@unknown-username.invalid`,
    password,
  });
  if (error) return { ok: false, error: authErrorMessage(error) };
  if (!email) return { ok: false, error: INVALID_LOGIN_MESSAGE };

  return { ok: true, redirectTo: sanitizeNextPath(text(input?.next) || null) ?? "/" };
}

export async function registerAccount(input: RegistrationInput): Promise<RegisterResult> {
  const form: RegistrationInput = {
    username: text(input?.username),
    displayName: text(input?.displayName),
    email: text(input?.email),
    password: text(input?.password),
    confirmPassword: text(input?.confirmPassword),
  };
  const fieldErrors = validateRegistration(form);
  const parsed = parseUsername(form.username);
  if (!parsed.ok || Object.keys(fieldErrors).length > 0) {
    return { status: "invalid", fieldErrors };
  }
  const { username } = parsed;
  const taken = { status: "invalid", fieldErrors: { username: USERNAME_TAKEN_MESSAGE } } as const;

  try {
    if ((await emailForUsername(username)) !== null) return taken;
  } catch (error) {
    await captureException(error, { path: "register_username_check" });
    return { status: "error", message: SERVICE_UNAVAILABLE };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: form.email.trim(),
    password: form.password,
    options: {
      // Read by the on_auth_user_created trigger (030_profile_username.sql).
      data: { display_name: form.displayName.trim(), username },
    },
  });

  if (error) {
    // Someone took the name between the check and the insert: the
    // profiles unique index fails the trigger, and Auth reports only
    // a generic database error.
    if (/database error saving new user/i.test(error.message)) {
      const nowTaken = await emailForUsername(username).then(
        (email) => email !== null,
        () => false
      );
      if (nowTaken) return taken;
    }
    return { status: "error", message: authErrorMessage(error) };
  }

  return data.session ? { status: "signed_in" } : { status: "confirm_email" };
}

export async function changePassword(input: PasswordChangeInput): Promise<PasswordChangeResult> {
  const form: PasswordChangeInput = {
    currentPassword: text(input?.currentPassword),
    newPassword: text(input?.newPassword),
    confirmPassword: text(input?.confirmPassword),
  };
  const fieldErrors = validatePasswordChange(form);
  if (Object.keys(fieldErrors).length > 0) return { status: "invalid", fieldErrors };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) return { status: "error", message: "กรุณาเข้าสู่ระบบก่อนเปลี่ยนรหัสผ่าน" };

  const verified = await supabase.auth.signInWithPassword({
    email,
    password: form.currentPassword,
  });
  if (verified.error) {
    const message = authErrorMessage(verified.error);
    return message === INVALID_LOGIN_MESSAGE
      ? { status: "invalid", fieldErrors: { currentPassword: WRONG_CURRENT_PASSWORD_MESSAGE } }
      : { status: "error", message };
  }

  const { error } = await supabase.auth.updateUser({ password: form.newPassword });
  if (!error) return { status: "changed" };
  return error.code === "same_password" || error.code === "weak_password"
    ? { status: "invalid", fieldErrors: { newPassword: authErrorMessage(error) } }
    : { status: "error", message: authErrorMessage(error) };
}
