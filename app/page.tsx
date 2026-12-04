"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { RankingResponse, PressRanking } from "@/lib/naver";
import { CATEGORIES, categoryOf, type Category } from "@/lib/pressCategories";
import { isOver1M, subscriberLabel, SUBSCRIBER_BASE_DATE } from "@/lib/subscribers";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Home() {
  const [data, setData] = useState<RankingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "전체">("전체");
  const [onlyOver1M, setOnlyOver1M] = useState(true); // 기본값: 구독자 100만 이상만

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const url = force ? `/api/ranking?refresh=1&t=${Date.now()}` : "/api/ranking";
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "불러오기 실패");
      setData(json);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 1차 필터: 구독자 100만 이상
  const base = useMemo(
    () => (data ? data.presses.filter((p) => !onlyOver1M || isOver1M(p.pressName)) : []),
    [data, onlyOver1M]
  );

  const presses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...base]
      .sort((a, b) => a.pressName.localeCompare(b.pressName, "ko"))
      .filter((p) => category === "전체" || categoryOf(p.pressCode) === category)
      .filter((p) => !q || p.pressName.toLowerCase().includes(q));
  }, [base, query, category]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { 전체: base.length };
    base.forEach((p) => {
      const k = categoryOf(p.pressCode);
      c[k] = (c[k] ?? 0) + 1;
    });
    return c;
  }, [base]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 상단 바 */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold tracking-tight">네이버 뉴스 언론사별 랭킹</h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {data ? (
                  <>
                    집계 기준 {data.aggregatedLabel ?? fmt(data.aggregatedAt)} · 마지막 업데이트{" "}
                    <span className="font-medium text-slate-700">{fmt(data.fetchedAt)}</span> · 언론사{" "}
                    {onlyOver1M ? `${base.length}곳 (구독자 100만+, ${SUBSCRIBER_BASE_DATE} 기준)` : `${data.pressCount}곳`}
                  </>
                ) : (
                  "많이 본 뉴스 1~10위"
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={onlyOver1M}
                  onChange={(e) => setOnlyOver1M(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                구독자 100만+
              </label>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="언론사 검색"
                className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
              <button
                onClick={() => load(true)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <svg
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {loading ? "불러오는 중" : "새로고침"}
              </button>
            </div>
          </div>

          {/* 카테고리 필터 */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(["전체", ...CATEGORIES] as const).map((c) =>
              c !== "전체" && !counts[c] ? null : (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    category === c ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {c} <span className="opacity-60">{counts[c] ?? 0}</span>
                </button>
              )
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            불러오지 못했습니다: {error}
          </div>
        )}

        {!data && loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-96 animate-pulse rounded-xl bg-white shadow-sm" />
            ))}
          </div>
        ) : presses.length === 0 && data ? (
          <p className="py-20 text-center text-sm text-slate-500">조건에 맞는 언론사가 없습니다.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {presses.map((p) => (
              <PressCard key={p.pressCode} press={p} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function PressCard({ press }: { press: PressRanking }) {
  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
        {press.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={press.logo} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded object-contain" />
        ) : (
          <div className="h-7 w-7 rounded bg-slate-100" />
        )}
        <h2 className="truncate font-semibold">{press.pressName}</h2>
        <span className="ml-auto flex shrink-0 gap-1">
          {subscriberLabel(press.pressName) && (
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
              구독 {subscriberLabel(press.pressName)}
            </span>
          )}
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">{categoryOf(press.pressCode)}</span>
        </span>
      </div>

      <ol className="flex-1 divide-y divide-slate-50 px-2 py-1">
        {press.articles.map((a) => (
          <li key={a.url}>
            <a
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start gap-2.5 rounded-md px-2 py-2 hover:bg-slate-50"
            >
              <span
                className={`w-5 shrink-0 text-right text-sm font-bold tabular-nums ${
                  a.rank <= 3 ? "text-emerald-600" : "text-slate-400"
                }`}
              >
                {a.rank}
              </span>
              <span className="line-clamp-2 text-sm leading-snug text-slate-700 group-hover:text-slate-950 group-hover:underline">
                {a.title}
              </span>
            </a>
          </li>
        ))}
      </ol>

      {press.source === "main" && (
        <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-amber-600">
          언론사 페이지 수집 실패 — 통합 랭킹 기준 {press.articles.length}위까지 표시
        </p>
      )}
    </section>
  );
}
