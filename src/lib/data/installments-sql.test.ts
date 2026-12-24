import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const owner="11111111-1111-4111-8111-111111111111", other="22222222-2222-4222-8222-222222222222";
let db:PGlite;
const migration=(file:string)=>readFileSync(new URL(`../../../supabase/migrations/${file}`,import.meta.url),"utf8");
beforeAll(async()=>{
  db=new PGlite();
  await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
    create table auth.users(id uuid primary key);insert into auth.users values('${owner}'),('${other}');
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table recurring_bills(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,name text,amount numeric,category text,is_active boolean default true,last_paid_due_date date,created_at timestamptz default now());
    create table expenses(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,merchant_name text,expense_date date,category text default 'อื่น ๆ',source text default 'web',status text default 'confirmed',note text,recurring_bill_id uuid references recurring_bills(id) on delete set null,created_at timestamptz default now(),updated_at timestamptz default now());
    create table incomes(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,income_date date,income_type text default 'อื่น ๆ',source text default 'web',note text,created_at timestamptz default now(),updated_at timestamptz default now());
    create table budgets(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,category text,month_start date,amount numeric,unique(user_id,category,month_start));
    create table financial_settings(user_id uuid primary key references auth.users(id) on delete cascade,balance_as_of timestamptz,current_balance numeric);
    alter table expenses enable row level security;alter table incomes enable row level security;alter table recurring_bills enable row level security;alter table budgets enable row level security;alter table financial_settings enable row level security;
    create policy own on expenses to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on incomes to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on recurring_bills to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on budgets to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own on financial_settings to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
    grant select,insert,update,delete on expenses,incomes,recurring_bills,budgets,financial_settings to authenticated;`);
  await db.exec(migration("031_statement_provenance.sql"));
  await db.exec(migration("032_finance_workflows.sql"));
  await db.exec(migration("033_transaction_analysis.sql"));
  await db.exec(migration("034_bulk_categories.sql"));
  await db.exec(migration("035_installment_plans.sql"));
  await db.exec(migration("036_installment_statement_reconciliation.sql"));
  // 038 adds this wrapper; 054 needs it.
  await db.exec("create function public.current_user_id() returns uuid language sql stable as $$ select auth.uid() $$");
  // Twice: it must be safe to re-run.
  for (let run=0;run<2;run++) await db.exec(migration("054_restore_planned_installment_amount.sql"));
},20000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate installment_payments,installment_plans,category_rules,transaction_annotations,account_transfers,financial_accounts,bill_payments,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);
    insert into financial_settings values('${owner}','2026-10-01T12:00:00+07:00',1000);`);
});
afterAll(async()=>{await db?.close();});
const id = async (text: string, args: unknown[] = []) => (await db.query<{ id: string }>(text, args)).rows[0].id;
const terms = [{ dueDate: "2026-10-05", amount: 800 }, { dueDate: "2026-11-05", amount: 800 }, { dueDate: "2026-12-05", amount: 500 }, { dueDate: "2027-01-05", amount: 500 }];
const plan = () => id("select save_installment_plan(null,'SPayLater',$1,true) as id", [JSON.stringify(terms)]);
const expense = (amount = 800) => id("insert into expenses(user_id,amount,expense_date) values($1,$2,'2026-10-06') returning id", [owner, amount]);

describe("finite installment SQL", () => {
  it("atomically adopts a Statement amount for only the selected term without touching expenses", async () => {
    const p=await plan();
    const origin={version:1,bank:'SCB',date:'2026-10-06',amount:466.38,direction:'expense',description:'SPayLater',raw_text:'SPayLater payment',fingerprint:'c'.repeat(64),row_key:'1:1',page:1,balance:null};
    const e=await id("insert into expenses(user_id,amount,expense_date,source,statement_origin) values($1,466.38,'2026-10-06','import_scb',$2) returning id",[owner,JSON.stringify(origin)]);
    const before=(await db.query("select * from expenses")).rows;
    const payment=await id("select reconcile_installment_payment($1,'2026-10-05',$2,800,466.38) as id",[p,e]);
    expect((await db.query<{terms:unknown}>("select terms from installment_plans where id=$1",[p])).rows[0].terms).toEqual(terms.map((term,i)=>i===0?{...term,amount:466.38}:term));
    expect((await db.query("select * from expenses")).rows).toEqual(before);
    expect((await db.query("select * from installment_payments")).rows).toHaveLength(1);
    await db.query("select unlink_installment_payment($1)",[payment]);
    expect((await db.query<{terms:{amount:number}[]}>("select terms from installment_plans where id=$1",[p])).rows[0].terms[0].amount).toBe(800);
    expect((await db.query("select * from expenses")).rows).toEqual(before);
  });
  it("rejects stale consent, foreign ownership and reused expenses without altering any term", async () => {
    const p=await plan(),e=await expense(466.38);
    for (const [expected,actual] of [[799,466.38],[800,466.39]]) await expect(db.query("select reconcile_installment_payment($1,'2026-10-05',$2,$3,$4)",[p,e,expected,actual])).rejects.toThrow('installment_changed');
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    await expect(db.query("select reconcile_installment_payment($1,'2026-10-05',$2,800,466.38)",[p,e])).rejects.toThrow('installment_not_found');
    await db.exec(`select set_config('request.jwt.claim.sub','${owner}',false)`);
    await db.query("update expenses set status='cancelled' where id=$1",[e]);
    await expect(db.query("select reconcile_installment_payment($1,'2026-10-05',$2,800,466.38)",[p,e])).rejects.toThrow('expense_not_available');
    expect((await db.query<{terms:unknown}>("select terms from installment_plans where id=$1",[p])).rows[0].terms).toEqual(terms);
    await db.query("update expenses set status='confirmed' where id=$1",[e]);
    await db.query("select reconcile_installment_payment($1,'2026-10-05',$2,800,466.38)",[p,e]);
    await expect(db.query("select reconcile_installment_payment($1,'2026-11-05',$2,800,466.38)",[p,e])).rejects.toThrow('already_linked');
    expect((await db.query<{terms:{amount:number}[]}>("select terms from installment_plans where id=$1",[p])).rows[0].terms[1].amount).toBe(800);
  });
  it("links one existing Statement payment without changing or creating expenses", async () => {
    const p = await plan();
    const origin = { version: 1, bank: 'SCB', date: '2026-10-06', amount: 800, direction: 'expense', description: 'SPayLater payment', fingerprint: 'b'.repeat(64), row_key: '1:1', raw_text: 'SPayLater 800', page: 1, balance: null };
    const e = await id("insert into expenses(user_id,amount,expense_date,merchant_name,source,statement_origin) values($1,800,'2026-10-06','SPayLater','import_scb',$2) returning id", [owner, JSON.stringify(origin)]);
    const before = (await db.query("select * from expenses")).rows;
    const payment = await id("select link_installment_payment($1,'2026-10-05',$2) as id", [p, e]);
    expect((await db.query("select * from expenses")).rows).toEqual(before);
    await expect(db.query("select link_installment_payment($1,'2026-11-05',$2)", [p, e])).rejects.toThrow('already_linked');
    await db.query("select unlink_installment_payment($1)", [payment]);
    expect((await db.query("select * from installment_payments")).rows).toHaveLength(0);
    expect((await db.query("select * from expenses")).rows).toEqual(before);
  });
  it("rejects wrong amounts, invented dates, foreign ownership, cancelled and transferred expenses", async () => {
    const p = await plan(), e = await expense(700);
    await expect(db.query("select link_installment_payment($1,'2026-10-05',$2)", [p, e])).rejects.toThrow('amount_mismatch');
    await expect(db.query("select link_installment_payment($1,'2026-10-06',$2)", [p, e])).rejects.toThrow('invalid_installment');
    await db.query("update expenses set amount=800,status='cancelled' where id=$1", [e]);
    await expect(db.query("select link_installment_payment($1,'2026-10-05',$2)", [p, e])).rejects.toThrow('expense_not_available');
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    expect((await db.query("select * from installment_plans")).rows).toHaveLength(0);
    await expect(db.query("select link_installment_payment($1,'2026-10-05',$2)", [p, e])).rejects.toThrow('installment_not_found');
    await expect(db.query("select save_installment_plan($1,'Other',$2,true)", [p, JSON.stringify(terms)])).rejects.toThrow('installment_not_found');
  });
  it("locks paid amounts/dates while allowing future terms to change", async () => {
    const p = await plan(), e = await expense();
    await db.query("select link_installment_payment($1,'2026-10-05',$2)", [p, e]);
    await expect(db.query("select save_installment_plan($1,'SPayLater',$2,true)", [p, JSON.stringify(terms.map((term, i) => i === 0 ? { ...term, amount: 900 } : term))])).rejects.toThrow('paid_term_locked');
    const next = terms.map((term, i) => i === 3 ? { ...term, amount: 400 } : term);
    await db.query("select save_installment_plan($1,'SPayLater',$2,true)", [p, JSON.stringify(next)]);
    expect((await db.query<{ terms: unknown }>("select terms from installment_plans where id=$1", [p])).rows[0].terms).toEqual(next);
    await expect(db.query("update expenses set amount=900 where id=$1", [e])).rejects.toThrow('paid_term_locked');
  });
  it("prevents cross-linking a payment as a transfer in either order", async () => {
    const p = await plan(), e = await expense();
    const a = await id("insert into financial_accounts(user_id,name) values($1,'A') returning id", [owner]);
    const b = await id("insert into financial_accounts(user_id,name) values($1,'B') returning id", [owner]);
    await db.query("select link_installment_payment($1,'2026-10-05',$2)", [p, e]);
    await expect(db.query("select record_account_transfer($1,$2,800,'2026-10-06',$3,null)", [a, b, e])).rejects.toThrow('expense_already_linked');
    const e2 = await expense();
    await db.query("select record_account_transfer($1,$2,800,'2026-10-06',$3,null)", [a, b, e2]);
    await expect(db.query("select link_installment_payment($1,'2026-11-05',$2)", [p, e2])).rejects.toThrow('expense_not_available');
    expect((await db.query("select * from installment_payments")).rows).toHaveLength(1);
  });
  it("reopens a term on unconfirm or deletion and prevents reuse as an ordinary bill", async () => {
    const p = await plan(), e = await expense();
    await db.query("select link_installment_payment($1,'2026-10-05',$2)", [p, e]);
    const b = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await db.query("insert into recurring_bills(id,user_id,name,amount,category) values($1,$2,'Other',800,'บิล')", [b, owner]);
    await expect(db.query("select record_bill_payment($1,'2026-10-05',null,null,$2)", [b, e])).rejects.toThrow('expense_already_linked');
    await db.query("update expenses set status='pending' where id=$1", [e]);
    expect((await db.query("select * from installment_payments")).rows).toHaveLength(0);
    await db.query("update expenses set status='confirmed' where id=$1", [e]);
    await db.query("select link_installment_payment($1,'2026-10-05',$2)", [p, e]);
    await db.query("delete from expenses where id=$1", [e]);
    expect((await db.query("select * from installment_payments")).rows).toHaveLength(0);
  });
  it("validates the whole schedule atomically, including leap-year clamping and missing amounts", async () => {
    for (const invalid of [[], [{ dueDate: "2026-10-05" }], [{ dueDate: "2026-10-05", amount: 0 }], [terms[0], terms[0]], [{ dueDate: "2026-02-31", amount: 800 }], [{ dueDate: "2026-10-05", amount: 1.001 }]]) {
      await expect(db.query("select save_installment_plan(null,'Invalid',$1,true)", [JSON.stringify(invalid)])).rejects.toThrow('invalid_installment');
    }
    expect((await db.query("select * from installment_plans")).rows).toHaveLength(0);
    await db.query("select save_installment_plan(null,'Leap',$1,true)", [JSON.stringify([{ dueDate: '2028-01-31', amount: 100 }, { dueDate: '2028-02-29', amount: 200 }, { dueDate: '2028-03-31', amount: 100 }])]);
    await expect(db.query("insert into installment_plans(user_id,name,terms) values($1,'Direct',$2)", [owner, JSON.stringify(terms)])).rejects.toThrow('permission denied');
  });
});

describe("an adjusted installment goes back to its planned amount (054)", () => {
  const thirds = [{ dueDate: "2026-10-05", amount: 333.33 }, { dueDate: "2026-11-05", amount: 333.33 }, { dueDate: "2026-12-05", amount: 333.34 }];
  const savedTerms = async (p: string) => (await db.query<{ terms: typeof thirds }>("select terms from installment_plans where id=$1", [p])).rows[0]?.terms;
  /** A 1,000 baht plan whose first payment was really 340. */
  async function adjustedPlan() {
    const p = await id("select save_installment_plan(null,'Thirds',$1,true) as id", [JSON.stringify(thirds)]);
    const e = await expense(340);
    const payment = await id("select reconcile_installment_payment($1,'2026-10-05',$2,333.33,340) as id", [p, e]);
    expect((await savedTerms(p))[0].amount).toBe(340);
    return { p, e, payment };
  }
  it("on unlink, and again after linking a second time", async () => {
    const { p, e, payment } = await adjustedPlan();
    await db.query("select unlink_installment_payment($1)", [payment]);
    expect(await savedTerms(p)).toEqual(thirds);
    const again = await id("select reconcile_installment_payment($1,'2026-10-05',$2,333.33,340) as id", [p, e]);
    await db.query("select unlink_installment_payment($1)", [again]);
    expect(await savedTerms(p)).toEqual(thirds);
  });
  it("when the expense is deleted or no longer confirmed", async () => {
    const first = await adjustedPlan();
    await db.query("update expenses set status='pending' where id=$1", [first.e]);
    expect(await savedTerms(first.p)).toEqual(thirds);
    await db.query("update expenses set status='confirmed' where id=$1", [first.e]);
    await db.query("select reconcile_installment_payment($1,'2026-10-05',$2,333.33,340)", [first.p, first.e]);
    await db.query("delete from expenses where id=$1", [first.e]);
    expect(await savedTerms(first.p)).toEqual(thirds);
  });
  it("and keeps what was edited in the plan while the payment was linked", async () => {
    const { p, payment } = await adjustedPlan();
    const edited = [{ ...thirds[0], amount: 340 }, { ...thirds[1], amount: 300 }, thirds[2], { dueDate: "2027-01-05", amount: 50 }];
    await db.query("select save_installment_plan($1,'Renamed',$2,false)", [p, JSON.stringify(edited)]);
    await db.query("select unlink_installment_payment($1)", [payment]);
    expect(await savedTerms(p)).toEqual([thirds[0], ...edited.slice(1)]);
    expect((await db.query("select name,is_active from installment_plans where id=$1", [p])).rows).toEqual([{ name: "Renamed", is_active: false }]);
  });
  it("but keeps the current amount for a link made before 054", async () => {
    const { p, payment } = await adjustedPlan();
    await db.exec("reset role;update installment_payments set planned_amount=null;set role authenticated");
    await db.query("select unlink_installment_payment($1)", [payment]);
    expect((await savedTerms(p))[0].amount).toBe(340);
  });
  it("without getting in the way of deleting the plan or the whole user", async () => {
    const { p, e } = await adjustedPlan();
    await db.exec("reset role");
    await db.query("delete from installment_plans where id=$1", [p]);
    expect((await db.query("select * from installment_payments")).rows).toHaveLength(0);
    expect((await db.query("select * from expenses where id=$1", [e])).rows).toHaveLength(1);
    await db.exec("set role authenticated");
    await db.query("select reconcile_installment_payment(save_installment_plan(null,'Thirds',$1,true),'2026-10-05',$2,333.33,340)", [JSON.stringify(thirds), e]);
    await db.exec(`reset role;begin;delete from auth.users where id='${owner}'`);
    expect((await db.query("select id from installment_plans union all select id from installment_payments")).rows).toHaveLength(0);
    await db.exec("rollback");
  });
  it("only for the owner, and clients cannot write the planned amount", async () => {
    const { p, payment } = await adjustedPlan();
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    await expect(db.query("select unlink_installment_payment($1)", [payment])).rejects.toThrow("installment_not_found");
    await db.exec(`select set_config('request.jwt.claim.sub','${owner}',false)`);
    expect((await savedTerms(p))[0].amount).toBe(340);
    await expect(db.query("update installment_payments set planned_amount=1 where id=$1", [payment])).rejects.toThrow("permission denied");
  });
});
