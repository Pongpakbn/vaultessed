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
},20000);
beforeEach(async()=>{
  await db.exec(`reset role;truncate category_rules,transaction_annotations,account_transfers,financial_accounts,bill_payments,expenses,incomes,recurring_bills,budgets,financial_settings cascade;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);
    insert into financial_settings values('${owner}','2026-10-01T12:00:00+07:00',1000);`);
});
afterAll(async()=>{await db?.close();});
const queryId=async(sql:string,args:unknown[]=[])=> (await db.query<{id:string}>(sql,args)).rows[0].id;
const expense=async(amount=1000)=>queryId("insert into expenses(user_id,amount,expense_date,category) values($1,$2,'2026-10-01','ช้อปปิ้ง') returning id",[owner,amount]);
const income=async(amount=1000)=>queryId("insert into incomes(user_id,amount,income_date) values($1,$2,'2026-10-02') returning id",[owner,amount]);
async function accounts(){return [await queryId("insert into financial_accounts(user_id,name) values($1,'SCB') returning id",[owner]),await queryId("insert into financial_accounts(user_id,name) values($1,'Cash') returning id",[owner])];}

describe("transaction analysis SQL",()=>{
  it("categorizes a batch atomically while retaining account and balance annotations",async()=>{
    const a=await expense(),b=await expense(200),[account]=await accounts();
    await db.query("select save_transaction_analysis('expense',$1,null,$2,'included')",[a,account]);
    const before=(await db.query("select * from expenses order by id")).rows;
    await db.query("select bulk_categorize('expense',$1,'อาหาร',false)",[[a,b]]);
    const rows=(await db.query<{analysis_category:string;account_id:string|null;balance_treatment:string}>("select * from transaction_annotations order by expense_id")).rows;
    expect(rows.every(row=>row.analysis_category==='อาหาร')).toBe(true);
    expect(rows.find(row=>row.account_id===account)?.balance_treatment).toBe('included');
    expect((await db.query("select * from expenses order by id")).rows).toEqual(before);
    await expect(db.query("select bulk_categorize('expense',$1,'สุขภาพ',false)",[[a,other]])).rejects.toThrow('transaction_not_found');
    expect((await db.query<{analysis_category:string}>("select analysis_category from transaction_annotations")).rows.every(row=>row.analysis_category==='อาหาร')).toBe(true);
  });
  it("keeps rules user-scoped, exact, and limited to future SCB inserts",async()=>{
    const id=await queryId("insert into expenses(user_id,amount,expense_date,merchant_name) values($1,100,'2026-10-01','  Store   A ') returning id",[owner]);
    await db.query("select bulk_categorize('expense',$1,'อาหาร',true)",[[id]]);
    const origin=(description:string,user=owner)=>db.query("insert into expenses(user_id,amount,expense_date,merchant_name,source,statement_origin) values($1,100,'2026-10-01',$2,'import_scb',$3) returning id",[user,description,JSON.stringify({version:1,bank:'SCB',date:'2026-10-01',amount:100,direction:'expense',description,fingerprint:'b'.repeat(64),row_key:'1:1',raw_text:description,page:1,balance:null})]);
    const matched=await origin('STORE A');
    expect((await db.query("select * from transaction_annotations where expense_id=$1",[(matched.rows[0] as {id:string}).id])).rows).toHaveLength(1);
    const different=await origin('Store AB');
    expect((await db.query("select * from transaction_annotations where expense_id=$1",[(different.rows[0] as {id:string}).id])).rows).toHaveLength(0);
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    expect((await db.query("select * from category_rules")).rows).toHaveLength(0);
    const foreign=await origin('Store A',other);
    expect((await db.query("select * from transaction_annotations where expense_id=$1",[(foreign.rows[0] as {id:string}).id])).rows).toHaveLength(0);
    await expect(db.query("select bulk_categorize('expense',$1,'อาหาร',false)",[[id]])).rejects.toThrow('transaction_not_found');
  });
  it("rejects invalid batches, missing identities and linked rows without partial writes",async()=>{
    const e=await expense(),i=await income(100);
    await expect(db.query("select bulk_categorize('expense',$1,'เงินเดือน',false)",[[e]])).rejects.toThrow('invalid_batch');
    await expect(db.query("select bulk_categorize('expense',$1,'อาหาร',false)",[[]])).rejects.toThrow('invalid_batch');
    await expect(db.query("select bulk_categorize('expense',$1,'อาหาร',true)",[[e]])).rejects.toThrow('missing_rule_identity');
    expect((await db.query("select * from transaction_annotations")).rows).toHaveLength(0);
    await db.query("select record_refund($1,null,null,$2)",[e,i]);
    await expect(db.query("select bulk_categorize('income',$1,'อื่น ๆ',false)",[[i]])).rejects.toThrow('batch_linked_or_cancelled');
    await expect(db.exec("insert into category_rules(user_id,direction,match_text,category) values(auth.uid(),'expense','a','อาหาร')")).rejects.toThrow(/permission denied/);
  });
  it("updates and removes rules without reclassifying existing transactions",async()=>{
    const id=await queryId("insert into expenses(user_id,amount,expense_date,merchant_name) values($1,100,'2026-10-01','Store') returning id",[owner]);
    await db.query("select bulk_categorize('expense',$1,'อาหาร',true)",[[id]]);
    await db.query("select bulk_categorize('expense',$1,'สุขภาพ',true)",[[id,id]]);
    const rules=(await db.query<{id:string;category:string}>("select * from category_rules")).rows;
    expect(rules).toHaveLength(1);expect(rules[0].category).toBe('สุขภาพ');
    await db.query("select remove_category_rule($1)",[rules[0].id]);
    expect((await db.query("select * from category_rules")).rows).toHaveLength(0);
    expect((await db.query<{analysis_category:string}>("select analysis_category from transaction_annotations where expense_id=$1",[id])).rows[0].analysis_category).toBe('สุขภาพ');
  });
  it("remembers income descriptions without guessing from the generic income type",async()=>{
    const origin={version:1,bank:'SCB',date:'2026-10-02',amount:100,direction:'income',description:'Employer',fingerprint:'c'.repeat(64),row_key:'1:1',page:1,balance:null,raw_text:'Employer 100'};
    const first=await queryId("insert into incomes(user_id,amount,income_date,source,statement_origin) values($1,100,'2026-10-02','import_scb',$2) returning id",[owner,JSON.stringify(origin)]);
    await db.query("select bulk_categorize('income',$1,'เงินเดือน',true)",[[first]]);
    const second=await queryId("insert into incomes(user_id,amount,income_date,source,statement_origin) values($1,100,'2026-10-02','import_scb',$2) returning id",[owner,JSON.stringify({...origin,row_key:'1:2'})]);
    expect((await db.query<{analysis_category:string}>("select analysis_category from transaction_annotations where income_id=$1",[second])).rows[0].analysis_category).toBe('เงินเดือน');
    const manual=await income(100);
    await expect(db.query("select bulk_categorize('income',$1,'เงินเดือน',true)",[[manual]])).rejects.toThrow('missing_rule_identity');
    expect((await db.query("select * from transaction_annotations where income_id=$1",[manual])).rows).toHaveLength(0);
  });
  it("limits batches and rejects cancelled or transfer rows and unauthorized rule removal",async()=>{
    const e=await expense(),[from,to]=await accounts();
    await expect(db.query("select bulk_categorize('expense',$1,'อาหาร',false)",[Array(501).fill(e)])).rejects.toThrow('invalid_batch');
    await db.query("update expenses set status='cancelled' where id=$1",[e]);
    await expect(db.query("select bulk_categorize('expense',$1,'อาหาร',false)",[[e]])).rejects.toThrow('batch_linked_or_cancelled');
    await db.query("update expenses set status='confirmed',merchant_name='Store' where id=$1",[e]);
    await db.query("select bulk_categorize('expense',$1,'อาหาร',true)",[[e]]);
    const rule=(await db.query<{id:string}>("select id from category_rules")).rows[0].id;
    await db.query("select record_account_transfer($1,$2,1000,'2026-10-01',$3,null)",[from,to,e]);
    await expect(db.query("select bulk_categorize('expense',$1,'อาหาร',false)",[[e]])).rejects.toThrow('batch_linked_or_cancelled');
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    await expect(db.query("select remove_category_rule($1)",[rule])).rejects.toThrow('rule_not_found');
    await db.exec('reset role;set role anon');
    await expect(db.query("select bulk_categorize('expense',$1,'อาหาร',false)",[[e]])).rejects.toThrow(/permission denied/);
  });
  it("changes analysis without touching an immutable statement record",async()=>{
    const origin={version:1,bank:"SCB",fingerprint:"a".repeat(64),row_key:"1:1",page:1,date:"2026-10-01",description:"Store",amount:1000,direction:"expense",balance:1000,raw_text:"01/10/2026 Store 1000.00 1000.00"};
    const id=await queryId("insert into expenses(user_id,amount,expense_date,source,statement_origin) values($1,1000,'2026-10-01','import_scb',$2) returning id",[owner,JSON.stringify(origin)]);
    const before=(await db.query("select * from expenses where id=$1",[id])).rows[0];
    await db.query("select save_transaction_analysis('expense',$1,'อาหาร',null,'included')",[id]);
    expect((await db.query("select * from expenses where id=$1",[id])).rows[0]).toEqual(before);
    expect((await db.query<{analysis_category:string}>("select analysis_category from transaction_analysis where expense_id=$1",[id])).rows[0].analysis_category).toBe("อาหาร");
    await expect(db.query("update expenses set amount=500 where id=$1",[id])).rejects.toThrow("statement_read_only");
  });
  it("preserves an old balance anchor on category-only saves; reanchors only after explicit confirmation",async()=>{
    const id=await expense();
    await db.query("select save_transaction_analysis('expense',$1,null,null,'included')",[id]);
    await db.exec("update financial_settings set balance_as_of='2026-10-01T15:00:00+07:00'");
    await db.query("select save_transaction_analysis('expense',$1,'อาหาร',null,null)",[id]);
    const old=(await db.query<{balance_anchor:Date}>("select balance_anchor from transaction_annotations where expense_id=$1",[id])).rows[0].balance_anchor;
    expect(old.toISOString()).toBe("2026-10-01T05:00:00.000Z");
    await db.query("select save_transaction_analysis('expense',$1,'อาหาร',null,'after')",[id]);
    expect((await db.query<{balance_anchor:Date}>("select balance_anchor from transaction_annotations where expense_id=$1",[id])).rows[0].balance_anchor.toISOString()).toBe("2026-10-01T08:00:00.000Z");
  });
  it("links existing refund income without a second cash entry, caps partial refunds and follows the original category",async()=>{
    const e=await expense(),i=await income(400);
    await db.query("select record_refund($1,null,null,$2)",[e,i]);
    await db.query("select record_refund($1,600,'2026-10-03')",[e]);
    await expect(db.query("select record_refund($1,1,'2026-10-03')",[e])).rejects.toThrow("refund_exceeds_expense");
    await db.query("select save_transaction_analysis('expense',$1,'อาหาร',null,null)",[e]);
    const rows=(await db.query<{refund_category:string}>("select refund_category from transaction_analysis where kind='refund'")).rows;
    expect(rows.map(r=>r.refund_category)).toEqual(["อาหาร","อาหาร"]);
    expect(Number((await db.query<{count:number}>("select count(*) from incomes")).rows[0].count)).toBe(2);
    await expect(db.query("update expenses set amount=999 where id=$1",[e])).rejects.toThrow("linked_refunds");
    await expect(db.query("update incomes set amount=401 where id=$1",[i])).rejects.toThrow("refund_exceeds_expense");
    await expect(db.query("delete from expenses where id=$1",[e])).rejects.toThrow(/foreign key/);
  });
  it("records a manual transfer, attaches both bank legs once, and undoes classification without deleting originals",async()=>{
    const [from,to]=await accounts(),e=await expense(),i=await income();
    const transfer=await queryId("select record_account_transfer($1,$2,1000,'2026-10-01',$3,null) as id",[from,to,e]);
    await db.query("select link_transfer_leg($1,'income',$2)",[transfer,i]);
    expect((await db.query("select * from transaction_analysis where kind='transfer'")).rows).toHaveLength(2);
    await expect(db.query("select record_account_transfer($1,$2,1000,'2026-10-01',$3,null)",[from,to,e])).rejects.toThrow("transaction_already_linked");
    await db.query("select remove_account_transfer($1)",[transfer]);
    expect((await db.query("select * from transaction_analysis where kind='transfer'")).rows).toHaveLength(0);
    expect((await db.query("select * from expenses")).rows).toHaveLength(1);
    expect((await db.query("select * from incomes")).rows).toHaveLength(1);
    await expect(db.query("select record_account_transfer($1,$1,100,'2026-10-01')",[from])).rejects.toThrow("invalid_accounts");
  });
  it("keeps ownership on all RPCs and the analysis view, including account references",async()=>{
    const e=await expense(),[from,to]=await accounts();
    await db.query("select save_transaction_analysis('expense',$1,'อาหาร',$2,null)",[e,from]);
    await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
    expect((await db.query("select * from transaction_analysis")).rows).toHaveLength(0);
    await expect(db.query("select save_transaction_analysis('expense',$1,'อาหาร',null,null)",[e])).rejects.toThrow("transaction_not_found");
    await expect(db.query("select record_account_transfer($1,$2,100,'2026-10-01')",[from,to])).rejects.toThrow("invalid_accounts");
    await expect(db.exec("insert into transaction_annotations(user_id,kind) values(auth.uid(),'normal')")).rejects.toThrow(/permission denied/);
    await db.exec("reset role"); await db.exec(migration("033_transaction_analysis.sql"));
  });
  it("locks transfer amounts and prevents using transfers to settle bills in either order",async()=>{
    const [from,to]=await accounts(),e=await expense(),i=await income();
    const bill=await queryId("insert into recurring_bills(id,user_id,name,amount,category) values(gen_random_uuid(),$1,'Rent',1000,'บิล') returning id",[owner]);
    const transfer=await queryId("select record_account_transfer($1,$2,1000,'2026-10-01',$3,$4) as id",[from,to,e,i]);
    await expect(db.query("update expenses set amount=900 where id=$1",[e])).rejects.toThrow("linked_transfer");
    await expect(db.query("update incomes set income_date='2026-10-10' where id=$1",[i])).rejects.toThrow("linked_transfer");
    await expect(db.query("select record_bill_payment($1,'2026-10-02',null,null,$2)",[bill,e])).rejects.toThrow("transfer_cannot_pay_bill");
    await db.query("select remove_account_transfer($1)",[transfer]);
    await db.query("select record_bill_payment($1,'2026-10-02',null,null,$2)",[bill,e]);
    await expect(db.query("select record_account_transfer($1,$2,1000,'2026-10-01',$3,null)",[from,to,e])).rejects.toThrow("invalid_transfer_leg");
  });
  it("checks actual time against the Bangkok date and preserves linked refund chronology",async()=>{
    const e=await expense(),i=await income(400);
    await expect(db.query("update expenses set occurred_at='2026-10-02T01:00:00+07:00' where id=$1",[e])).rejects.toThrow("invalid_occurrence_time");
    await db.query("update expenses set occurred_at='2026-09-30T18:00:00Z' where id=$1",[e]);
    await db.query("select record_refund($1,null,null,$2)",[e,i]);
    await expect(db.query("update expenses set expense_date='2026-10-03',occurred_at=null where id=$1",[e])).rejects.toThrow("linked_refunds");
    await db.query("select clear_refund_link($1)",[i]);
    expect((await db.query("select kind from transaction_analysis where income_id=$1",[i])).rows).toEqual([{kind:"normal"}]);
  });
  it("allows the existing account-deletion cascade to remove linked refunds and transfers",async()=>{
    const e=await expense(),i=await income(400),[from,to]=await accounts();
    await db.query("select record_refund($1,null,null,$2)",[e,i]);
    await db.query("select record_account_transfer($1,$2,100,'2026-10-01')",[from,to]);
    await db.exec("reset role;begin");
    try {
      await db.query("delete from auth.users where id=$1",[owner]);
      await db.exec("set constraints all immediate");
      expect((await db.query("select * from transaction_annotations")).rows).toHaveLength(0);
      expect((await db.query("select * from account_transfers")).rows).toHaveLength(0);
    } finally { await db.exec("rollback"); }
  });
});
