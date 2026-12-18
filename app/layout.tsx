import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "네이버 뉴스 언론사별 랭킹",
  description: "네이버 뉴스 83개 언론사 많이 본 뉴스 1~10위 대시보드",
  robots: { index: false, follow: false }, // 내부용 — 검색엔진 노출 안 함
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
