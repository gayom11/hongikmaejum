
import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "홍익매점 학생용", description: "학생 수요와 매점 재고를 연결하는 홍익매점 서비스" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="ko"><body>{children}</body></html>;
}
