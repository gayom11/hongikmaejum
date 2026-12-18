import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const [first, second, admin] = [1, 2, 3].map(n => "1c29090d-6fd9-47c4-aa00-00000000000" + n);
await db.exec(`
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  grant usage on schema auth to anon, authenticated;
  insert into auth.users (id) values ('${first}'), ('${second}'), ('${admin}');
`);

async function migrate(file) {
  const sql = await readFile(new URL("../" + file, import.meta.url), "utf8");
  // pgcrypto is preinstalled on Supabase. gen_random_uuid is built into PostgreSQL.
  await db.exec(sql.replace("create extension if not exists pgcrypto;", ""));
}
function asUser(user, anonymous = false) {
  return db.exec(`reset role; set request.jwt.sub = '${user}';
    set request.jwt.claims = '{"is_anonymous":${anonymous}}'; set role authenticated;`);
}
async function rows(query, params) {
  return (await db.query(query, params)).rows;
}

await migrate("supabase.sql");
await migrate("supabase_student_credit.sql");
await db.query("insert into public.admin_users(user_id) values ($1)", [admin]);
const product = (await rows("select id from public.products where name='메로나'"))[0].id;
const createProfile = (number, name) => db.query(
  "insert into public.student_profiles (user_id, student_number, name) values (auth.uid(), $1, $2)",
  [number, name],
);

await asUser(first, true);
await createProfile("10101", "테스트가");
await db.query("insert into public.credit_records(student_id, description, amount) values (auth.uid(), '이전 기록', 800)");
await db.exec("reset role");
await migrate("supabase_beta.sql");
await migrate("supabase_beta.sql");

const vote = (choices) => db.query("select public.submit_beta_vote($1::jsonb)", [JSON.stringify(choices)]);
const choice = { product_id: product, purchase_intent: "yes", quantity: 3 };

await asUser(first);
assert.deepEqual(await rows("select * from public.credit_records"), []);
await assert.rejects(db.query("insert into public.credit_records(student_id, description, amount) values (auth.uid(), '투표 전', 50)"));
await assert.rejects(vote([choice, choice]));
await assert.rejects(vote([{ ...choice, quantity: 21 }]));
await vote([choice]);
await vote([{ ...choice, quantity: 7 }]);
assert.equal((await rows("select amount from public.credit_records"))[0].amount, 800);
assert.equal((await rows("update public.credit_records set amount=1 where description='이전 기록' returning id")).length, 0);
const credit = (await rows("insert into public.credit_records(student_id, description, amount, status) values (auth.uid(), '메로나', 3000, 'paid') returning id,status"))[0];
assert.equal(credit.status, "unpaid");
await assert.rejects(db.query("update public.credit_records set paid_at=now() where id=$1", [credit.id]));
assert.equal((await rows("update public.credit_records set amount=3500 where id=$1 returning amount", [credit.id]))[0].amount, 3500);
await db.query("insert into public.product_requests(name) values ('쌍쌍바')");
assert.deepEqual(await rows("select * from public.beta_demand()"), []);
await assert.rejects(db.query("select public.receive_stock($1, 1)", [product]));

await asUser(second, true);
await assert.rejects(createProfile("10102", "테스트나"));
await asUser(second);
await assert.rejects(createProfile("10101", "테스트나"));
await createProfile("10102", "테스트나");
await vote([{ ...choice, purchase_intent: "maybe", quantity: 2 }]);
assert.deepEqual(await rows("select id from public.credit_records"), []);
assert.deepEqual(await rows("select student_number from public.student_profiles"), [{student_number:"10102"}]);
assert.deepEqual(await rows("select * from public.admin_users"), []);
assert.equal((await rows("update public.credit_records set amount=1 where id=$1 returning id", [credit.id])).length, 0);

await asUser(admin);
assert.equal((await rows("select * from public.admin_users")).length, 1);
assert.equal((await rows("select * from public.student_profiles")).length, 2);
assert.equal((await rows("select * from public.credit_records")).length, 2);
await assert.rejects(createProfile("99999", "테스트관"));
const [demand] = await rows("select * from public.beta_demand()");
assert.equal(Number(demand.willing), 1);
assert.equal(Number(demand.conditional), 1);
assert.equal(Number(demand.quantity), 3);
assert.equal((await rows("select * from public.product_requests")).length, 1);
await db.query("select public.receive_stock($1, 10)", [product]);
assert.equal((await rows("select quantity from public.stock_receipts"))[0].quantity, 10);
assert.equal((await rows("select stock_count from public.products where id=$1", [product]))[0].stock_count, 10);
const enteredByAdmin = (await rows("insert into public.credit_records(student_id, description, amount) values ($1, '관리자 등록', 50) returning id", [first]))[0];
await db.query("update public.credit_records set status='paid',paid_at=now() where id=$1", [credit.id]);

await asUser(first);
assert.equal((await rows("select status from public.credit_records where id=$1", [credit.id]))[0].status, "paid");
assert.equal((await rows("update public.credit_records set amount=1 where id=$1 returning id", [credit.id])).length, 0);
assert.equal((await rows("update public.credit_records set amount=1 where id=$1 returning id", [enteredByAdmin.id])).length, 0);
assert.equal((await rows("select * from public.beta_ballots")).length, 1);

await db.exec("reset role; set request.jwt.sub = ''; set role anon;");
await assert.rejects(vote([choice]));
await assert.rejects(db.query("select * from public.credit_records"));
// The username migration keeps the old account UUIDs and creates new profiles atomically.
await db.exec("reset role");
await migrate("supabase_student_login.sql");
await migrate("supabase_student_login.sql");
const newStudent = "1c29090d-6fd9-47c4-aa00-000000000004";
const spare = "1c29090d-6fd9-47c4-aa00-000000000005";
const insertAuthUser = (id, email, name) => db.query(
  "insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,jsonb_build_object('student_name',$3::text))",
  [id,email,name],
);
await insertAuthUser(newStudent, "test_01@students.hongik.invalid", "테스트다");
await assert.rejects(insertAuthUser(spare, "test_01@students.hongik.invalid", "다른학생"));
await assert.rejects(insertAuthUser(spare, "test_02@students.hongik.invalid", ""));
assert.equal((await rows("select id from auth.users where id=$1", [spare])).length, 0);
await insertAuthUser(spare, "admin@example.org", "기존계정");
assert.equal((await rows("select user_id from public.student_profiles where user_id=$1", [spare])).length, 0);
await asUser(newStudent);
assert.deepEqual(await rows("select login_id,name,student_number from public.student_profiles"),
  [{login_id:"test_01",name:"테스트다",student_number:null}]);
assert.deepEqual(await rows("select id from public.credit_records"), []);
await assert.rejects(createProfile("99999", "직접등록"));
await vote([choice]);
assert.equal((await rows("select * from public.beta_ballots")).length, 1);
await asUser(first);
assert.equal((await rows("select status from public.credit_records where id=$1", [credit.id]))[0].status, "paid");
await db.exec("reset role");
await migrate("supabase_notice_staff_details.sql");
await asUser(admin);
const detailRows = await rows("select * from public.staff_vote_details()");
assert.equal(detailRows.length, 3);
assert(detailRows.every(vote => vote.student_name && vote.login_id));
const published = (await rows("insert into public.notices(title,body) values ('시험 공지','시험 내용') returning id"))[0];
await rows("insert into public.notices(title,body,active) values ('숨김 공지','시험 내용',false) returning id");
await asUser(first);
assert.deepEqual((await rows("select id from public.notices")).map(row=>row.id), [published.id]);
assert.equal((await rows("select * from public.staff_vote_details()")).length, 0);
await assert.rejects(db.query("insert into public.notices(title,body) values ('학생','접근 차단')"));
assert.equal((await rows("update public.notices set active=false where id=$1 returning id",[published.id])).length,0);
await asUser(admin);
assert.equal((await rows("select id from public.notices")).length, 2);
assert.equal((await rows("update public.notices set active=false where id=$1 returning id",[published.id])).length,1);
await asUser(first);
assert.equal((await rows("select id from public.notices")).length,0);
await db.close();
console.log("아이디 회원가입, 중복 가입 방지, 학생별 외상 분리, 투표 강제·중복 방지, 관리자 권한, 입고·상환 및 기존 외상 보존 검증 통과");
