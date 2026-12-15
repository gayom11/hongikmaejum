"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

const entrances = [
  { name: "홍익매점 학생용", path: "/" },
  { name: "홍익매점 관리자용", path: "/admin" },
];

export default function QrPage() {
  const [codes, setCodes] = useState<{ name: string; url: string; image: string }[]>([]);
  const [message, setMessage] = useState("QR을 만드는 중…");

  useEffect(() => {
    async function generate() {
      try {
        const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin);
        if (origin.protocol !== "https:") {
          setMessage("배포된 HTTPS 주소에서 이 페이지를 열면 스마트폰용 QR이 표시됩니다.");
          return;
        }
        setCodes(await Promise.all(entrances.map(async ({ name, path }) => {
          const url = new URL(path, origin).href;
          const image = await QRCode.toDataURL(url, { width: 360, margin: 4, errorCorrectionLevel: "M" });
          return { name, url, image };
        })));
        setMessage("");
      } catch {
        setMessage("QR을 만들지 못했습니다. 배포 주소를 확인해 주세요.");
      }
    }
    void generate();
  }, []);

  return <main className="wrap">
    <h1>홍익매점 QR</h1>
    {message && <p role="status">{message}</p>}
    <div className="qr-grid">{codes.map(code => <section className="admin-card qr-card" key={code.name}>
      <h2>{code.name}</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={code.image} width={360} height={360} alt={code.name + " QR 코드"} />
      <p><a href={code.url}>{code.url}</a></p>
      <a className="small-btn no-print" href={code.image} download={code.name + ".png"}>QR 이미지 저장</a>
    </section>)}</div>
    {codes.length > 0 && <button className="btn no-print" onClick={() => window.print()}>QR 인쇄</button>}
  </main>;
}
