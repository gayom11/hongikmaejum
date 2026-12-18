"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDate, won } from "@/lib/format";
import {studentAuthAddress,STUDENT_ID_PATTERN,STUDENT_PASSWORD_MIN,STUDENT_PASSWORD_MAX_BYTES} from "@/lib/student-auth";
import { isConfigured, supabase } from "@/lib/supabase";
import NoticePopup, { resetNoticeSession } from "@/components/notice-popup";
import { loadSavedId, saveLoginId } from "@/lib/login-memory";

type Product={id:string;name:string;description:string|null;stock_count:number;low_stock_threshold:number;active:boolean;emoji:string|null;sort_order:number;price_won:number|null;restock_date:string|null};
type Student={user_id:string;login_id:string|null;student_number:string|null;name:string};
type Credit={id:string;description:string;amount:number;status:"unpaid"|"paid";created_at:string;paid_at:string|null;entered_by:string|null};

export default function Home(){
 const [products,setProducts]=useState<Product[]>([]);
 const [loading,setLoading]=useState(true);
 const [message,setMessage]=useState("");
 const [authLoading,setAuthLoading]=useState(true);
 const [profile,setProfile]=useState<Student|null>(null);
 const [loginId,setLoginId]=useState("");
 const [password,setPassword]=useState("");
 const [rememberId,setRememberId]=useState(false);
 const [signingUp,setSigningUp]=useState(false);
 const [accountBusy,setAccountBusy]=useState(false);
 const [accountMessage,setAccountMessage]=useState("");
 const [unregisteredSession,setUnregisteredSession]=useState(false);
 const [accountError,setAccountError]=useState(false);
 const [request,setRequest]=useState("");
 const [requestMessage,setRequestMessage]=useState("");
 const [requestBusy,setRequestBusy]=useState(false);
 const [creditError,setCreditError]=useState(false);
 const [studentName,setStudentName]=useState("");
 const [credits,setCredits]=useState<Credit[]>([]);
 const [creditMemo,setCreditMemo]=useState("");
 const [creditAmount,setCreditAmount]=useState("");
 const [creditBusy,setCreditBusy]=useState(false);
 const [editingCredit,setEditingCredit]=useState<string|null>(null);

 useEffect(()=>{const saved=loadSavedId("student");setLoginId(saved);setRememberId(Boolean(saved));loadProducts();checkStudent();},[]);
 async function loadProducts(){
  if(!supabase){setLoading(false);return;}
  const {data,error}=await supabase.from("products").select("id,name,description,stock_count,low_stock_threshold,active,emoji,sort_order,price_won,restock_date").eq("active",true).order("sort_order");
  if(error)setMessage("재고 정보를 불러오지 못했습니다.");else setProducts(data||[]);
  setLoading(false);
 }
 async function checkStudent(){
  if(!supabase){setAuthLoading(false);return;}
  setAuthLoading(true);
  setAccountError(false);
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError){setAccountError(true);setAuthLoading(false);return;}
  if(!session){setAuthLoading(false);return;}
  const {data,error}=await supabase.from("student_profiles")
   .select("user_id,login_id,student_number,name").eq("user_id",session.user.id).maybeSingle();
  if(error){setAccountError(true);setAuthLoading(false);return;}
  if(data){
   const ballot=await supabase.from("beta_ballots").select("student_id").eq("student_id",session.user.id).maybeSingle();
   if(ballot.error){setAccountError(true);setAuthLoading(false);return;}
   if(!ballot.data){window.location.replace("/survey");return;}
   setProfile(data);
   await loadCredits(data.user_id);
  }else{
   setUnregisteredSession(true);
  }
  setAuthLoading(false);
 }

 async function authenticateStudent(){
  if(!supabase||accountBusy)return;
  setAccountMessage("");
  const address=studentAuthAddress(loginId);
  if(!address){setAccountMessage("아이디는 영문, 숫자, 밑줄을 사용해 4~20자로 입력해 주세요.");return;}
  const name=studentName.trim();
  if(signingUp&&(name.length<2||name.length>20)){
   setAccountMessage("이름을 2~20자로 입력해 주세요.");return;
  }
  if(signingUp&&(password.length<STUDENT_PASSWORD_MIN||new TextEncoder().encode(password).length>STUDENT_PASSWORD_MAX_BYTES)){
   setAccountMessage("비밀번호는 8자 이상으로 입력해 주세요. 긴 비밀번호는 72바이트 이내로 설정해 주세요.");return;
  }
  setAccountBusy(true);
  try {
   if(signingUp){
    const result=await supabase.functions.invoke("hongik-register",{body:{id:loginId,password,name}});
    if(result.error){
     let code="";
     try { code=(await result.error.context?.json())?.code ?? ""; } catch { /* Network failure. */ }
     setAccountMessage(code==="duplicate_id"?"이미 사용 중인 아이디예요. 다른 아이디를 선택해 주세요."
       :code==="rate_limited"?"가입 요청이 많아요. 잠시 뒤 다시 시도해 주세요."
       :"가입하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
     return;
    }
   }
   const {data,error}=await supabase.auth.signInWithPassword({email:address,password});
   if(error){
    if(signingUp&&(error.code==="user_already_exists"||error.code==="email_exists")){
     setAccountMessage("이미 사용 중인 아이디예요. 다른 아이디를 선택해 주세요.");
    }else if(error.status===429){
     setAccountMessage("요청이 많아요. 잠시 뒤 다시 시도해 주세요.");
    }else{
     setAccountMessage(signingUp?"가입하지 못했어요. 잠시 뒤 다시 시도해 주세요.":"아이디와 비밀번호를 확인하고 다시 시도해 주세요.");
    }
   }else if(!data.session){
    setAccountMessage("가입이 완료되지 않았어요. 매점에 가입 설정을 확인해 달라고 알려 주세요.");
   }else{
    if(data.user){resetNoticeSession(data.user.id);}
    saveLoginId("student",loginId.trim().toLowerCase(),rememberId);
    window.location.replace("/");
   }
  }catch{
   setAccountMessage("연결을 확인하고 잠시 뒤 다시 시도해 주세요.");
  }finally{
   setAccountBusy(false);
  }
 }

 async function loadCredits(studentId:string){
  if(!supabase)return;
  const {data,error}=await supabase.from("credit_records")
   .select("id,description,amount,status,created_at,paid_at,entered_by")
   .eq("student_id",studentId).order("created_at",{ascending:false});
  setCreditError(Boolean(error));
  if(data)setCredits(data);
 }

 async function submitRequest(){
  if(!supabase || requestBusy)return;
  setRequestBusy(true);
  const {error}=await supabase.from("product_requests").insert({name:request.trim()});
  setRequestBusy(false);
  setRequestMessage(error ? (error.code==="23505" ? "이미 요청한 상품이에요." : "상품 요청을 저장하지 못했어요.") : "상품 요청을 보냈어요.");
  if(!error)setRequest("");
 }

 async function signOut(){
  if(!supabase)return;
  const {error}=await supabase.auth.signOut({scope:"local"});
  if(error){setAccountMessage("로그아웃하지 못했어요. 다시 시도해 주세요.");setMessage("로그아웃하지 못했어요. 다시 시도해 주세요.");return;}
  window.location.replace("/");
 }

 async function saveCreditEdit(c:Credit){
  if(!supabase||!profile)return;const amount=Number(creditAmount);if(!creditMemo.trim()||!Number.isInteger(amount)||amount<=0){setMessage("외상 내용과 금액을 정확히 입력해 주세요.");return;}
  setCreditBusy(true);const {data,error}=await supabase.from("credit_records").update({description:creditMemo.trim(),amount}).eq("id",c.id).eq("student_id",profile.user_id).eq("status","unpaid").select("id").maybeSingle();setCreditBusy(false);
  if(error||!data)setMessage("수정하지 못했습니다. 이미 결제됐거나 권한을 확인해 주세요.");else{setMessage("외상 내역을 수정했습니다.");setEditingCredit(null);setCreditMemo("");setCreditAmount("");await loadCredits(profile.user_id);}
 }
 async function addCredit(){
  if(!supabase||!profile)return;
  const amount=Number(creditAmount);
  if(!creditMemo.trim()||!Number.isInteger(amount)||amount<=0){setMessage("외상 내용과 1원 이상의 금액을 정확히 입력해 주세요.");return;}
  setCreditBusy(true);setMessage("");
  const {error}=await supabase.from("credit_records").insert({student_id:profile.user_id,description:creditMemo.trim(),amount});
  setCreditBusy(false);
  if(error)setMessage("외상 기록을 저장하지 못했습니다. 다시 시도해 주세요.");
  else{setCreditMemo("");setCreditAmount("");setMessage("외상 기록을 저장했습니다.");loadCredits(profile.user_id);}
 }
 const status=(p:Product)=>p.stock_count<=0?["품절","out"]:p.stock_count<=p.low_stock_threshold?["품절 임박","low"]:["판매 중",""];
 const unpaidTotal=credits.filter(c=>c.status==="unpaid").reduce((sum,c)=>sum+Number(c.amount),0);

 if(isConfigured&&authLoading)return <main className="wrap"><p>학생 정보를 확인하는 중...</p></main>;
 if(accountError)return <main className="wrap"><h1>홍익매점 학생용</h1><p role="alert">학생 정보를 불러오지 못했어요.</p><button className="btn" onClick={checkStudent}>다시 확인</button></main>;
 if(isConfigured&&!profile)return <main className="wrap">
  <header className="brand">🍦 홍익매점 학생용</header>
  <section className="hero">
    <h1>{signingUp?"학생 회원가입":"학생 로그인"}</h1>
    <p>{signingUp?"가입 후 아이스크림 투표에 참여해 주세요.":"아이디와 비밀번호로 접속해 주세요."}</p>
  </section>
  {unregisteredSession ? <div className="notice">
    <p>현재 로그인한 계정에는 학생 기록이 없어요.</p>
    <button className="btn" onClick={signOut}>다른 계정으로 시작하기</button>
  </div> : <form className="admin-card" onSubmit={e=>{e.preventDefault();void authenticateStudent();}}>
    {signingUp&&<label className="label">이름
      <input required className="field" minLength={2} maxLength={20} autoComplete="name" value={studentName} onChange={e=>setStudentName(e.target.value)}/>
    </label>}
    <label className="label">아이디
      <input required className="field" autoComplete="username" autoCapitalize="none" spellCheck={false}
        pattern={STUDENT_ID_PATTERN} value={loginId} onChange={e=>setLoginId(e.target.value)}
        aria-describedby={signingUp?"student-id-hint":undefined}/>
    </label>
    {signingUp&&<div id="student-id-hint">
      <p className="signup-id-warning">외상 기능의 원활한 사용을 위해 아이디는 학번과 이름이 보일 수 있도록 만들어 주세요.</p>
      <p className="muted">예: 10101_honggildong (이름은 영문으로). 영문, 숫자, 밑줄 4~20자. 영문 대소문자는 구분하지 않아요.</p>
    </div>}
    <label className="label">비밀번호
      <input required className="field" type="password" autoComplete={signingUp?"new-password":"current-password"}
        minLength={signingUp?STUDENT_PASSWORD_MIN:undefined} value={password} onChange={e=>setPassword(e.target.value)}/>
    </label>
    {signingUp&&<p className="muted">비밀번호는 8자 이상으로 설정해 주세요.</p>}
    <label className="remember-id"><input type="checkbox" checked={rememberId} onChange={e=>{setRememberId(e.target.checked);if(!e.target.checked)saveLoginId("student","",false);}}/> 아이디 저장</label>
    <button className="btn" disabled={accountBusy}>{accountBusy?"처리 중…":signingUp?"가입하고 투표하기":"로그인"}</button>
    <button type="button" className="btn secondary" disabled={accountBusy} onClick={()=>{
      setSigningUp(value=>!value);setPassword("");setAccountMessage("");
    }}>{signingUp?"로그인으로 돌아가기":"학생 회원가입"}</button>
  </form>}
  {accountMessage&&<p role="alert" className="error">{accountMessage}</p>}
 </main>;

 return <main className="wrap">{profile&&<NoticePopup userId={profile.user_id}/>}<header><div className="brand">🍦 홍익매점 학생용</div>{profile&&<button className="small-btn" onClick={signOut}>로그아웃</button>}</header>
 <section className="hero"><small>홍익매점</small><h1>{profile?`${profile.name} 학생, 환영해요!`:"오늘 먹고 싶은 아이스크림을 찾아보세요!"}</h1><p>{profile ? "학생 아이디 " + (profile.login_id || profile.student_number || "기존 계정") : "매점 상품과 재고를 확인해 보세요."}</p></section>
 <nav className="tabs"><Link className="active" href="/">재고 확인</Link><Link href="/survey">수요조사</Link><a href="#credit">외상 기록장</a></nav>
 <div className="section-title">매점 상품</div>
 {!isConfigured&&<div className="notice">미리보기 화면입니다. 실제 재고와 학생 계정을 연결하려면 Supabase 설정이 필요합니다.</div>}
 {loading?<p className="muted">재고 정보를 불러오는 중...</p>:!isConfigured?<div className="grid">{["메로나","월드콘","빵빠레","설레임","스크류바","누가바"].map((n,i)=><article className="product" key={n}><div className="emoji">{["🍈","🍦","🍨","🥤","🍓","🍫"][i]}</div><h3>{n}</h3><div className="muted">실제 재고 연결 대기</div><span className="status low">재고 확인 준비 중</span></article>)}</div>:products.length===0?<p className="muted">등록된 상품이 아직 없습니다.</p>:<div className="grid">{products.map(p=><article className="product" key={p.id}><div className="emoji">{p.emoji||"🍦"}</div><h3>{p.name}</h3><div className="muted">{p.description}</div><div className="stock">{p.price_won===null?"가격 확인 중":won(p.price_won)}</div>
 <div className="muted">현재 재고 {p.stock_count}개</div>
 {p.restock_date&&<div className="muted">재입고 예정 {formatDate(p.restock_date+"T00:00:00+09:00")}</div>}<span className={`status ${status(p)[1]}`}>{status(p)[0]}</span></article>)}</div>}
 {message&&<p className="error">{message}</p>}
 {profile&&<form className="admin-card" onSubmit={e=>{e.preventDefault();void submitRequest();}}>
 <label className="label">매점에 원하는 신상품
 <input required className="field" minLength={2} maxLength={60} value={request} onChange={e=>setRequest(e.target.value)} placeholder="상품 이름"/></label>
 <button className="btn" disabled={requestBusy}>신상품 요청 보내기</button>
 {requestMessage&&<p role="status">{requestMessage}</p>}
 </form>}
 <section id="credit"><div className="section-title">나의 외상 기록장</div><div className="notice">매점에서 외상으로 구매한 내역을 기록해 주세요. 관리자가 확인한 뒤 결제 완료로 표시합니다. 현재 미결제 합계 <b>{creditError?"확인할 수 없음":won(unpaidTotal)}</b></div>
 <section className="admin-card"><label className="label">외상 내용</label><input className="field" value={creditMemo} onChange={e=>setCreditMemo(e.target.value)} placeholder="예: 아이스크림 2개"/><label className="label">금액(원)</label><input className="field" type="number" min="1" inputMode="numeric" value={creditAmount} onChange={e=>setCreditAmount(e.target.value)} placeholder="예: 3000"/><button className="btn" disabled={creditBusy||editingCredit!==null||!isConfigured} onClick={addCredit}>외상 내역 추가</button></section>
 {creditError?<p role="alert">외상 내역을 불러오지 못했어요. 화면을 새로고침해 주세요.</p>:credits.length===0?<p className="muted">아직 등록된 외상 내역이 없습니다.</p>:credits.map(c=><article className="admin-card" key={c.id}><div className="row"><b>{c.description}</b><span className={`status ${c.status==="paid"?"":"low"}`}>{c.status==="paid"?"결제 완료":"미결제"}</span></div><div className="stock">{Number(c.amount).toLocaleString("ko-KR")}원</div><div className="muted">{formatDate(c.created_at)}</div>{c.paid_at&&<div className="muted">상환일 {formatDate(c.paid_at)}</div>}{c.status==="unpaid"&&c.entered_by===profile?.user_id&&<>{editingCredit===c.id?<><label className="label">내용 수정</label><input className="field" value={creditMemo} onChange={e=>setCreditMemo(e.target.value)}/><label className="label">금액 수정</label><input className="field" type="number" min="1" value={creditAmount} onChange={e=>setCreditAmount(e.target.value)}/><div className="row"><button className="small-btn" disabled={creditBusy} onClick={()=>saveCreditEdit(c)}>수정 저장</button><button className="small-btn" onClick={()=>{setEditingCredit(null);setCreditMemo("");setCreditAmount("");}}>취소</button></div></>:<button className="btn secondary" onClick={()=>{setEditingCredit(c.id);setCreditMemo(c.description);setCreditAmount(String(c.amount));}}>내역 수정</button>}</>}</article>)}
 </section>
 <div className="notice">재고는 매점 관리자가 마지막으로 직접 확인해 등록한 정보입니다. 구매 전 실제 매점에서 확인해 주세요.</div>
 <div className="footer">홍익매점 · 학생과 매점을 연결하는 수요 기반 서비스</div></main>
}
