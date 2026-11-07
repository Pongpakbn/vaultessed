"use client";

import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { BudgetProgress } from "@/components/budgets/budget-progress";
import { usePlanningSource, type PlanningSection } from "@/hooks/use-planning-source";
import { budgetsAtRisk, paymentTotal, planPayments, type PlannedPayment } from "@/lib/planning";
import { getBudgetStatus } from "@/lib/finance-calc";

const money = (value: number) => new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
const date = (iso: string) => new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(new Date(`${iso}T00:00:00+07:00`));

export function PlanningState({ section, children }: { section: PlanningSection<unknown>; children?: React.ReactNode }) {
  if (section.status === "loading") return <p role="status" className="py-6 text-sm text-muted-foreground">กำลังโหลดข้อมูล…</p>;
  if (section.status === "error") return <div role="alert" className="space-y-3 py-4"><p className="text-sm">โหลดข้อมูลส่วนนี้ไม่สำเร็จ ยังสรุปยอดไม่ได้</p><Button variant="outline" onClick={section.retry}>ลองโหลดใหม่</Button></div>;
  return children;
}

function Panel({ title, description, href, action, children }: { title: string; description: string; href: string; action: string; children: React.ReactNode }) {
  return <section className="rounded-xl border bg-card p-5"><div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-h5">{title}</h2><p className="mt-1 text-xs text-muted-foreground">{description}</p></div><Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>{action}<ArrowRight aria-hidden="true" /></Link></div>{children}</section>;
}

function PaymentRows({ rows, today, href, empty }: { rows: PlannedPayment[]; today: string; href: string; empty: string }) {
  if (!rows.length) return <p className="py-5 text-sm text-muted-foreground">{empty}</p>;
  return <><ul className="divide-y">{rows.slice(0, 5).map(row => <li key={row.id} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-36 flex-1"><p className="font-medium">{row.name}</p><p className="mt-1 text-xs text-muted-foreground">ครบกำหนด {date(row.dueDate)}</p></div><StatusBadge tone={row.dueDate < today ? "danger" : row.dueDate === today ? "warning" : "neutral"}>{row.dueDate < today ? "เกินกำหนด" : row.dueDate === today ? "จ่ายวันนี้" : "ยังไม่ถึงกำหนด"}</StatusBadge><span className="min-w-24 text-right text-sm font-semibold tabular-nums">฿{money(row.amount)}</span><Link href={href} className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`จัดการ ${row.name} ครบกำหนด ${date(row.dueDate)}`}>จัดการ</Link></li>)}</ul>{rows.length > 5 && <Link href={href} className="mt-3 inline-block text-sm text-link underline">ดูทั้งหมด {rows.length} งวดที่ยังไม่จ่าย</Link>}</>;
}

export function PlansContent() {
  const source = usePlanningSource();
  const { bills, installments, budget, settings } = source;
  const plan = planPayments(bills.data ?? [], installments.data ?? { plans: [], payments: [] }, source.now);
  const paymentsReady = bills.status === "ready" && installments.status === "ready";
  const risks = budgetsAtRisk(budget.data?.summaries ?? []);
  const hasError = bills.status === "error" || installments.status === "error";
  const summary = [
    { label: "เกินกำหนด · ควรจัดการก่อน", value: paymentsReady ? `฿${money(paymentTotal(plan.overdue))}` : "—", detail: paymentsReady ? `${plan.overdue.length} งวดที่ยังไม่บันทึกจ่าย` : hasError ? "โหลดไม่ครบ ยังสรุปไม่ได้" : "กำลังโหลดบิลและงวดผ่อน", danger: paymentsReady && plan.overdue.length > 0 },
    { label: "ต้องจ่ายภายใน 14 วันข้างหน้า", value: paymentsReady ? `฿${money(paymentTotal(plan.soon))}` : "—", detail: `รวมวันนี้ ถึง ${date(plan.through)} · ไม่รวมยอดเกินกำหนด`, danger: false },
    { label: "งบใกล้หมดหรือเกินวงเงิน", value: budget.status === "ready" ? `${risks.length} หมวด` : "—", detail: budget.status === "error" ? "โหลดไม่สำเร็จ ยังสรุปไม่ได้" : budget.status === "loading" ? "กำลังโหลดงบเดือนนี้" : !budget.data?.budgets.length ? "ยังไม่ได้ตั้งงบสำหรับเดือนนี้" : "ตั้งแต่ 80% ของวงเงินเดือนนี้", danger: risks.some(row => row.percentageUsed > 100) },
  ];
  return <div className="mx-auto max-w-6xl space-y-5">
    <PageHeader title="แผนการเงิน" description={`เช็กสิ่งที่ต้องจ่าย แล้ววางแผนเงินที่เหลือ · ${date(plan.today)}`} action={<Button variant="outline" onClick={source.refresh}><RefreshCw aria-hidden="true" />อัปเดตข้อมูล</Button>} />
    {source.demo && <p className="rounded-lg border border-info/30 bg-info-soft px-4 py-3 text-sm text-info-strong">ตัวอย่างข้อมูล · ยังไม่ได้เชื่อมต่อข้อมูลจริง บางส่วนยังไม่มีรายการตัวอย่างสำหรับเดือนนี้</p>}
    <div className="grid gap-3 md:grid-cols-3">{summary.map(item => <div key={item.label} className={`rounded-xl border bg-card p-5 ${item.danger ? "border-danger/40" : ""}`}><p className="text-sm text-muted-foreground">{item.label}</p><p className={`my-2 text-h4 font-semibold tabular-nums ${item.danger ? "text-danger-strong" : ""}`}>{item.value}</p><p className="text-xs text-muted-foreground">{item.detail}</p></div>)}</div>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"><div className="space-y-5">
      <Panel title="บิลที่ยังต้องจ่าย" description="เรียงจากเก่าสุด · รวมรอบที่ค้างและบิลถัดไป" href="/bills" action="จัดการบิล"><PlanningState section={bills}><PaymentRows rows={plan.bills} today={plan.today} href="/bills" empty={!bills.data?.length ? "ยังไม่มีบิล เริ่มเพิ่มค่าใช้จ่ายประจำได้ที่จัดการบิล" : "บิลทั้งหมดพักใช้งานอยู่ เปิดใช้งานได้ที่จัดการบิล"} /></PlanningState></Panel>
      <Panel title="งวดผ่อนที่ยังไม่จ่าย" description="รวมงวดค้าง · เรียงตามวันครบกำหนด" href="/bills#installments" action="จัดการงวดผ่อน"><PlanningState section={installments}><PaymentRows rows={plan.installments} today={plan.today} href="/bills#installments" empty={!installments.data?.plans.length ? "ยังไม่มีแผนผ่อนชำระ" : !installments.data.plans.some(row => row.isActive) ? "แผนผ่อนทั้งหมดพักใช้งานอยู่" : "แผนที่เปิดใช้งานบันทึกจ่ายครบทุกงวดแล้ว"} /></PlanningState></Panel>
    </div><div className="space-y-5">
      <Panel title="งบที่ควรดูแล" description="เดือนนี้ · แสดงหมวดที่ใช้วงเงินตั้งแต่ 80%" href="/budgets" action="จัดการงบ"><PlanningState section={budget}>{!budget.data?.budgets.length ? <p className="py-5 text-sm text-muted-foreground">ยังไม่ได้ตั้งงบเดือนนี้ กำหนดวงเงินเพื่อเริ่มติดตามการใช้จ่าย</p> : !risks.length ? <p className="py-5 text-sm text-muted-foreground">ทุกหมวดใช้งบต่ำกว่า 80% ยังมีวงเงินเหลือ</p> : <ul className="divide-y">{risks.map(row => <li key={row.category} className="space-y-3 py-4"><div className="flex items-center justify-between gap-2"><span className="font-medium">{row.category}</span><StatusBadge tone={row.percentageUsed > 100 ? "danger" : "warning"}>{row.percentageUsed > 100 ? "เกินงบ" : "ใกล้หมด"}</StatusBadge></div><BudgetProgress percent={row.percentageUsed} status={getBudgetStatus(row.percentageUsed)} /><p className="text-sm tabular-nums">{row.remainingAmount < 0 ? "เกินวงเงิน" : "เหลือ"} ฿{money(Math.abs(row.remainingAmount))}<span className="text-xs text-muted-foreground"> / งบ ฿{money(row.budgetAmount)}</span></p></li>)}</ul>}</PlanningState></Panel>
      <Panel title="เงินสำรองและเงินออม" description="กำหนดเงินที่ต้องกันไว้ก่อนใช้จ่าย" href="/settings/finance" action={settings.data ? "ปรับแผน" : "ตั้งค่าแผน"}><PlanningState section={settings}>{settings.data ? <dl className="space-y-3 text-sm"><div className="flex justify-between"><dt>เงินสำรอง</dt><dd className="tabular-nums">฿{money(settings.data.safetyBuffer)}</dd></div><div className="flex justify-between"><dt>เงินออมที่วางแผนไว้</dt><dd className="tabular-nums">฿{money(settings.data.plannedSavings)}</dd></div></dl> : <p className="py-3 text-sm text-muted-foreground">ยังไม่ได้ตั้งแผนเงินสำรองและเงินออม เริ่มจากกำหนดยอดเงินจริงและเงินที่ต้องกันไว้</p>}</PlanningState></Panel>
    </div></div><p className="text-xs text-muted-foreground">คำนวณจากข้อมูลที่บันทึก · บิลและงวดผ่อนที่ยังไม่บันทึกจ่ายจะยังนับเป็นภาระ · ไม่มีการเชื่อมต่อยอดธนาคารอัตโนมัติ</p>
  </div>;
}
