/** The address to show a person, or null for none. Accounts made without a real email carry a placeholder ending in ".invalid". */
export function displayEmail(email: string | null | undefined): string | null {
  return email && !email.endsWith(".invalid") ? email : null;
}
