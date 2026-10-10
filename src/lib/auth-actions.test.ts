// Username login and registration with both Supabase clients mocked:
// the service-role lookup (rpc) and the cookie-bound auth client.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { captureException } from "@/lib/monitoring";
import { changePassword, registerAccount, signInWithUsername } from "./auth-actions";

const rpc = vi.fn();
const signInWithPassword = vi.fn();
const signUp = vi.fn();
const getUser = vi.fn();
const updateUser = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  getSupabaseServiceRoleClient: () => ({ rpc }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { signInWithPassword, signUp, getUser, updateUser },
  }),
}));
vi.mock("@/lib/monitoring", () => ({ captureException: vi.fn() }));

const EMAIL = "secret.mailbox@example.org";
const PASSWORD = "correct-horse";

/** Auth backend with one account: verify.bot / EMAIL / PASSWORD. */
function oneAccount() {
  rpc.mockImplementation(async (_fn: string, { p_username }: { p_username: string }) => ({
    data: p_username === "verify.bot" ? EMAIL : null,
    error: null,
  }));
  signInWithPassword.mockImplementation(
    async ({ email, password }: { email: string; password: string }) =>
      email === EMAIL && password === PASSWORD
        ? { data: { session: {} }, error: null }
        : { data: { session: null }, error: new Error("Invalid login credentials") }
  );
}

beforeEach(() => {
  rpc.mockReset();
  signInWithPassword.mockReset();
  signUp.mockReset();
  getUser.mockReset();
  updateUser.mockReset();
  vi.mocked(captureException).mockReset();
  oneAccount();
});

describe("signInWithUsername", () => {
  it("answers an unknown username exactly like a wrong password", async () => {
    const unknown = await signInWithUsername({ username: "nobody", password: PASSWORD, next: null });
    const wrong = await signInWithUsername({ username: "verify.bot", password: "nope", next: null });
    expect(unknown).toEqual({ ok: false, error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
    expect(wrong).toEqual(unknown);
  });

  it("still runs a password check for an unknown username, never against a real account", async () => {
    await signInWithUsername({ username: "nobody", password: PASSWORD, next: null });
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
    expect(signInWithPassword.mock.calls[0][0].email).not.toBe(EMAIL);
  });

  it("signs in with the looked-up email and never returns it", async () => {
    const result = await signInWithUsername({ username: " Verify.Bot ", password: PASSWORD, next: null });
    expect(rpc).toHaveBeenCalledWith("login_email_for_username", { p_username: "verify.bot" });
    expect(signInWithPassword).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(result).toEqual({ ok: true, redirectTo: "/" });
    expect(JSON.stringify(result)).not.toContain(EMAIL);
  });

  it.each([
    ["/expenses?month=2026-10", "/expenses?month=2026-10"],
    ["//evil.com", "/"],
    ["https://evil.com", "/"],
    ["/\\evil.com", "/"],
  ])("sends next=%j to %j", async (next, redirectTo) => {
    const result = await signInWithUsername({ username: "verify.bot", password: PASSWORD, next });
    expect(result).toEqual({ ok: true, redirectTo });
  });

  it("does not reveal the lookup failing, and does not attempt a sign-in", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    const result = await signInWithUsername({ username: "verify.bot", password: PASSWORD, next: null });
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("permission denied");
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it("asks for both fields before touching Supabase", async () => {
    const result = await signInWithUsername({ username: "  ", password: PASSWORD, next: null });
    expect(result).toEqual({ ok: false, error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("registerAccount", () => {
  const form = {
    username: "New.User",
    displayName: " แม็กซ์ ",
    email: " new@example.com ",
    password: "password1",
    confirmPassword: "password1",
  };

  it("rejects a taken username without signing up", async () => {
    const result = await registerAccount({ ...form, username: "Verify.Bot" });
    expect(result).toEqual({
      status: "invalid",
      fieldErrors: { username: "ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น" },
    });
    expect(signUp).not.toHaveBeenCalled();
  });

  it("signs up with the normalized username for the profile trigger", async () => {
    signUp.mockResolvedValue({ data: { session: {} }, error: null });
    const result = await registerAccount(form);
    expect(signUp).toHaveBeenCalledWith({
      email: "new@example.com",
      password: "password1",
      options: { data: { display_name: "แม็กซ์", username: "new.user" } },
    });
    expect(result).toEqual({ status: "signed_in" });
  });

  it("asks for email confirmation when Auth returns no session", async () => {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    expect(await registerAccount(form)).toEqual({ status: "confirm_email" });
  });

  it("turns a lost race for the username into the readable field error", async () => {
    signUp.mockImplementation(async () => {
      rpc.mockResolvedValue({ data: "racer@example.org", error: null });
      return { data: { session: null }, error: new Error("Database error saving new user") };
    });
    const result = await registerAccount(form);
    expect(result).toEqual({
      status: "invalid",
      fieldErrors: { username: "ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น" },
    });
    expect(JSON.stringify(result)).not.toContain("racer@example.org");
  });

  it("validates the whole form before any lookup", async () => {
    const result = await registerAccount({ ...form, username: "no spaces", confirmPassword: "x" });
    expect(result.status).toBe("invalid");
    expect(Object.keys(result.status === "invalid" ? result.fieldErrors : {}).sort()).toEqual([
      "confirmPassword",
      "username",
    ]);
    expect(rpc).not.toHaveBeenCalled();
    expect(signUp).not.toHaveBeenCalled();
  });
});

describe("changePassword", () => {
  const NEW_PASSWORD = "battery-staple";
  const form = { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, confirmPassword: NEW_PASSWORD };
  const authError = (message: string, code: string) => Object.assign(new Error(message), { code });

  beforeEach(() => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", email: EMAIL } }, error: null });
    updateUser.mockResolvedValue({ data: { user: {} }, error: null });
  });

  it("checks the current password against the session's own email, then sets the new one", async () => {
    const result = await changePassword(form);
    expect(signInWithPassword).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(updateUser).toHaveBeenCalledWith({ password: NEW_PASSWORD });
    expect(result).toEqual({ status: "changed" });
  });

  it("keeps the password unchanged when the current password is wrong", async () => {
    const result = await changePassword({ ...form, currentPassword: "not-the-password" });
    expect(result).toEqual({
      status: "invalid",
      fieldErrors: { currentPassword: "รหัสผ่านปัจจุบันไม่ถูกต้อง" },
    });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["a confirmation that does not match", { ...form, confirmPassword: `${NEW_PASSWORD}x` }, "confirmPassword", "รหัสผ่านทั้งสองช่องไม่ตรงกัน"],
    ["a new password under 8 characters", { ...form, newPassword: "short", confirmPassword: "short" }, "newPassword", "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร"],
    ["a new password equal to the current one", { ...form, newPassword: PASSWORD, confirmPassword: PASSWORD }, "newPassword", "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม"],
    ["an empty current password", { ...form, currentPassword: "" }, "currentPassword", "กรุณากรอกรหัสผ่านปัจจุบัน"],
  ])("rejects %s before touching Supabase", async (_case, input, field, message) => {
    const result = await changePassword(input);
    expect(result).toEqual({ status: "invalid", fieldErrors: { [field]: message } });
    expect(getUser).not.toHaveBeenCalled();
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["same_password", "New password should be different from the old password.", "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม"],
    ["weak_password", "Password is known to be weak and easy to guess, please choose a different one.", "รหัสผ่านนี้คาดเดาง่ายเกินไป กรุณาใช้รหัสผ่านที่ยาวขึ้นหรือผสมตัวอักษร ตัวเลข และสัญลักษณ์"],
  ])("shows Supabase's %s rejection on the new password field", async (code, message, thai) => {
    updateUser.mockResolvedValue({ data: { user: null }, error: authError(message, code) });
    expect(await changePassword(form)).toEqual({ status: "invalid", fieldErrors: { newPassword: thai } });
  });

  it("refuses without a signed-in user and never tries a sign-in", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const result = await changePassword(form);
    expect(result.status).toBe("error");
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("returns neither the email nor any password", async () => {
    const results = [
      await changePassword(form),
      await changePassword({ ...form, currentPassword: "not-the-password" }),
      await changePassword({ ...form, confirmPassword: "mismatch-123" }),
    ];
    const serialized = JSON.stringify(results);
    for (const secret of [EMAIL, PASSWORD, NEW_PASSWORD, "not-the-password", "mismatch-123"]) {
      expect(serialized).not.toContain(secret);
    }
  });
});
