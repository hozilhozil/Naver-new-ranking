"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Article, PressRanking, RankingResponse } from "@/lib/naver";
import type { TopicItem } from "@/lib/archiveFormat";
import { CATEGORIES, categoryOf, type Category } from "@/lib/pressCategories";
import { isOver1M, subscriberLabel, SUBSCRIBER_BASE_DATE } from "@/lib/subscribers";
import { TOPICS, matchTopic, type TopicId } from "@/lib/topics";
import { topKeywords } from "@/lib/keywords";

type View = "live" | "day" | "range";
type Grouping = "week" | "month" | "day" | "press";

const ARCHIVE_START = "2024-01-01";
const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

/* ---------------- 날짜 유틸 (한국시간) ---------------- */
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** 그 주 월요일 */
const weekStart = (date: string) => addDays(date, -((dow(date) + 6) % 7));
const short = (date: string) => `${date.slice(5, 7)}.${date.slice(8, 10)}`;
const fmtIso = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 월요일 시작 주를 '2025년 3월 2주차' 형식으로 (그 주 목요일이 속한 달 기준) */
function weekLabel(monday: string) {
  const thu = addDays(monday, 3);
  const y = +thu.slice(0, 4);
  const m = +thu.slice(5, 7);
  const firstOfMonth = `${thu.slice(0, 7)}-01`;
  let firstThu = firstOfMonth;
  while (dow(firstThu) !== 4) firstThu = addDays(firstThu, 1);
  const n = Math.floor((Date.parse(thu) - Date.parse(firstThu)) / (7 * 86400_000)) + 1;
  return `${y}년 ${m}월 ${n}주차 (${short(monday)}~${short(addDays(monday, 6))})`;
}

/* ---------------- 공통 fetch ---------------- */
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`서버 응답 오류 (HTTP ${res.status}) — Vercel Logs에서 확인하세요`);
  }
  if (!res.ok) throw new Error((json as { message?: string }).message ?? "불러오기 실패");
  return json as T;
}

export default function Home() {
  /* 보기 방식 */
  const [view, setView] = useState<View>("live");
  const [topic, setTopic] = useState<TopicId | "all">("all");

  /* 필터 */
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "전체">("전체");
  const [onlyOver1M, setOnlyOver1M] = useState(true);

  /* 아카이브 날짜 범위 */
  const [archive, setArchive] = useState<{ first: string | null; last: string | null; dates: string[] } | null>(null);
  const [day, setDay] = useState<string>("");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [grouping, setGrouping] = useState<Grouping>("week");

  /* 데이터 */
  const [ranking, setRanking] = useState<RankingResponse | null>(null);
  const [items, setItems] = useState<TopicItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 저장된 날짜 범위 불러오기
  useEffect(() => {
    getJson<{ dates: string[]; first: string | null; last: string | null }>("/api/archive/dates")
      .then((a) => {
        setArchive(a);
        const last = a.last ?? addDays(kstToday(), -1);
        setDay(last);
        setTo(last);
        setFrom(addDays(last, -29));
      })
      .catch(() => setArchive({ first: null, last: null, dates: [] }));
  }, []);

  const loadLive = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      setRanking(await getJson<RankingResponse>(force ? `/api/ranking?refresh=1&t=${Date.now()}` : "/api/ranking"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDay = useCallback(async (d: string) => {
    setLoading(true);
    setError(null);
    setRanking(null);
    try {
      setRanking(await getJson<RankingResponse>(`/api/archive/day?date=${d}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRange = useCallback(async (t: TopicId, f: string, e: string) => {
    setLoading(true);
    setError(null);
    try {
      const r = await getJson<{ items: TopicItem[] }>(`/api/archive/topic?topic=${t}&from=${f}&to=${e}`);
      setItems(r.items);
    } catch (err) {
      setError((err as Error).message);
      setItems(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // 보기 방식·날짜가 바뀌면 데이터 다시 불러오기
  useEffect(() => {
    if (view === "live") loadLive();
  }, [view, loadLive]);
  useEffect(() => {
    if (view === "day" && day) loadDay(day);
  }, [view, day, loadDay]);
  useEffect(() => {
    if (view === "range" && from && to && from <= to) loadRange(topic === "all" ? "fashion" : topic, from, to);
  }, [view, topic, from, to, loadRange]);

  // 기간별 보기는 주제가 필수 (전체 기사는 양이 너무 많음)
  useEffect(() => {
    if (view === "range" && topic === "all") setTopic("fashion");
  }, [view, topic]);

  /* ---------- 카드 보기(실시간·날짜별) 필터 ---------- */
  const q = query.trim().toLowerCase();
  const pressPass = useCallback(
    (name: string, code: string) =>
      (!onlyOver1M || isOver1M(name)) && (category === "전체" || categoryOf(code) === category),
    [onlyOver1M, category]
  );

  const basePresses = useMemo(
    () => (ranking ? ranking.presses.filter((p) => !onlyOver1M || isOver1M(p.pressName)) : []),
    [ranking, onlyOver1M]
  );

  const cards = useMemo(() => {
    return [...basePresses]
      .filter((p) => category === "전체" || categoryOf(p.pressCode) === category)
      .map((p) => {
        const nameHit = q && p.pressName.toLowerCase().includes(q);
        const articles = p.articles.filter(
          (a) =>
            (topic === "all" || matchTopic(a.title, topic)) && (!q || nameHit || a.title.toLowerCase().includes(q))
        );
        return { ...p, articles };
      })
      .filter((p) => p.articles.length > 0)
      .sort((a, b) => a.pressName.localeCompare(b.pressName, "ko"));
  }, [basePresses, category, q, topic]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { 전체: basePresses.length };
    basePresses.forEach((p) => {
      const k = categoryOf(p.pressCode);
      c[k] = (c[k] ?? 0) + 1;
    });
    return c;
  }, [basePresses]);

  /* ---------- 기간별 보기 필터·그룹 ---------- */
  const rangeItems = useMemo(
    () =>
      (items ?? []).filter(
        (it) =>
          pressPass(it.pressName, it.pressCode) &&
          (!q || it.pressName.toLowerCase().includes(q) || it.title.toLowerCase().includes(q))
      ),
    [items, pressPass, q]
  );

  const groups = useMemo(() => {
    const map = new Map<string, { label: string; items: TopicItem[] }>();
    for (const it of rangeItems) {
      let key: string;
      let label: string;
      if (grouping === "week") {
        key = weekStart(it.date);
        label = weekLabel(key);
      } else if (grouping === "month") {
        key = it.date.slice(0, 7);
        label = `${key.slice(0, 4)}년 ${+key.slice(5, 7)}월`;
      } else if (grouping === "day") {
        key = it.date;
        label = `${it.date.replaceAll("-", ".")} (${WEEKDAY[dow(it.date)]})`;
      } else {
        key = it.pressName;
        label = it.pressName;
      }
      if (!map.has(key)) map.set(key, { label, items: [] });
      map.get(key)!.items.push(it);
    }
    const arr = [...map.entries()].map(([key, v]) => ({ key, ...v }));
    if (grouping === "press") arr.sort((a, b) => b.items.length - a.items.length);
    else arr.sort((a, b) => (a.key < b.key ? 1 : -1));
    return arr;
  }, [rangeItems, grouping]);

  // 지금 화면에 보이는 기사 제목 기준 키워드 순위
  // (검색어는 빼고 계산해서, 키워드를 눌러 검색해도 순위 목록은 그대로 유지)
  const keywords = useMemo(() => {
    const titles =
      view === "range"
        ? (items ?? []).filter((it) => pressPass(it.pressName, it.pressCode)).map((i) => i.title)
        : basePresses
            .filter((p) => category === "전체" || categoryOf(p.pressCode) === category)
            .flatMap((p) => p.articles.filter((a) => topic === "all" || matchTopic(a.title, topic)).map((a) => a.title));
    return { list: topKeywords(titles, 30), base: titles.length };
  }, [view, items, pressPass, basePresses, category, topic]);

  const rangePressCount = useMemo(() => new Set(rangeItems.map((i) => i.pressCode)).size, [rangeItems]);

  function downloadCsv() {
    const esc = (s: string | number) => `"${String(s).replaceAll('"', '""')}"`;
    const rows = [
      ["날짜", "요일", "주차", "언론사", "순위", "제목", "URL"],
      ...rangeItems.map((i) => [i.date, WEEKDAY[dow(i.date)], weekLabel(weekStart(i.date)), i.pressName, i.rank, i.title, i.url]),
    ];
    const csv = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `네이버랭킹_${topicLabel}_${from}_${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const topicLabel = topic === "all" ? "전체" : TOPICS.find((t) => t.id === topic)!.label;
  const archiveMin = archive?.first ?? ARCHIVE_START;
  const archiveMax = archive?.last ?? addDays(kstToday(), -1);
  const archiveEmpty = archive !== null && archive.dates.length === 0;

  function setPreset(p: "7" | "30" | "90" | "2024" | "2025" | "2026" | "all") {
    if (p === "7" || p === "30" || p === "90") {
      setTo(archiveMax);
      setFrom(addDays(archiveMax, -(+p - 1)));
    } else if (p === "all") {
      setFrom(archiveMin);
      setTo(archiveMax);
    } else {
      setFrom(`${p}-01-01` < archiveMin ? archiveMin : `${p}-01-01`);
      setTo(`${p}-12-31` > archiveMax ? archiveMax : `${p}-12-31`);
    }
  }

  /* ---------- 상단 상태 문구 ---------- */
  let status = "";
  if (view === "live" && ranking)
    status = `집계 기준 ${ranking.aggregatedLabel ?? fmtIso(ranking.aggregatedAt)} · 마지막 업데이트 ${fmtIso(ranking.fetchedAt)}`;
  if (view === "day" && ranking) status = `${day.replaceAll("-", ".")} (${WEEKDAY[dow(day)]}) 하루 랭킹`;
  if (view === "range") status = `${from.replaceAll("-", ".")} ~ ${to.replaceAll("-", ".")} · ${topicLabel} 기사`;
  if (archive?.last) status += ` · 아카이브 ${archiveMin.replaceAll("-", ".")}~${archiveMax.replaceAll("-", ".")} (${archive.dates.length}일)`;

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium transition ${
      active ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
    }`;
  const tab = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition ${
      active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
    }`;
  const dateInput =
    "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-[1600px] space-y-3 px-4 py-4 sm:px-6">
          {/* 1행: 제목 + 검색/옵션 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold tracking-tight">네이버 뉴스 언론사별 랭킹</h1>
              <p className="mt-0.5 text-xs text-slate-500">{status || "많이 본 뉴스 1~10위"}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex cursor-pointer select-none items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700">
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
                placeholder="언론사·제목 검색"
                className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
              {view === "live" && (
                <button
                  onClick={() => loadLive(true)}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <svg className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {loading ? "불러오는 중" : "새로고침"}
                </button>
              )}
              {view === "range" && (
                <button
                  onClick={downloadCsv}
                  disabled={!rangeItems.length}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  엑셀(CSV) 내려받기
                </button>
              )}
            </div>
          </div>

          {/* 2행: 보기 방식 + 날짜 선택 */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-lg bg-slate-100 p-1">
              <button className={tab(view === "live")} onClick={() => setView("live")}>오늘 실시간</button>
              <button className={tab(view === "day")} onClick={() => setView("day")}>날짜별</button>
              <button className={tab(view === "range")} onClick={() => setView("range")}>기간별</button>
            </div>

            {view === "day" && (
              <div className="flex items-center gap-1.5">
                <button className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={!day || day <= archiveMin} onClick={() => setDay(addDays(day, -1))}>◀</button>
                <input type="date" className={dateInput} value={day} min={archiveMin} max={archiveMax} onChange={(e) => e.target.value && setDay(e.target.value)} />
                <button className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={!day || day >= archiveMax} onClick={() => setDay(addDays(day, 1))}>▶</button>
              </div>
            )}

            {view === "range" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input type="date" className={dateInput} value={from} min={archiveMin} max={archiveMax} onChange={(e) => e.target.value && setFrom(e.target.value)} />
                <span className="text-slate-400">~</span>
                <input type="date" className={dateInput} value={to} min={archiveMin} max={archiveMax} onChange={(e) => e.target.value && setTo(e.target.value)} />
                {(
                  [["7", "최근 7일"], ["30", "최근 30일"], ["90", "최근 90일"], ["2024", "2024년"], ["2025", "2025년"], ["2026", "2026년"], ["all", "전체"]] as const
                ).map(([k, l]) => (
                  <button key={k} className={chip(false)} onClick={() => setPreset(k)}>{l}</button>
                ))}
              </div>
            )}
          </div>

          {/* 3행: 주제 + 언론사 카테고리 (+ 기간별 묶기) */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-400">주제</span>
              {view !== "range" && <button className={chip(topic === "all")} onClick={() => setTopic("all")}>전체</button>}
              {TOPICS.map((t) => (
                <button key={t.id} className={chip(topic === t.id)} onClick={() => setTopic(t.id)}>{t.label}</button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-400">언론사</span>
              {(["전체", ...CATEGORIES] as const).map((c) =>
                view !== "range" && c !== "전체" && !counts[c] ? null : (
                  <button key={c} onClick={() => setCategory(c)} className={chip(category === c)}>
                    {c} {view !== "range" && <span className="opacity-60">{counts[c] ?? 0}</span>}
                  </button>
                )
              )}
            </div>

            {view === "range" && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-400">묶기</span>
                {(
                  [["week", "주차별"], ["month", "월별"], ["day", "날짜별"], ["press", "언론사별"]] as const
                ).map(([k, l]) => (
                  <button key={k} className={chip(grouping === k)} onClick={() => setGrouping(k)}>{l}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1600px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
        {view !== "live" && archiveEmpty && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            아직 저장된 과거 랭킹이 없습니다. GitHub 저장소의 Actions 탭에서 &lsquo;랭킹 아카이브&rsquo;를 실행하면 2024년 1월 1일부터 채워집니다.
          </div>
        )}
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">불러오지 못했습니다: {error}</div>
        )}

        {view === "range" ? (
          <RangeView loading={loading} groups={groups} total={rangeItems.length} pressCount={rangePressCount} topicLabel={topicLabel} />
        ) : loading && !ranking ? (
          <SkeletonGrid />
        ) : ranking && cards.length === 0 ? (
          <p className="py-20 text-center text-sm text-slate-500">조건에 맞는 기사가 없습니다.</p>
        ) : (
          <>
            {topic !== "all" && ranking && (
              <p className="mb-3 text-sm text-slate-600">
                {topicLabel} 기사 <b>{cards.reduce((n, c) => n + c.articles.length, 0)}건</b> · 언론사 {cards.length}곳
                {onlyOver1M && <span className="text-slate-400"> (구독자 100만+, {SUBSCRIBER_BASE_DATE} 기준)</span>}
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {cards.map((p) => (
                <PressCard key={p.pressCode} press={p} />
              ))}
            </div>
          </>
        )}
        </div>

        <KeywordPanel
          list={keywords.list}
          base={keywords.base}
          active={q}
          onPick={(w) => setQuery((cur) => (cur.trim().toLowerCase() === w.toLowerCase() ? "" : w))}
        />
      </main>
    </div>
  );
}

/* ---------------- 기간별 목록 ---------------- */
function RangeView({
  loading,
  groups,
  total,
  pressCount,
  topicLabel,
}: {
  loading: boolean;
  groups: { key: string; label: string; items: TopicItem[] }[];
  total: number;
  pressCount: number;
  topicLabel: string;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (loading) return <p className="py-20 text-center text-sm text-slate-500">불러오는 중…</p>;
  if (!total) return <p className="py-20 text-center text-sm text-slate-500">이 기간에 해당하는 기사가 없습니다.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {topicLabel} 기사 <b>{total.toLocaleString()}건</b> · 언론사 {pressCount}곳 · {groups.length}개 묶음
      </p>
      {groups.map((g, gi) => {
        const isOpen = open[g.key] ?? gi < 3;
        return (
          <section key={g.key} className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <button
              className="flex w-full items-center justify-between px-4 py-3 text-left"
              onClick={() => setOpen((o) => ({ ...o, [g.key]: !isOpen }))}
            >
              <span className="font-semibold">{g.label}</span>
              <span className="flex items-center gap-2 text-sm text-slate-500">
                {g.items.length}건 <span className="text-xs">{isOpen ? "▲" : "▼"}</span>
              </span>
            </button>
            {isOpen && (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {g.items.map((it) => (
                  <li key={`${it.date}-${it.url}`}>
                    <a
                      href={it.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start gap-3 px-4 py-2.5 hover:bg-slate-50"
                    >
                      <span className="w-20 shrink-0 text-xs tabular-nums text-slate-400">
                        {it.date.slice(2).replaceAll("-", ".")} ({WEEKDAY[dow(it.date)]})
                      </span>
                      <span className="w-24 shrink-0 truncate text-xs font-medium text-slate-600">{it.pressName}</span>
                      <span
                        className={`w-9 shrink-0 text-xs font-bold tabular-nums ${it.rank <= 3 ? "text-emerald-600" : "text-slate-400"}`}
                      >
                        {it.rank}위
                      </span>
                      <span className="text-sm leading-snug text-slate-700 group-hover:text-slate-950 group-hover:underline">
                        {it.title}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="h-96 animate-pulse rounded-xl bg-white shadow-sm" />
      ))}
    </div>
  );
}

/* ---------------- 오른쪽 키워드 순위 ---------------- */
function KeywordPanel({
  list,
  base,
  active,
  onPick,
}: {
  list: [string, number][];
  base: number;
  active: string;
  onPick: (word: string) => void;
}) {
  const max = list[0]?.[1] ?? 1;
  return (
    <aside className="w-full shrink-0 rounded-xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-44 lg:w-72">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="font-semibold">많이 나온 키워드</h2>
        <p className="mt-0.5 text-xs text-slate-500">지금 보이는 기사 {base.toLocaleString()}건의 제목 기준 · 누르면 검색</p>
      </div>
      {list.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-slate-400">키워드가 없습니다.</p>
      ) : (
        <ol className="max-h-[calc(100vh-15rem)] overflow-y-auto px-2 py-2">
          {list.map(([word, n], i) => {
            const on = active === word.toLowerCase();
            return (
              <li key={word}>
                <button
                  onClick={() => onPick(word)}
                  className={`group relative flex w-full items-center gap-2 overflow-hidden rounded-md px-2 py-1.5 text-left text-sm ${
                    on ? "bg-emerald-50 ring-1 ring-emerald-300" : "hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="absolute inset-y-1 left-0 rounded-r bg-emerald-100/60"
                    style={{ width: `${(n / max) * 100}%` }}
                  />
                  <span className={`relative w-5 text-right text-xs font-bold tabular-nums ${i < 3 ? "text-emerald-600" : "text-slate-400"}`}>
                    {i + 1}
                  </span>
                  <span className="relative flex-1 truncate font-medium text-slate-700">{word}</span>
                  <span className="relative text-xs tabular-nums text-slate-500">{n}건</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}

/* ---------------- 언론사 카드 ---------------- */
function PressCard({ press }: { press: PressRanking & { articles: Article[] } }) {
  const sub = subscriberLabel(press.pressName);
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
          {sub && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">구독 {sub}</span>}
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
              <span className={`w-5 shrink-0 text-right text-sm font-bold tabular-nums ${a.rank <= 3 ? "text-emerald-600" : "text-slate-400"}`}>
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
