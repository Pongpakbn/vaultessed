export function installmentError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? "");
  const code = String((error as { code?: string })?.code ?? "");
  if (/PGRST202|42883/.test(code) || /Could not find.*reconcile_installment_payment/.test(message)) return new Error("A payment that differs from the plan cannot be linked yet. Install migration 036 and try again");
  if (/installment_changed/.test(message)) return new Error("The planned amount or the payment has changed. Close this window and reload the page before confirming again");
  if (/42P01|PGRST205/.test(code) || /does not exist|Could not find.*installment_(plans|payments)/.test(message)) return new Error("Installments cannot be loaded yet. Check your connection and install migration 035 before using this version");
  if (/paid_term_locked/.test(message)) return new Error("The amount or date of a linked installment cannot be changed. Unlink the payment first");
  if (/installment_plans_name_idx/.test(message)) return new Error("A plan with this name already exists. Edit the monthly amounts in that plan");
  if (/amount_mismatch/.test(message)) return new Error("The statement amount does not match the installment. Change the installment to match your Shopee bill before linking");
  if (code === "23505" || /expense_not_available|already_linked/.test(message)) return new Error("This entry or installment is already used, is a transfer, or is not one of your confirmed expenses");
  if (/account_not_found/.test(message)) return new Error("This account was not found. Please choose another account");
  if (/installment_not_found/.test(message)) return new Error("No tracked installment was found. Reload the plan before linking a payment");
  if (/invalid_installment/.test(message)) return new Error("The plan details are not valid. Check the name, due dates and each amount");
  return new Error(message || "Could not save the installments. Please try again");
}
