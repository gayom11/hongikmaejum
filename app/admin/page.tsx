
"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {isConfigured,adminSupabase as supabase} from "@/lib/supabase";
import {formatDate,won} from "@/lib/format";
import StaffNotices from "@/components/staff-notices";
import {loadSavedId,saveLoginId} from "@/lib/login-memory";
type Catalog={name:string;description:string|null;emoji:string|null;price_won:number|null;restock_date:string|null;is_ice_cream:boolean;active:boolean};
type Demand={name:string;favorites:number;willing:number;conditional:number;quantity:number|null};
type Receipt={id:string;product_id:string;quantity:number;created_at:string};
type Suggestion={id:string;name:string;created_at:string;student_profiles:{login_id:string|null;student_number:string|null;name:string}|null};
type VoteDetail={vote_id:string;product_name:string;login_id:string|null;student_name:string|null;purchase_intent:string;requested_quantity:number|null;created_at:string};
type Product=Catalog & {id:string;name:string;stock_count:number;low_stock_threshold:number;updated_at:string;};
type Student={user_id:string;login_id:string|null;student_number:string|null;name:string};
type Credit={id:string;student_id:string;description:string;amount:number;status:"unpaid"|"paid";created_at:string;paid_at:string|null};
export default function Admin(){
 const [products,setProducts]=useState<Product[]>([]);const [incoming,setIncoming]=useState<Record<string,string>>({});const [remaining,setRemaining]=useState<Record<string,string>>({});const [threshold,setThreshold]=useState<Record<string,string>>({});
 const [demand,setDemand]=useState<Demand[]>([]);
 const [suggestions,setSuggestions]=useState<Suggestion[]>([]);
 const [voteDetails,setVoteDetails]=useState<VoteDetail[]>([]);
 const [rememberId,setRememberId]=useState(false);
 const [receipts,setReceipts]=useState<Receipt[]>([]);
 const [ledgerError,setLedgerError]=useState(false);
 const [reportsError,setReportsError]=useState(false);
 const [catalog,setCatalog]=useState<Catalog|null>(null);
 const [catalogId,setCatalogId]=useState<string|null>(null);
 const [students,setStudents]=useState<Student[]>([]);const [credits,setCredits]=useState<Credit[]>([]);
 const [creditStudent,setCreditStudent]=useState("");const [creditMemo,setCreditMemo]=useState("");const [creditAmount,setCreditAmount]=useState("");
 const [creditFilter,setCreditFilter]=useState<"all"|"unpaid"|"paid">("unpaid");const [creditSearch,setCreditSearch]=useState("");const [editingCredit,setEditingCredit]=useState<string|null>(null);
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [loggedIn,setLoggedIn]=useState(false);const [checking,setChecking]=useState(true);const [msg,setMsg]=useState("");const [busy,setBusy]=useState(false);
 useEffect(()=>{const saved=loadSavedId("staff");setEmail(saved);setRememberId(Boolean(saved));checkAdmin();},[]);
 async function checkAdmin(){
  if(!supabase){setChecking(false);return;}
  const {data:{session}}=await supabase.auth.getSession();
  if(session){const {data}=await supabase.from("admin_users").select("user_id").eq("user_id",session.user.id).maybeSingle();setLoggedIn(Boolean(data));}
  setChecking(false);
 }
 async function signIn(){
  if(!supabase)return;setBusy(true);setMsg("");
  const {data,error}=await supabase.auth.signInWithPassword({ email: email.trim()==="관리자" ? "manager@staff.hongik.invalid" : email.trim()==="개발자" ? "developer@staff.hongik.invalid" : email.trim(), password });
  if(error){setMsg("로그인 정보를 확인해 주세요.");setBusy(false);return;}
  const {data:admin}=await supabase.from("admin_users").select("user_id").eq("user_id",data.user.id).maybeSingle();
  if(!admin){await supabase.auth.signOut({scope:"local"});setMsg("관리자로 등록된 계정이 아닙니다.");setBusy(false);return;}
  saveLoginId("staff",email.trim(),rememberId);setPassword("");setLoggedIn(true);setBusy(false);
 }
 async function signOut(){if(!supabase)return;const {error}=await supabase.auth.signOut({scope:"local"});if(error){setMsg("로그아웃하지 못했습니다.");return;}window.location.replace("/admin");}
 async function load(){if(!supabase)return;const {data,error}=await supabase.from("products").select("id,name,stock_count,low_stock_threshold,active,emoji,description,price_won,restock_date,is_ice_cream,updated_at").order("sort_order");if(error){setMsg("상품을 불러오지 못했습니다. 관리자 권한을 확인해 주세요.");return;}if(data){setProducts(data);setRemaining(Object.fromEntries(data.map(p=>[p.id,String(p.stock_count)])));setThreshold(Object.fromEntries(data.map(p=>[p.id,String(p.low_stock_threshold)])));}const [studentResult,creditResult]=await Promise.all([supabase.from("student_profiles").select("user_id,login_id,student_number,name").order("name").order("user_id"),supabase.from("credit_records").select("id,student_id,description,amount,status,created_at,paid_at").order("created_at",{ascending:false})]);setLedgerError(Boolean(studentResult.error||creditResult.error));if(studentResult.error||creditResult.error){setMsg("학생 또는 외상 기록을 불러오지 못했습니다. SQL 설정을 확인해 주세요.");}else{setStudents(studentResult.data||[]);setCredits(creditResult.data||[]);} }

 async function addAdminCredit(){if(!supabase)return;const amount=Number(creditAmount);if(!creditStudent||!creditMemo.trim()||!Number.isInteger(amount)||amount<=0){setMsg("학생, 외상 내용, 금액을 모두 정확히 입력해 주세요.");return;}setBusy(true);const {error}=await supabase.from("credit_records").insert({student_id:creditStudent,description:creditMemo.trim(),amount});setBusy(false);setMsg(error?"외상 내역을 추가하지 못했습니다.":"학생 외상 내역을 추가했습니다.");if(!error){setCreditStudent("");setCreditMemo("");setCreditAmount("");load();}}
 async function saveCreditEdit(c:Credit){if(!supabase)return;const amount=Number(creditAmount);if(!creditMemo.trim()||!Number.isInteger(amount)||amount<=0){setMsg("외상 내용과 금액을 정확히 입력해 주세요.");return;}setBusy(true);const {error,data}=await supabase.from("credit_records").update({description:creditMemo.trim(),amount}).eq("id",c.id).eq("status","unpaid").select("id").maybeSingle();setBusy(false);setMsg(error||!data?"외상 내역을 수정하지 못했습니다.":"외상 내역을 수정했습니다.");if(data){setEditingCredit(null);setCreditMemo("");setCreditAmount("");load();}}
 async function markPaid(c:Credit){if(!supabase||busy)return;const student=students.find(item=>item.user_id===c.student_id);if(!window.confirm((student?.name||"해당 학생")+" 학생의 "+c.description+" "+won(c.amount)+" 상환을 확인했나요?"))return;setBusy(true);const {error,data}=await supabase.from("credit_records").update({status:"paid",paid_at:new Date().toISOString()}).eq("id",c.id).eq("status","unpaid").eq("amount",c.amount).eq("description",c.description).select("id").maybeSingle();setBusy(false);setMsg(error||!data?"상환을 저장하지 못했습니다. 최신 기록을 확인해 주세요.":"상환 완료로 기록했습니다.");void load();}
 async function loadReports(){
  if(!supabase)return;
  const [votes, requests, history, details]=await Promise.all([
   supabase.rpc("beta_demand"),
   supabase.from("product_requests").select("id,name,created_at,student_profiles(login_id,student_number,name)").order("created_at",{ascending:false}).limit(50),
   supabase.from("stock_receipts").select("id,product_id,quantity,created_at").order("created_at",{ascending:false}).limit(50),
   supabase.rpc("staff_vote_details"),
  ]);
  setReportsError(Boolean(votes.error||requests.error||history.error||details.error));
  if(votes.data)setDemand(votes.data);
  if(requests.data)setSuggestions(requests.data as unknown as Suggestion[]);
  if(details.data)setVoteDetails(details.data);
  if(history.data)setReceipts(history.data);
 }
 useEffect(()=>{if(loggedIn){void load();void loadReports();}},[loggedIn]);

 async function saveCatalog(){
  if(!supabase||!catalog||busy)return;
  setBusy(true);
  const details={
   name:catalog.name.trim(),
   description:catalog.description?.trim()||null, emoji:catalog.emoji?.trim()||null,
   price_won:catalog.price_won, restock_date:catalog.restock_date||null,
   is_ice_cream:catalog.is_ice_cream, active:catalog.active,
  };
  const query=catalogId
   ? supabase.from("products").update(details).eq("id",catalogId)
   : supabase.from("products").insert(details);
  const {error,data}=await query.select("id").maybeSingle();
  setBusy(false);
  setMsg(error||!data?"상품을 저장하지 못했습니다. 상품명과 가격을 확인해 주세요.":"상품을 저장했습니다.");
  if(data){setCatalog(null);await load();}
 }
 async function saveStock(p:Product){if(!supabase)return;setBusy(true);const count=Number(remaining[p.id]);const th=Number(threshold[p.id]);if(!remaining[p.id]?.trim()||!threshold[p.id]?.trim()||![count,th].every(n=>Number.isInteger(n)&&n>=0)){setBusy(false);setMsg("잔여 수량과 기준을 0 이상의 정수로 입력해 주세요.");return;}const {error,data}=await supabase.from("products").update({stock_count:count,low_stock_threshold:th,updated_at:new Date().toISOString()}).eq("id",p.id).eq("updated_at",p.updated_at).select("id").maybeSingle();setBusy(false);setMsg(error||!data?"저장하지 못했습니다. 최신 재고를 확인한 뒤 다시 입력해 주세요.":"잔여 수량과 품절 임박 기준을 저장했습니다.");void load();}
 async function receive(p:Product){if(!supabase)return;const qty=Math.max(0,Number(incoming[p.id]||0));if(!Number.isInteger(qty)||qty<=0){setMsg("입고 수량을 1개 이상 입력해 주세요.");return;}setBusy(true);const {error}=await supabase.rpc("receive_stock",{p_product_id:p.id,p_quantity:qty});setBusy(false);setMsg(error?"입고 등록에 실패했습니다.":"신규 입고가 등록되고 재고에 반영됐습니다.");if(!error){setIncoming(v=>({...v,[p.id]:""}));void load();void loadReports();}}
 if(!isConfigured)return <main className="wrap"><header><div className="brand">🍦 홍익매점 관리자용</div><span className="pill">관리자 페이지</span></header><div className="hero"><h1>관리자 로그인 준비 중</h1><p>Supabase 프로젝트와 환경변수를 설정하면 실제 재고를 관리할 수 있습니다.</p></div></main>;
 if(checking)return <main className="wrap"><p>관리자 로그인 상태 확인 중...</p></main>;
 if(!loggedIn)return <main className="wrap"><header><div className="brand">🍦 홍익매점 관리자용</div><span className="pill">관리자 전용</span></header><section className="hero"><small>관리자 로그인</small><h1>매점 관리자 로그인</h1><p>매점 관리자에게 발급된 계정으로 로그인해 주세요.</p></section><section className="admin-card"><label className="label">관리자·개발자 아이디</label><input className="field" type="text" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="관리자 또는 개발자"/><label className="label">비밀번호</label><input className="field" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="비밀번호"/><label className="remember-id"><input type="checkbox" checked={rememberId} onChange={e=>{setRememberId(e.target.checked);if(!e.target.checked)saveLoginId("staff","",false);}}/> 아이디 저장</label><button className="btn" disabled={busy||!email||!password} onClick={signIn}>{busy?"확인 중...":"로그인"}</button>{msg&&<p className="error">{msg}</p>}</section><Link href="/" className="btn secondary" style={{display:"block",textAlign:"center",textDecoration:"none"}}>학생 페이지로 돌아가기</Link></main>;
 return <main className="wrap"><header><div className="brand">🍦 홍익매점 관리자용</div><div className="row"><span className="pill">관리자 페이지</span><button className="small-btn" onClick={signOut}>로그아웃</button></div></header>
 <section className="hero"><small>매점 관리</small><h1>오늘의 재고를<br/>간편하게 관리하세요.</h1><p>입고 수량을 등록하고, 점심시간에 직접 센 잔여 수량을 저장해 주세요.</p></section>
 <nav className="tabs"><a href="#notices">공지사항</a><a href="#stock">상품·재고</a><a href="#credit">외상 장부</a><a href="#reports">수요·입고</a><Link href="/qr">QR 인쇄</Link></nav>
 <StaffNotices/>
 <div className="stats"><div className="stat"><span className="muted">관리 상품</span><b>{products.length}종</b></div><div className="stat"><span className="muted">품절 임박·품절</span><b>{products.filter(p=>p.stock_count<=p.low_stock_threshold).length}종</b></div></div>
 <h2 className="section-title" id="stock">상품별 재고 관리</h2>
 {products.map(p=><section className="admin-card" key={p.id}><div className="row"><b>{p.emoji||"🍦"} {p.name}</b><span className={`status ${p.stock_count===0?"out":p.stock_count<=p.low_stock_threshold?"low":""}`}>{!p.active?"판매 숨김":p.stock_count===0?"품절":p.stock_count<=p.low_stock_threshold?"품절 임박":"판매 중"}</span></div>
 <div className="row"><span>{p.price_won===null?"가격 미등록":won(p.price_won)}</span>
 <button type="button" className="small-btn" onClick={()=>{setCatalogId(p.id);setCatalog(p);document.getElementById("catalog")?.scrollIntoView();}}>상품 정보 수정</button></div>
 <label className="label">새로 입고된 수량</label><div className="row"><input className="field" type="number" min="0" inputMode="numeric" placeholder="입고 개수" value={incoming[p.id]||""} onChange={e=>setIncoming(v=>({...v,[p.id]:e.target.value}))}/><button className="small-btn" disabled={busy} onClick={()=>receive(p)}>입고 등록</button></div>
 <label className="label">현재 남은 수량 (직접 세어서 입력)</label><input className="field" type="number" min="0" inputMode="numeric" value={remaining[p.id]??p.stock_count} onChange={e=>setRemaining(v=>({...v,[p.id]:e.target.value}))}/>
 <label className="label">품절 임박 기준 수량</label><input className="field" type="number" min="0" inputMode="numeric" value={threshold[p.id]??p.low_stock_threshold} onChange={e=>setThreshold(v=>({...v,[p.id]:e.target.value}))}/>
 <button className="btn secondary" disabled={busy} onClick={()=>saveStock(p)}>잔여 수량 저장</button></section>)}
 <section id="catalog" className="admin-card">
  <button className="small-btn" onClick={()=>{setCatalogId(null);setCatalog({name:"",description:"",emoji:"🍦",price_won:null,restock_date:null,is_ice_cream:true,active:true});}}>새 상품 등록</button>
  {catalog&&<form onSubmit={event=>{event.preventDefault();void saveCatalog();}}>
   <h2 className="section-title">{catalogId?"상품 정보 수정":"새 상품 등록"}</h2>
   <label className="label">상품명<input required className="field" value={catalog.name} onChange={e=>setCatalog({...catalog,name:e.target.value})}/></label>
   <label className="label">가격 (원)<input required className="field" type="number" min="0" max="2147483647" value={catalog.price_won??""} onChange={e=>setCatalog({...catalog,price_won:e.target.value===""?null:Number(e.target.value)})}/></label>
   <label className="label">상품 설명<input className="field" value={catalog.description??""} onChange={e=>setCatalog({...catalog,description:e.target.value})}/></label>
   <label className="label">상품 아이콘<input className="field" maxLength={16} value={catalog.emoji??""} onChange={e=>setCatalog({...catalog,emoji:e.target.value})}/></label>
   <label className="label">재입고 예정일<input className="field" type="date" value={catalog.restock_date??""} onChange={e=>setCatalog({...catalog,restock_date:e.target.value||null})}/></label>
   <label className="label"><input type="checkbox" checked={catalog.is_ice_cream} onChange={e=>setCatalog({...catalog,is_ice_cream:e.target.checked})}/> 아이스크림 투표 상품</label>
   <label className="label"><input type="checkbox" checked={catalog.active} onChange={e=>setCatalog({...catalog,active:e.target.checked})}/> 학생용 상품 목록에 표시</label>
   <button className="btn" disabled={busy}>상품 저장</button>
   <button type="button" className="btn secondary" onClick={()=>setCatalog(null)}>취소</button>
  </form>}
 </section>
 <div className="section-title">학생 명단</div>
 {students.length===0?<p className="muted">등록된 학생이 없습니다.</p>:students.map(st=><article className="admin-card" key={st.user_id}><div className="row"><b>{st.name}</b><span className="pill">{st.login_id || st.student_number || "기존 계정"}</span><span>미결제 {ledgerError?"확인 불가":won(credits.filter(c=>c.student_id===st.user_id&&c.status==="unpaid").reduce((sum,c)=>sum+c.amount,0))}</span></div></article>)}
 <h2 className="section-title" id="credit">학생 외상 장부</h2>
 {ledgerError&&<p role="alert">외상 기록을 최신 상태로 불러오지 못했습니다. <button className="small-btn" onClick={load}>다시 불러오기</button></p>}
 <div className="stats"><div className="stat"><span className="muted">미결제 건수</span><b>{ledgerError?"확인 불가":credits.filter(c=>c.status==="unpaid").length+"건"}</b></div><div className="stat"><span className="muted">미결제 총액</span><b>{ledgerError?"확인 불가":won(credits.filter(c=>c.status==="unpaid").reduce((n,c)=>n+c.amount,0))}</b></div></div>
 <section className="admin-card"><b>학생 외상 내역 직접 등록</b><label className="label">학생 선택</label><select className="field" value={creditStudent} onChange={e=>setCreditStudent(e.target.value)}><option value="">학생을 선택하세요</option>{students.map(st=><option key={st.user_id} value={st.user_id}>{st.login_id || st.student_number || "기존 계정"} · {st.name}</option>)}</select><label className="label">외상 내용</label><input className="field" value={creditMemo} onChange={e=>setCreditMemo(e.target.value)} placeholder="예: 아이스크림 2개"/><label className="label">금액(원)</label><input className="field" type="number" min="1" inputMode="numeric" value={creditAmount} onChange={e=>setCreditAmount(e.target.value)} placeholder="예: 3000"/><button className="btn" disabled={busy||editingCredit!==null||!creditStudent||!creditMemo.trim()||!creditAmount} onClick={addAdminCredit}>학생 외상 등록</button></section>
 <input className="field" value={creditSearch} onChange={e=>setCreditSearch(e.target.value)} placeholder="학생 이름·아이디·상품으로 검색"/>
 <div className="tabs">{(["unpaid","paid","all"] as const).map(f=><button key={f} className={creditFilter===f?"btn":"small-btn"} onClick={()=>setCreditFilter(f)}>{f==="unpaid"?"미결제":f==="paid"?"결제 완료":"전체"}</button>)}</div>
 {credits.filter(c=>(creditFilter==="all"||c.status===creditFilter)).filter(c=>{const st=students.find(x=>x.user_id===c.student_id);const q=creditSearch.trim().toLowerCase();return !q||`${st?.name||""} ${st?.login_id||st?.student_number||""} ${c.description}`.toLowerCase().includes(q);}).length===0?<p className="muted">조건에 맞는 외상 내역이 없습니다.</p>:credits.filter(c=>(creditFilter==="all"||c.status===creditFilter)).filter(c=>{const st=students.find(x=>x.user_id===c.student_id);const q=creditSearch.trim().toLowerCase();return !q||`${st?.name||""} ${st?.login_id||st?.student_number||""} ${c.description}`.toLowerCase().includes(q);}).map(c=>{const st=students.find(x=>x.user_id===c.student_id);return <article className="admin-card" key={c.id}><div className="row"><b>{st?`${st.name} (${st.login_id || st.student_number || "기존 계정"})`:"학생 정보 없음"}</b><span className={`status ${c.status==="paid"?"":"low"}`}>{c.status==="paid"?"결제 완료":"미결제"}</span></div>{editingCredit===c.id?<><label className="label">내용 수정</label><input className="field" value={creditMemo} onChange={e=>setCreditMemo(e.target.value)}/><label className="label">금액 수정</label><input className="field" type="number" min="1" value={creditAmount} onChange={e=>setCreditAmount(e.target.value)}/><div className="row"><button className="small-btn" disabled={busy} onClick={()=>saveCreditEdit(c)}>수정 저장</button><button className="small-btn" onClick={()=>setEditingCredit(null)}>취소</button></div></>:<><div>{c.description}</div><div className="stock">{Number(c.amount).toLocaleString("ko-KR")}원</div><div className="muted">{formatDate(c.created_at)}</div>{c.paid_at&&<div className="muted">상환일 {formatDate(c.paid_at)}</div>}{c.status==="unpaid"&&<div className="row"><button className="small-btn" onClick={()=>{setEditingCredit(c.id);setCreditMemo(c.description);setCreditAmount(String(c.amount));}}>수정</button><button className="small-btn" disabled={busy||ledgerError} onClick={()=>markPaid(c)}>결제 완료 처리</button></div>}</>}</article>})}
 <div className="notice">외상 내역은 학생과 관리자만 확인할 수 있습니다. 결제 완료 처리는 관리자 계정에서만 가능합니다.</div>
 {msg&&<p className={msg.includes("실패")||msg.includes("못")?"error":"success"}>{msg}</p>}
 <div className="notice">입고 등록은 재고를 더하고 입고 이력을 남깁니다. 잔여 수량 저장은 직접 센 수량으로 현재 재고를 덮어씁니다.</div><section id="reports">
 <h2 className="section-title">투표 결과</h2>
 <button className="small-btn" onClick={()=>{void loadReports();void load();}}>새로고침</button>
 {reportsError&&<p role="alert">일부 운영 내역을 불러오지 못했습니다.</p>}
 {!demand.length&&!reportsError&&<p>아직 투표 응답이 없습니다.</p>}
 {demand.map(item=><article className="admin-card" key={item.name}><b>{item.name}</b>
 <p>선호 {item.favorites}명 · 구매 희망 {item.willing}명 · 가격에 따라 {item.conditional}명</p>
 <p>구매 희망 수량 {item.quantity??0}개</p>
 <details><summary>투표한 학생 보기</summary>
 {voteDetails.filter(v=>v.product_name===item.name).map(v=><div className="vote-detail" key={v.vote_id}>
 <b>{v.student_name||"학생 정보 없음"} ({v.login_id||"아이디 없음"})</b>
 <span>{v.purchase_intent==="yes"?"구매 희망":v.purchase_intent==="maybe"?"가격에 따라 구매":"응원만"} · {v.requested_quantity??0}개</span>
 <span className="muted">{formatDate(v.created_at)}</span>
 </div>)}</details></article>)}
 <h2 className="section-title">최근 신상품 요청</h2>
 {!suggestions.length&&!reportsError&&<p>아직 요청이 없습니다.</p>}
 {suggestions.map(item=><article className="admin-card" key={item.id}>
 <b>{item.name}</b><p>{item.student_profiles?.name||"학생 정보 없음"} ({item.student_profiles?.login_id||item.student_profiles?.student_number||"아이디 없음"})</p>
 <p className="muted">{formatDate(item.created_at)}</p></article>)}
 <h2 className="section-title">최근 입고 내역</h2>
 {!receipts.length&&!reportsError&&<p>아직 입고 기록이 없습니다.</p>}
 {receipts.map(item=><article className="admin-card" key={item.id}>
 {products.find(p=>p.id===item.product_id)?.name||"상품"} · {item.quantity}개 · {formatDate(item.created_at)}
 </article>)}
 </section>
 <div className="footer">홍익매점 관리자 전용</div></main>
}
