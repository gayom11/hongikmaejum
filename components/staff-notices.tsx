"use client";

import { useEffect, useState } from "react";
import { adminSupabase as supabase } from "@/lib/supabase";
import { formatDate } from "@/lib/format";

type Notice = { id: string; title: string; body: string; active: boolean; created_at: string };

export default function StaffNotices() {
  const [items, setItems] = useState<Notice[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!supabase) return;
    const { data, error } = await supabase.from("notices")
      .select("id,title,body,active,created_at").order("created_at", { ascending: false });
    if (error) setMessage("공지사항을 불러오지 못했습니다.");
    else setItems(data ?? []);
  }

  useEffect(() => { void load(); }, []);

  async function publish() {
    if (!supabase || busy || !title.trim() || !body.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("notices").insert({ title: title.trim(), body: body.trim() });
    setBusy(false);
    if (error) return setMessage("공지사항을 게시하지 못했습니다.");
    setTitle("");
    setBody("");
    setMessage("공지사항을 게시했습니다.");
    await load();
  }

  async function changeVisibility(notice: Notice) {
    if (!supabase || busy) return;
    setBusy(true);
    const { data, error } = await supabase.from("notices").update({ active: !notice.active })
      .eq("id", notice.id).select("id").maybeSingle();
    setBusy(false);
    setMessage(error || !data ? "공지사항 상태를 변경하지 못했습니다." : "공지사항 상태를 변경했습니다.");
    await load();
  }

  return <section id="notices">
    <h2 className="section-title">공지사항 관리</h2>
    <form className="admin-card" onSubmit={event => { event.preventDefault(); void publish(); }}>
      <label className="label">공지 제목<input className="field" value={title} required maxLength={100} onChange={event => setTitle(event.target.value)} /></label>
      <label className="label">공지 내용<textarea className="field notice-textarea" value={body} required maxLength={2000} rows={4} onChange={event => setBody(event.target.value)} /></label>
      <button className="btn" disabled={busy}>공지사항 게시</button>
    </form>
    {message && <p role="status">{message}</p>}
    {items.map(notice => <article className="admin-card" key={notice.id}>
      <div className="row"><b>{notice.title}</b><span className="pill">{notice.active ? "게시 중" : "숨김"}</span></div>
      <p className="muted">{formatDate(notice.created_at)}</p>
      <p className="notice-body">{notice.body}</p>
      <button className="small-btn" disabled={busy} onClick={() => changeVisibility(notice)}>{notice.active ? "공지 내리기" : "다시 게시"}</button>
    </article>)}
  </section>;
}
