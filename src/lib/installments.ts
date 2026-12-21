export type InstallmentTerm = { dueDate: string; amount: number };
export type InstallmentPlan = { id: string; name: string; isActive: boolean; terms: InstallmentTerm[]; /** Account or card the plan is paid with (migration 047). */ accountId?: string | null };
export type InstallmentPayment = { id: string; planId: string; dueDate: string; expenseId: string };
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
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000 || Math.round(amount * 100) / 100 !== amount) throw new Error("กรอกยอดเต็มมากกว่า 0 ไม่เกิน 10,000,000 บาท และทศนิยมไม่เกิน 2 ตำแหน่ง");
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new Error("กรอกจำนวนงวด 1–120 งวด");
  const cents = Math.round(amount * 100);
  if (cents < count) throw new Error("ยอดน้อยเกินไปสำหรับจำนวนงวดนี้ แต่ละงวดต้องอย่างน้อย 0.01 บาท");
  if (mode !== "principal" && mode !== "repaymentTotal") throw new Error("เลือกรูปแบบยอดเต็มก่อนคำนวณ");
  if (mode === "principal" && (annualRate === undefined || !Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100)) throw new Error("กรอกอัตราดอกเบี้ยต่อปีจาก Shopee หากเป็นโปร 0% ให้กรอก 0");
  if (regularPayment !== undefined && (mode !== "repaymentTotal" || !Number.isFinite(regularPayment) || regularPayment <= 0 || regularPayment > 10_000_000 || Math.round(regularPayment * 100) / 100 !== regularPayment)) throw new Error("ยอดงวดปกติต้องมากกว่า 0 ทศนิยมไม่เกิน 2 ตำแหน่ง และใช้กับยอดรวมชำระเท่านั้น");

  const rate = mode === "principal" ? annualRate! / 1200 : 0;
  let amounts: number[];
  if (rate === 0) {
    const base = regularPayment === undefined ? Math.floor(cents / count) : Math.round(regularPayment * 100);
    if (cents - base * (count - 1) <= 0) throw new Error("ยอดงวดปกติรวมกันถึงหรือเกินยอดเต็มแล้ว กรุณาตรวจยอดและจำนวนงวด ต้องเหลือยอดสำหรับงวดสุดท้าย");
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
  if (amounts.some(value => value > 10_000_000)) throw new Error("ยอดต่องวดเกิน 10,000,000 บาท กรุณาตรวจยอดและจำนวนงวด");
  const totalCents = amounts.reduce((sum, value) => sum + Math.round(value * 100), 0);
  return { amounts, total: totalCents / 100, interest: mode === "principal" ? (totalCents - cents) / 100 : null };
}

/** Preserve the selected billing day, clamped separately in each calendar month. */
export function installmentDates(firstDueDate: string, count: number): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate) || !Number.isInteger(count) || count < 1 || count > 120) throw new Error("กรุณาระบุวันครบกำหนดและจำนวนงวด 1–120 งวด");
  const parsed = new Date(`${firstDueDate}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== firstDueDate) throw new Error("วันที่งวดแรกไม่ถูกต้อง");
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
  if (terms.some((term, index) => term.dueDate !== dates[index] || !Number.isFinite(term.amount) || term.amount <= 0 || term.amount > 10_000_000 || Math.round(term.amount * 100) / 100 !== term.amount)) throw new Error("กรุณาตรวจวันครบกำหนดและยอดแต่ละงวด ต้องมากกว่า 0 และทศนิยมไม่เกิน 2 ตำแหน่ง");
}

export function unpaidInstallments(state: InstallmentState): UnpaidInstallment[] {
  const paid = new Set(state.payments.map(payment => `${payment.planId}:${payment.dueDate}`));
  return state.plans.filter(plan => plan.isActive).flatMap(plan => plan.terms
    .filter(term => !paid.has(`${plan.id}:${term.dueDate}`))
    .map(term => ({ ...term, planId: plan.id, name: plan.name, accountId: plan.accountId ?? null })))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name, "th"));
}
