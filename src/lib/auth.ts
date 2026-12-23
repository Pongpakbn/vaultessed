/** Deleting an account needs the user to type their own email. */
export function deleteConfirmationMatches(
  typed: string,
  accountEmail: string | undefined
): boolean {
  if (!accountEmail) return false;
  return typed.trim().toLowerCase() === accountEmail.trim().toLowerCase();
}
