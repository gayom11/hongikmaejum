"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { formatDate } from "@/lib/format";

type Notice = { id: string; title: string; body: string; created_at: string };

function koreanDay() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function key(userId: string, noticeId: string) {
  return "hongik-notice:" + userId + ":" + noticeId;
}

export function resetNoticeSession(userId: string) {
  try {
    const prefix = "hongik-notice:" + userId + ":";
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const name = sessionStorage.key(index);
      if (name?.startsWith(prefix)) sessionStorage.removeItem(name);
    }
  } catch {
    // Browser storage may be unavailable.
  }
}

export default function NoticePopup({ userId }: { userId: string }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void supabase.from("notices").select("id,title,body,created_at")
      .eq("active", true).order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const visible = data.filter(notice => {
          try {
            const storageKey = key(userId, notice.id);
            return sessionStorage.getItem(storageKey) !== "closed" &&
              localStorage.getItem(storageKey) !== koreanDay();
          } catch {
            return true;
          }
        });
        setNotices(visible);
      });
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    if (notices.length && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [notices]);

  function close(hideToday: boolean) {
    for (const notice of notices) {
      try {
        const storageKey = key(userId, notice.id);
        if (hideToday) localStorage.setItem(storageKey, koreanDay());
        else sessionStorage.setItem(storageKey, "closed");
      } catch {
        // Closing still works without browser storage.
      }
    }
    dialog.current?.close();
    setNotices([]);
  }

  if (!notices.length) return null;
  return <dialog ref={dialog} className="notice-dialog" aria-labelledby="notice-popup-title"
    onCancel={event => { event.preventDefault(); close(false); }}>
    <div className="row notice-dialog-header">
      <h2 id="notice-popup-title">📢 매점 공지사항</h2>
      <button type="button" className="small-btn notice-close" aria-label="공지사항 닫기" onClick={() => close(false)}>×</button>
    </div>
    {notices.map(notice => <article key={notice.id} className="notice-popup-item">
      <h3>{notice.title}</h3>
      <p className="muted">{formatDate(notice.created_at)}</p>
      <p className="notice-body">{notice.body}</p>
    </article>)}
    <button type="button" className="btn secondary" onClick={() => close(true)}>오늘 하루 동안 보지 않기</button>
  </dialog>;
}
