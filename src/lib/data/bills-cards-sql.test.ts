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
    create table recurring_bills(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,name text,amount numeric,category text,is_active boolean default true,last_paid_due_date date,created_at timestamptz default now());
    create table expenses(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,amount numeric,merchant_name text,expense_date date,category text default 'อื่น ๆ',source text default 'web',status text default 'confirmed',note text,payment_method text,recurring_bill_id uuid references recurring_bills(id) on delete set null,created_at timestamptz default now(),updated_at timestamptz default now());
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
  await db.exec("create or replace function public.current_user_id() returns uuid language sql stable as $$ select auth.uid() $$;grant execute on function public.current_user_id() to anon,authenticated;");
  await db.exec(migration("035_installment_plans.sql"));
  await db.exec(migration("041_account_details.sql"));
  await db.exec(migration("042_default_account.sql"));
  await db.exec(migration("043_create_with_account.sql"));
  await db.exec(migration("047_bills_cards_accounts.sql"));
},30000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate bill_payments,transaction_annotations,account_transfers,financial_accounts,installment_payments,installment_plans,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);
});
afterAll(async()=>{await db?.close();});

const id=async(sql:string,args:unknown[]=[])=> (await db.query<{id:string}>(sql,args)).rows[0].id;
const account=(name:string,kind="bank")=>id("insert into financial_accounts(user_id,name,kind) values($1,$2,$3) returning id",[owner,name,kind]);
const bill=(accountId:string|null,cardId:string|null=null,amount=500)=>id("insert into recurring_bills(user_id,name,amount,category,account_id,card_account_id) values($1,'ค่าน้ำ',$2,'บิล',$3,$4) returning id",[owner,amount,accountId,cardId]);
const expense=(amount:number,date="2026-10-02")=>id("insert into expenses(user_id,amount,merchant_name,expense_date) values($1,$2,'x',$3) returning id",[owner,amount,date]);
const income=(amount:number,date="2026-10-02")=>id("insert into incomes(user_id,amount,income_date) values($1,$2,$3) returning id",[owner,amount,date]);
const accountOf=async(expenseId:string)=> (await db.query<{account_id:string|null}>("select account_id from transaction_annotations where expense_id=$1",[expenseId])).rows[0]?.account_id??null;
const pay=(billId:string,args:{amount?:number|null;account?:string|null;expense?:string|null}={})=>db.query<{id:string}>("select * from public.record_bill_payment_with_account($1,'2026-10-05',$2,null,$3,$4)",[billId,args.amount??null,args.expense??null,args.account??null]);
const fails=async(p:Promise<unknown>,message:string)=>{await expect(p).rejects.toThrow(message);};

describe("047 bill accounts", () => {
  it("tags a new bill payment with the bill's account without choosing one", async () => {
    const scb=await account("SCB"), kbank=await account("KBank");
    const paid=(await pay(await bill(kbank))).rows[0].id;
    expect(await accountOf(paid)).toBe(kbank);
    expect(scb).not.toBe(kbank);
  });
  it("lets an account chosen at payment time win over the bill's", async () => {
    await account("SCB"); const kbank=await account("KBank"); const cash=await account("Cash","cash");
    expect(await accountOf((await pay(await bill(kbank),{account:cash})).rows[0].id)).toBe(cash);
  });
  it("falls back to the default account when the bill has none", async () => {
    const first=await account("SCB"); await account("KBank");
    expect(await accountOf((await pay(await bill(null))).rows[0].id)).toBe(first);
  });
  it("tags bot payments (record_bill_payment_for_user) with the bill's account", async () => {
    const scb=await account("SCB"); const b=await bill(scb);
    await db.exec("reset role");
    const paid=await id("select id from public.record_bill_payment_for_user($1,$2,'2026-10-05','discord_text')",[owner,b]);
    expect(await accountOf(paid)).toBe(scb);
  });
  it("rejects another user's account and a card that is not a credit card", async () => {
    const mine=await account("SCB");
    await db.exec("reset role");
    const theirs=await id("insert into financial_accounts(user_id,name) values($1,'Theirs') returning id",[other]);
    await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false)`);
    await fails(bill(theirs),"account_not_found");
    await fails(bill(mine,mine),"card_account_invalid");
  });
  it("keeps cycle days to credit cards and to 1-31", async () => {
    const bank=await account("SCB"); const card=await account("Card","credit_card");
    await fails(db.query("update financial_accounts set statement_day=20 where id=$1",[bank]),"financial_accounts_cycle_days_check");
    await fails(db.query("update financial_accounts set statement_day=32 where id=$1",[card]),"financial_accounts_cycle_days_check");
    await db.query("update financial_accounts set statement_day=20,due_day=5 where id=$1",[card]);
  });
  it("stops a card that a bill points at from becoming another kind", async () => {
    const card=await account("Card","credit_card"); await bill(null,card,8000);
    await fails(db.query("update financial_accounts set kind='bank' where id=$1",[card]),"account_is_bill_card");
  });
});

describe("047 card bills and transfers", () => {
  async function setup() {
    const scb=await account("SCB"); const card=await account("Card","credit_card"); const cardBill=await bill(null,card,8000);
    return { scb, card, cardBill };
  }
  it("refuses to pay a card bill as a new expense", async () => {
    const { cardBill } = await setup();
    await fails(pay(cardBill),"card_bill_needs_transfer");
  });
  it("refuses a plain expense that is not a transfer into the card", async () => {
    const { cardBill } = await setup();
    await fails(pay(cardBill,{expense:await expense(8000)}),"card_bill_needs_transfer");
  });
  it("links a transfer leg into the card to the card's bill", async () => {
    const { scb, card, cardBill } = await setup();
    const out=await expense(8000);
    await db.query("select public.record_account_transfer($1,$2,8000,'2026-10-02',$3,null)",[scb,card,out]);
    await pay(cardBill,{expense:out});
    expect((await db.query("select 1 from bill_payments where bill_id=$1 and expense_id=$2",[cardBill,out])).rows).toHaveLength(1);
  });
  it("lets a leg that already pays the card bill be recorded as a transfer into the card", async () => {
    // The bill payment is linked first only for non-transfer expenses; here the order is transfer, then bill.
    const { scb, card, cardBill } = await setup();
    const out=await expense(8000);
    const transfer=await id("select public.record_account_transfer($1,$2,8000,'2026-10-02',null,null) as id",[scb,card]);
    await db.query("select public.link_transfer_leg($1,'expense',$2)",[transfer,out]);
    await pay(cardBill,{expense:out});
    expect(await accountOf(out)).toBe(scb);
  });
  it("does not link a transfer into another account to the card bill", async () => {
    const { scb, cardBill } = await setup(); const cash=await account("Cash","cash");
    const out=await expense(8000);
    await db.query("select public.record_account_transfer($1,$2,8000,'2026-10-02',$3,null)",[scb,cash,out]);
    await fails(pay(cardBill,{expense:out}),"card_bill_needs_transfer");
  });
  it("keeps refusing a transfer leg for an ordinary bill", async () => {
    const scb=await account("SCB"); const cash=await account("Cash","cash"); const water=await bill(scb);
    const out=await expense(500);
    await db.query("select public.record_account_transfer($1,$2,500,'2026-10-02',$3,null)",[scb,cash,out]);
    await fails(pay(water,{expense:out}),"transfer_cannot_pay_bill");
  });
  it("refuses to make a bill-paying expense a transfer into a different account", async () => {
    const scb=await account("SCB"); const cash=await account("Cash","cash"); const water=await bill(scb);
    const out=await expense(500);
    await pay(water,{expense:out});
    await fails(db.query("select public.record_account_transfer($1,$2,500,'2026-10-02',$3,null)",[scb,cash,out]),"invalid_transfer_leg");
  });
  it("still records an income leg into the card normally", async () => {
    const { scb, card } = await setup();
    await db.query("select public.record_account_transfer($1,$2,100,'2026-10-02',null,$3)",[scb,card,await income(100)]);
  });
});

describe("047 removing accounts and installment plans", () => {
  it("archives an account a bill points at instead of deleting it", async () => {
    const scb=await account("SCB"); await bill(scb);
    expect((await db.query<{remove_financial_account:string}>("select public.remove_financial_account($1)",[scb])).rows[0].remove_financial_account).toBe("archived");
    const card=await account("Card","credit_card"); await bill(null,card);
    expect((await db.query<{remove_financial_account:string}>("select public.remove_financial_account($1)",[card])).rows[0].remove_financial_account).toBe("archived");
  });
  it("deletes an account nothing points at", async () => {
    const lone=await account("Lone");
    expect((await db.query<{remove_financial_account:string}>("select public.remove_financial_account($1)",[lone])).rows[0].remove_financial_account).toBe("deleted");
  });
  const terms='[{"dueDate":"2026-11-05","amount":1000},{"dueDate":"2026-12-05","amount":1000}]';
  it("saves an installment plan with its account and archives that account on removal", async () => {
    const card=await account("Card","credit_card");
    const plan=await id("select public.save_installment_plan(null,'ผ่อนมือถือ',$1::jsonb,true,$2) as id",[terms,card]);
    expect((await db.query<{account_id:string}>("select account_id from installment_plans where id=$1",[plan])).rows[0].account_id).toBe(card);
    expect((await db.query<{remove_financial_account:string}>("select public.remove_financial_account($1)",[card])).rows[0].remove_financial_account).toBe("archived");
  });
  it("saves a plan without an account and rejects another user's account", async () => {
    await id("select public.save_installment_plan(null,'ผ่อน',$1::jsonb) as id",[terms]);
    await db.exec("reset role");
    const theirs=await id("insert into financial_accounts(user_id,name) values($1,'Theirs') returning id",[other]);
    await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false)`);
    await fails(db.query("select public.save_installment_plan(null,'ผ่อน',$1::jsonb,true,$2)",[terms,theirs]),"account_not_found");
  });
});
