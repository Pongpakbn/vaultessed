// Shared helpers for the auth screens: readable Thai error messages
// and a safe post-login redirect path. Never fake a session — when
// Supabase is not configured the UI says so instead.

/** Same text for an unknown username and a wrong password. */
export const INVALID_LOGIN_MESSAGE = "Wrong username or password";

export const USERNAME_TAKEN_MESSAGE = "This username is taken. Please choose another";

export const WRONG_CURRENT_PASSWORD_MESSAGE = "The current password is wrong";

export const SAME_PASSWORD_MESSAGE = "The new password must be different from the old one";

export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_TOO_SHORT_MESSAGE = `The password must be at least ${MIN_PASSWORD_LENGTH} characters`;

export const PASSWORD_MISMATCH_MESSAGE = "The two passwords do not match";

/** Must stay identical to the CHECK in 030_profile_username.sql. */
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,20}$/;

export type UsernameParse =
  | { ok: true; username: string }
  | { ok: false; message: string };

/** Usernames are stored lowercase; input is trimmed and lowercased first. */
export function parseUsername(raw: string): UsernameParse {
  const username = raw.trim().toLowerCase();
  if (!username) return { ok: false, message: "Enter a username" };
  if (username.length < 3 || username.length > 20) {
    return { ok: false, message: "The username must be 3–20 characters" };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return {
      ok: false,
      message: "The username can only use a–z, numbers, underscores (_) and periods (.)",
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
    errors.displayName = "Enter a display name";
  } else if (input.displayName.trim().length > 100) {
    errors.displayName = "The display name can be up to 100 characters";
  }
  if (!input.email.trim() || !input.email.includes("@")) {
    errors.email = "Enter a valid email";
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
    errors.currentPassword = "Enter your current password";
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
    return "Confirm your email before signing in (check your inbox)";
  }
  if (/already (registered|been registered)/i.test(message)) {
    return "This email is already registered. Try signing in instead";
  }
  if (/should be different from the old password/i.test(message)) {
    return SAME_PASSWORD_MESSAGE;
  }
  if (/password should be at least/i.test(message)) {
    return `The password is too short (at least ${MIN_PASSWORD_LENGTH} characters)`;
  }
  if (/known to be weak|easy to guess|password should contain/i.test(message)) {
    return "This password is too easy to guess. Use a longer one or mix letters, numbers and symbols";
  }
  if (/reauthenticat/i.test(message)) {
    return "For your security, sign out and sign in again before changing your password";
  }
  if (/unable to validate email/i.test(message)) {
    return "The email format is not valid";
  }
  if (/rate limit|too many/i.test(message)) {
    return "Too many sign-in attempts. Wait a moment and try again";
  }
  if (/failed to fetch|networkerror|fetch failed/i.test(message)) {
    return "Could not reach the server. Check your internet connection and try again";
  }
  return `Something went wrong: ${message}`;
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
