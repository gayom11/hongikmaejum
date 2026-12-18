"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import NoticePopup from "@/components/notice-popup";

type Product = { id: string; name: string; emoji: string | null };
type Choice = { product_id: string; purchase_intent: string; quantity: number };

export default function Survey() {
  const [state, setState] = useState<"loading" | "register" | "ready" | "done" | "error">("loading");
  const [items, setItems] = useState<Product[]>([]);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    if (!supabase) return setState("error");
    setState("loading");
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return setState("register");
    const { data: profile, error } = await supabase.from("student_profiles")
      .select("user_id").eq("user_id", session.user.id).maybeSingle();
    if (error) return setState("error");
    if (!profile) return setState("register");
    setStudentId(profile.user_id);
    const [ballot, products] = await Promise.all([
      supabase.from("beta_ballots").select("student_id").eq("student_id", session.user.id).maybeSingle(),
      supabase.from("products").select("id,name,emoji").eq("active", true).eq("is_ice_cream", true).order("sort_order"),
    ]);
    if (ballot.data) return setState("done");
    if (ballot.error || products.error) return setState("error");
    setItems(products.data);
    setState("ready");
  }

  useEffect(() => { void load(); }, []);

  function toggle(productId: string) {
    setChoices(current => current.some(choice => choice.product_id === productId)
      ? current.filter(choice => choice.product_id !== productId)
      : [...current, { product_id: productId, purchase_intent: "yes", quantity: 1 }]);
  }

  function edit(productId: string, patch: Partial<Choice>) {
    setChoices(current => current.map(choice => choice.product_id === productId ? { ...choice, ...patch } : choice));
  }

  async function submit() {
    if (!supabase || !choices.length || busy) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.rpc("submit_beta_vote", { p_choices: choices });
    setBusy(false);
    if (error) {
      setMessage("투표를 저장하지 못했어요. 상품과 연결 상태를 확인해 주세요. 계속 실패하면 매점에 알려 주세요.");
      return;
    }
    window.location.replace("/");
  }

  return <main className="wrap">
    {studentId && <NoticePopup userId={studentId} />}
    <header className="brand">🍦 홍익매점 학생용</header>
    <section className="hero"><h1>아이스크림 투표</h1><p>첫 투표를 완료하면 재고와 내 외상 기록을 이용할 수 있어요.</p></section>
    {state === "loading" && <p role="status">투표 정보를 확인하는 중…</p>}
    {state === "register" && <Link href="/">학생 로그인 또는 등록하기</Link>}
    {state === "done" && <div className="notice">이미 투표를 완료했어요. <Link href="/">학생 화면으로 이동</Link></div>}
    {state === "error" && <div role="alert" className="notice">
      <p>투표 정보를 불러오지 못했어요.</p><button className="small-btn" onClick={load}>다시 불러오기</button>
    </div>}
    {state === "ready" && (items.length === 0 ? <div className="notice">투표할 상품이 없어요. 매점에 알려 주세요.</div> :
      <form onSubmit={event => { event.preventDefault(); void submit(); }}>
        <p>다음에 먹고 싶은 아이스크림을 1~3개 골라 주세요.</p>
        <div className="grid">{items.map(item => {
          const choice = choices.find(entry => entry.product_id === item.id);
          return <div key={item.id} className="product">
            <button type="button" className="vote-option" aria-pressed={Boolean(choice)}
              disabled={busy || (!choice && choices.length >= 3)} onClick={() => toggle(item.id)}>
              <span className="emoji" aria-hidden="true">{item.emoji || "🍦"}</span>
              <strong>{item.name}</strong><span>{choice ? "선택됨" : "선택하기"}</span>
            </button>
            {choice && <>
              <label className="label">구매 의향
                <select className="field" value={choice.purchase_intent} disabled={busy}
                  onChange={event => edit(item.id, { purchase_intent: event.target.value })}>
                  <option value="yes">구매하고 싶어요</option>
                  <option value="maybe">가격을 보고 결정할래요</option>
                  <option value="no">응원만 할게요</option>
                </select>
              </label>
              {choice.purchase_intent !== "no" && <label className="label">희망 수량
                <input className="field" type="number" required min="1" max="20" value={choice.quantity || ""}
                  disabled={busy} onChange={event => edit(item.id, { quantity: Number(event.target.value) })}/>
              </label>}
            </>}
          </div>;
        })}</div>
        <button className="btn" disabled={!choices.length || busy}>
          {busy ? "저장 중…" : "투표 제출하기 (" + choices.length + "/3)"}
        </button>
        {message && <p role="alert" className="error">{message}</p>}
      </form>)}
  </main>;
}
