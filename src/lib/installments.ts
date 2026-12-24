export type InstallmentTerm = { dueDate: string; amount: number };
export type InstallmentPlan = { id: string; name: string; isActive: boolean; terms: InstallmentTerm[]; /** Account or card the plan is paid with (migration 047). */ accountId?: string | null };
export type InstallmentPayment = { id: string; planId: string; dueDate: string; expenseId: string; /** Sample data only: the amount to put back on unlink. The database keeps its own (migration 054). */ plannedAmount?: number };
export type UnpaidInstallment = InstallmentTerm & { planId: string; name: string; accountId?: string | null };
export type InstallmentState = { plans: InstallmentPlan[]; payments: InstallmentPayment[] };

export type InstallmentCalculation = {
  amount: number;
  count: number;
  mode: "principal" | "repaymentTotal";
  annualRate?: number;
  /** Known lender payment for terms 1..n-1; the last term closes the known total. */
  regularPayment?: number;
};

/** Monthly annuity estimate, not the lender's daily-interest billing schedule. */
export function calculateInstallments(input: InstallmentCalculation): { amounts: number[]; total: number; interest: number | null } {
  const { amount, count, mode, annualRate, regularPayment } = input;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000 || Math.round(amount * 100) / 100 !== amount) throw new Error("Enter a full amount above 0, up to 10,000,000 baht, with up to 2 decimal places");
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new Error("Enter 1–120 payments");
  const cents = Math.round(amount * 100);
  if (cents < count) throw new Error("The amount is too small for this many payments. Each one must be at least 0.01 baht");
  if (mode !== "principal" && mode !== "repaymentTotal") throw new Error("Choose the kind of full amount first");
  if (mode === "principal" && (annualRate === undefined || !Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100)) throw new Error("Enter the yearly interest rate from Shopee. For a 0% offer enter 0");
  if (regularPayment !== undefined && (mode !== "repaymentTotal" || !Number.isFinite(regularPayment) || regularPayment <= 0 || regularPayment > 10_000_000 || Math.round(regularPayment * 100) / 100 !== regularPayment)) throw new Error("The regular payment must be above 0 with up to 2 decimal places, and can only be used with the total to pay");

  const rate = mode === "principal" ? annualRate! / 1200 : 0;
  let amounts: number[];
  if (rate === 0) {
    const base = regularPayment === undefined ? Math.floor(cents / count) : Math.round(regularPayment * 100);
    if (cents - base * (count - 1) <= 0) throw new Error("The regular payments already reach or exceed the full amount. Check the amount and number of payments; something must be left for the last one");
    amounts = Array.from({ length: count }, (_, index) => (index === count - 1 ? cents - base * (count - 1) : base) / 100);
  } else {
    const payment = Math.round(cents * rate / -Math.expm1(-count * Math.log1p(rate)));
    let remaining = cents;
    amounts = Array.from({ length: count }, (_, index) => {
      const interest = Math.round(remaining * rate);
      // Leave at least one satang of principal for every remaining term.
      const principal = index === count - 1 ? remaining : Math.min(remaining - (count - index - 1), Math.max(1, payment - interest));
      remaining -= principal;
      return (principal + interest) / 100;
    });
  }
  if (amounts.some(value => value > 10_000_000)) throw new Error("A payment is above 10,000,000 baht. Check the amount and number of payments");
  const totalCents = amounts.reduce((sum, value) => sum + Math.round(value * 100), 0);
  return { amounts, total: totalCents / 100, interest: mode === "principal" ? (totalCents - cents) / 100 : null };
}

/** Preserve the selected billing day, clamped separately in each calendar month. */
export function installmentDates(firstDueDate: string, count: number): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate) || !Number.isInteger(count) || count < 1 || count > 120) throw new Error("Enter a due date and 1–120 payments");
  const parsed = new Date(`${firstDueDate}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== firstDueDate) throw new Error("The first due date is not valid");
  const [year, month, day] = firstDueDate.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const start = new Date(Date.UTC(year, month - 1 + index, 1));
    const max = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    start.setUTCDate(Math.min(day, max));
    return start.toISOString().slice(0, 10);
  });
}

export function validateInstallmentTerms(terms: InstallmentTerm[]): void {
  const dates = installmentDates(terms[0]?.dueDate ?? "", terms.length);
  if (terms.some((term, index) => term.dueDate !== dates[index] || !Number.isFinite(term.amount) || term.amount <= 0 || term.amount > 10_000_000 || Math.round(term.amount * 100) / 100 !== term.amount)) throw new Error("Check the due dates and amounts. Each amount must be above 0 with up to 2 decimal places");
}

export function unpaidInstallments(state: InstallmentState): UnpaidInstallment[] {
  const paid = new Set(state.payments.map(payment => `${payment.planId}:${payment.dueDate}`));
  return state.plans.filter(plan => plan.isActive).flatMap(plan => plan.terms
    .filter(term => !paid.has(`${plan.id}:${term.dueDate}`))
    .map(term => ({ ...term, planId: plan.id, name: plan.name, accountId: plan.accountId ?? null })))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name, "th"));
}

/** Unlink for sample data. Live plans do the same in the database (migration 054). */
export function unlinkPayment(state: InstallmentState, paymentId: string): InstallmentState {
  const payment = state.payments.find(item => item.id === paymentId);
  if (!payment) return state;
  const restore = (term: InstallmentTerm) => term.dueDate === payment.dueDate ? { ...term, amount: payment.plannedAmount ?? term.amount } : term;
  return {
    plans: state.plans.map(plan => plan.id === payment.planId ? { ...plan, terms: plan.terms.map(restore) } : plan),
    payments: state.payments.filter(item => item.id !== paymentId),
  };
}
