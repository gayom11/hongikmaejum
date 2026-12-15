import type { Metadata } from "next";
export const metadata: Metadata = { title: "홍익매점 관리자용", robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
