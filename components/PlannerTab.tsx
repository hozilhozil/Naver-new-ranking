"use client";

import { useMemo, useRef, useState } from "react";
import {
  eventsInWeek,
  holidayAlignedWeek,
  reportersForKeywords,
  seasonKeywords,
  weekMonth,
  weekRangeLabel,
  weeklyMatrix,
  weeksInYear,
  type SeasonKeyword,
} from "@/lib/insights";
import { downloadCsv, parseCsv, useLocalStore } from "@/lib/useFashionArchive";
import { SendToPitchButton } from "@/lib/pitchPrefill";
import { ALL_PLAN_BRANDS, brandByName } from "@/lib/elandBrands";
import { GradeBadge, KindBadge, Notice, ReporterDrawer, TabHeader, useReporters } from "./ReportersTab";

const PLAN_YEAR = 2027;
const TOP_REPORTERS = 5; // 주차별 추천 기자는 상위 5명만 먼저 보여 줌
const PLAN_KEY = "naver-ranking:plan-2027";

type Plan = Record<number, { topic: string; brand: string; owner: string; memo: string }>;
const EMPTY = { topic: "", brand: "", owner: "", memo: "" };

export default function PlannerTab() {
  const { loading, error, rows, years, reporters, first, last } = useReporters();
  const [plan, setPlan] = useLocalStore<Plan>(PLAN_KEY, {});
  const [q, setQ] = useState("");
  const [onlyPlanned, setOnlyPlanned] = useState(false);
  const [pickWeek, setPickWeek] = useState<number | null>(null);
  const [openReporter, setOpenReporter] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const weekRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  const pastYears = years.filter((y) => y < PLAN_YEAR).slice(-3);
  const matrix = useMemo(() => weeklyMatrix(rows, 4), [rows]);
  const seasons = useMemo(() => seasonKeywords(rows, pastYears), [rows, pastYears.join(",")]);

  // 2027 주차별: 이 주에 뜨는 키워드(피크) / 이 주에 미리 배포할 소재
  const byWeek = useMemo(() => {
    const peak = new Map<number, SeasonKeyword[]>();
    const pitch = new Map<number, SeasonKeyword[]>();
    for (const s of seasons) {
      peak.set(s.peakWeek, [...(peak.get(s.peakWeek) ?? []), s]);
      if (s.pitchWeek !== s.peakWeek) pitch.set(s.pitchWeek, [...(pitch.get(s.pitchWeek) ?? []), s]);
    }
    return { peak, pitch };
  }, [seasons]);

  const totalWeeks = weeksInYear(PLAN_YEAR);
  const weeks = Array.from({ length: totalWeeks }, (_, i) => i + 1);
  const query = q.trim().toLowerCase();
  const weekMatches = (w: number) => {
    if (onlyPlanned && !Object.values(plan[w] ?? {}).some(Boolean)) return false;
    if (!query) return true;
    const kw = [
      ...(byWeek.peak.get(w) ?? []).map((s) => s.keyword),
      ...(byWeek.pitch.get(w) ?? []).map((s) => s.keyword),
      ...pastYears.flatMap((y) => matrix.get(y)?.get(w)?.top.map(([k]) => k) ?? []),
      ...Object.values(plan[w] ?? {}),
      ...eventsInWeek(PLAN_YEAR, w).map((e) => e.name),
    ];
    return kw.some((k) => k.toLowerCase().includes(query));
  };

  const repCount = useMemo(() => {
    const m = new Map<number, number>();
    for (const w of Array.from({ length: weeksInYear(PLAN_YEAR) }, (_, i) => i + 1)) {
      const kws = [...(byWeek.peak.get(w) ?? []).slice(0, 5), ...(byWeek.pitch.get(w) ?? []).slice(0, 4)].map((s) => s.keyword);
      m.set(w, kws.length ? reportersForKeywords(reporters, kws).length : 0);
    }
    return m;
  }, [byWeek, reporters]);

  const plannedCount = Object.values(plan).filter((p) => Object.values(p).some(Boolean)).length;
  const peakTop = (w: number) => (byWeek.peak.get(w) ?? []).slice(0, 5);
  const pitchTop = (w: number) => (byWeek.pitch.get(w) ?? []).slice(0, 4);
  const weekKeywords = (w: number) => [...peakTop(w), ...pitchTop(w)].map((s) => s.keyword);

  function setField(w: number, field: keyof typeof EMPTY, value: string) {
    setPlan((cur) => ({ ...cur, [w]: { ...EMPTY, ...cur[w], [field]: value } }));
  }

  function exportPlan() {
    downloadCsv(`2027_주차별_알리기_계획.csv`, [
      ["주차", "기간", "시즌 이벤트", "이 주 피크 키워드", "미리 배포할 소재", "알리기 소재", "브랜드", "담당", "메모"],
      ...weeks.map((w) => [
        `${w}주차`,
        weekRangeLabel(PLAN_YEAR, w),
        eventsInWeek(PLAN_YEAR, w).map((e) => e.name).join(", "),
        peakTop(w).map((s) => s.keyword).join(", "),
        pitchTop(w).map((s) => `${s.keyword}(${s.peakWeek}주차 ${weekRangeLabel(PLAN_YEAR, s.peakWeek)} 피크)`).join(", "),
        plan[w]?.topic ?? "",
        plan[w]?.brand ?? "",
        plan[w]?.owner ?? "",
        plan[w]?.memo ?? "",
      ]),
    ]);
  }

  async function importPlan(file: File) {
    const rowsCsv = parseCsv(await file.text());
    const head = rowsCsv[0] ?? [];
    const idx = (name: string) => head.indexOf(name);
    const next: Plan = {};
    for (const r of rowsCsv.slice(1)) {
      const w = parseInt(r[idx("주차")] ?? "", 10);
      if (!w) continue;
      next[w] = { topic: r[idx("알리기 소재")] ?? "", brand: brandByName(r[idx("브랜드")] ?? "")?.name ?? r[idx("브랜드")] ?? "", owner: r[idx("담당")] ?? "", memo: r[idx("메모")] ?? "" };
    }
    setPlan(next);
  }

  const jump = (month: number) => {
    const w = weeks.find((x) => weekMonth(PLAN_YEAR, x) === month);
    if (w) weekRefs.current[w]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const [showAllRep, setShowAllRep] = useState(false);
  const pickedAll = pickWeek ? reportersForKeywords(reporters, weekKeywords(pickWeek)) : [];
  const picked = showAllRep ? pickedAll.slice(0, 30) : pickedAll.slice(0, TOP_REPORTERS);
  const openR = reporters.find((r) => r.id === openReporter) ?? null;

  return (
    <div>
      <TabHeader
        storage={[{ kind: "local", what: "주차 계획" }]}
        title="2027 주차별 알리기 플래너"
        desc={`${pastYears.length ? pastYears.join("·") + "년" : "저장된"} 같은 주차의 패션 랭킹 기사를 겹쳐 보고, 해마다 반복된 '시즌 키워드'와 미리 배포할 시점을 2027년 주차에 맞춰 보여 줍니다.`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">이동</span>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <button key={m} onClick={() => jump(m)} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200">
              {m}월
            </button>
          ))}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="키워드·이벤트·계획 검색 (예: 패딩, 수능)"
            className="ml-2 w-60 rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
          <label className="flex cursor-pointer select-none items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" checked={onlyPlanned} onChange={(e) => setOnlyPlanned(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            계획 입력한 주만 ({plannedCount})
          </label>
          <div className="ml-auto flex gap-2">
            <button onClick={() => fileRef.current?.click()} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              계획 불러오기
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importPlan(f);
                e.target.value = "";
              }}
            />
            <button onClick={exportPlan} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700">
              계획 엑셀(CSV) 내려받기
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1"><span className="rounded bg-emerald-600 px-1 font-bold text-white">피크</span> 과거 이 주에 랭킹 기사가 가장 많았던 키워드</span>
          <span className="flex items-center gap-1"><span className="rounded bg-amber-100 px-1 font-bold text-amber-800">미리 배포</span> 뒤 주차에 피크가 오는 키워드 — 표시된 주차(날짜)에 기사가 가장 많았으므로 이 주에 자료를 내야 시즌 초반을 선점</span>
          <span>×3 = 3개 연도 모두 반복</span>
        </div>
      </TabHeader>

      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        {loading && <p className="py-20 text-center text-sm text-slate-500">데이터를 불러오는 중…</p>}
        {error && <Notice tone="red">불러오지 못했습니다: {error}</Notice>}
        {!loading && !error && pastYears.length < 3 && (
          <Notice tone="amber">
            지금 저장된 데이터는 {first?.replaceAll("-", ".")}~{last?.replaceAll("-", ".")}입니다. 2024년 1월까지 과거 랭킹이 다 채워지면 3개 연도를 비교한 반복 키워드가 정확해집니다.
            {" 한 해 데이터만 있는 주차는 '그 해 기준'으로 추천합니다(×1 표시)."}
          </Notice>
        )}

        {!loading && !error && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[1200px] text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="w-36 px-3 py-2.5">2027 주차</th>
                  {pastYears.map((y) => (
                    <th key={y} className="w-52 px-3 py-2.5">{y}년 같은 주 랭킹 키워드</th>
                  ))}
                  <th className="px-3 py-2.5">2027 추천</th>
                  <th className="w-24 px-3 py-2.5">추천 기자</th>
                  <th className="w-72 px-3 py-2.5">우리 계획</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((w, i) => {
                  const month = weekMonth(PLAN_YEAR, w);
                  const newMonth = i === 0 || weekMonth(PLAN_YEAR, w - 1) !== month;
                  if (!weekMatches(w)) return null;
                  const ev = eventsInWeek(PLAN_YEAR, w);
                  const p = plan[w] ?? EMPTY;
                  const hasPlan = Object.values(p).some(Boolean);
                  const nRep = repCount.get(w) ?? 0;
                  return [
                    newMonth && !query && !onlyPlanned ? (
                      <tr key={`m${month}`} className="bg-slate-100/70">
                        <td colSpan={pastYears.length + 4} className="px-3 py-1.5 text-xs font-bold text-slate-600">
                          {month}월
                        </td>
                      </tr>
                    ) : null,
                    <tr
                      key={w}
                      ref={(el) => {
                        weekRefs.current[w] = el;
                      }}
                      className={`scroll-mt-40 border-t border-slate-100 align-top ${hasPlan ? "bg-emerald-50/40" : ""}`}
                    >
                      <td className="px-3 py-3">
                        <div className="font-bold">{w}주차</div>
                        <div className="text-xs tabular-nums text-slate-500">{weekRangeLabel(PLAN_YEAR, w)}</div>
                        {(plan[w]?.topic || peakTop(w).length > 0 || pitchTop(w).length > 0) && (
                          <SendToPitchButton
                            label="기획자료로"
                            className="mt-1.5"
                            prefill={{
                              brand: plan[w]?.brand || undefined,
                              headline: plan[w]?.topic || (pitchTop(w)[0] ?? peakTop(w)[0])?.keyword || "",
                              memo: [
                                `[${PLAN_YEAR} ${w}주차 ${weekRangeLabel(PLAN_YEAR, w)}] ${ev.map((e) => e.name).join(", ")}`,
                                peakTop(w).length ? `이 주 피크 키워드: ${peakTop(w).map((s) => s.keyword).join(", ")}` : "",
                                pitchTop(w).length ? `미리 배포할 소재: ${pitchTop(w).map((s) => `${s.keyword}(${s.peakWeek}주차 ${weekRangeLabel(PLAN_YEAR, s.peakWeek)} 피크)`).join(", ")}` : "",
                                plan[w]?.memo ? `계획 메모: ${plan[w]?.memo}` : "",
                              ].filter(Boolean).join("\n"),
                              release: `${PLAN_YEAR}-${String(weekMonth(PLAN_YEAR, w)).padStart(2, "0")}`,
                            }}
                          />
                        )}
                        {ev.map((e) => (
                          <span key={e.name} className="mt-1 mr-1 inline-block rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">
                            {e.name}
                          </span>
                        ))}
                      </td>
                      {pastYears.map((y) => {
                        // 설·추석 앞뒤 3주는 그 해 명절 기준 같은 거리의 주차와 비교
                        const hol = holidayAlignedWeek(PLAN_YEAR, w, y);
                        const yw = hol?.week ?? w;
                        const cell = matrix.get(y)?.get(yw);
                        const yev = eventsInWeek(y, yw);
                        return (
                          <td key={y} className="px-3 py-3">
                            {hol && (
                              <div className="mb-1 text-[10px] font-medium text-violet-700" title="명절은 해마다 주차가 달라, 명절까지 남은 주 수가 같은 주차끼리 비교합니다">
                                {hol.label} 기준 · {y}년 {yw}주차({weekRangeLabel(y, yw)})
                              </div>
                            )}
                            {cell ? (
                              <>
                                <div className="mb-1 text-[11px] text-slate-400">패션 랭킹 기사 {cell.count}건</div>
                                <div className="flex flex-wrap gap-1">
                                  {cell.top.map(([k, n]) => (
                                    <span key={k} className={`rounded px-1.5 py-0.5 text-xs ${query && k.toLowerCase().includes(query) ? "bg-yellow-200" : "bg-slate-100"} text-slate-700`}>
                                      {k} <span className="opacity-50">{n}</span>
                                    </span>
                                  ))}
                                </div>
                              </>
                            ) : (
                              <span className="text-xs text-slate-300">데이터 없음</span>
                            )}
                            {yev.map((e) => (
                              <span key={e.name} className="mt-1 mr-1 inline-block rounded bg-violet-50 px-1.5 py-0.5 text-[10px] text-violet-700">{e.name}</span>
                            ))}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {peakTop(w).map((s) => (
                            <span key={`p${s.keyword}`} className="rounded bg-emerald-600 px-1.5 py-0.5 text-xs font-medium text-white" title={`${s.years.join("·")}년 · 기사 ${s.total}건`}>
                              {s.keyword}
                              {s.years.length > 1 && <span className="ml-0.5 opacity-75">×{s.years.length}</span>}
                            </span>
                          ))}
                        </div>
                        {pitchTop(w).length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {pitchTop(w).map((s) => (
                              <span key={`b${s.keyword}`} className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900" title={`${s.startWeek}주차부터 랭킹 진입, ${s.peakWeek}주차 피크`}>
                                미리 배포: {s.keyword} <span className="opacity-60">→ {s.peakWeek}주차({weekRangeLabel(PLAN_YEAR, s.peakWeek)}) 피크</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {!peakTop(w).length && !pitchTop(w).length && <span className="text-xs text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-3">
                        {nRep > 0 ? (
                          <button
                            onClick={() => {
                              setShowAllRep(false);
                              setPickWeek(w);
                            }}
                            title={`이 주 키워드를 다룬 기자 전체 ${nRep}명 중 상위 ${Math.min(TOP_REPORTERS, nRep)}명`}
                            className="rounded-md border border-emerald-300 bg-white px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                          >
                            추천 기자 {Math.min(TOP_REPORTERS, nRep)}명
                          </button>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="grid grid-cols-2 gap-1">
                          <input value={p.topic} onChange={(e) => setField(w, "topic", e.target.value)} placeholder="알리기 소재" className="col-span-2 rounded border border-slate-200 px-2 py-1 text-xs focus:border-emerald-400 focus:outline-none" />
                          <select value={p.brand} onChange={(e) => setField(w, "brand", e.target.value)} className={`rounded border border-slate-200 px-1 py-1 text-xs focus:border-emerald-400 focus:outline-none ${p.brand ? "" : "text-slate-400"}`}>
                            <option value="">브랜드</option>
                            {p.brand && !ALL_PLAN_BRANDS.some((b) => b.name === p.brand) && <option value={p.brand}>{p.brand} (예전 입력)</option>}
                            {ALL_PLAN_BRANDS.map((b) => (
                              <option key={b.name} value={b.name}>{b.name}</option>
                            ))}
                          </select>
                          <input value={p.owner} onChange={(e) => setField(w, "owner", e.target.value)} placeholder="담당" className="rounded border border-slate-200 px-2 py-1 text-xs focus:border-emerald-400 focus:outline-none" />
                          <input value={p.memo} onChange={(e) => setField(w, "memo", e.target.value)} placeholder="메모 (기자·앵글 등)" className="col-span-2 rounded border border-slate-200 px-2 py-1 text-xs focus:border-emerald-400 focus:outline-none" />
                        </div>
                      </td>
                    </tr>,
                  ];
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 주차별 추천 기자 */}
      {pickWeek && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30" onClick={() => setPickWeek(null)}>
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 flex items-start gap-3 border-b border-slate-200 bg-white px-5 py-4">
              <div className="flex-1">
                <h2 className="text-lg font-bold">2027년 {pickWeek}주차 추천 기자</h2>
                <p className="text-xs text-slate-500">
                  이 주 키워드({weekKeywords(pickWeek).join(", ")})로 패션 랭킹 기사를 낸 기자 · 겹치는 키워드 많은 순 → 산업·유통형 기자 → 점수순 · 상위 {TOP_REPORTERS}명 (전체 {pickedAll.length}명)
                </p>
              </div>
              <button onClick={() => setPickWeek(null)} className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-100">✕</button>
            </div>
            <ul className="divide-y divide-slate-100">
              {picked.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setOpenReporter(r.id)} className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-slate-50">
                    <GradeBadge grade={r.grade} />
                    <div className="min-w-0 flex-1">
                      <div>
                        <span className="font-semibold">{r.name}</span> <span className="text-sm text-slate-500">{r.pressName}</span>
                        <span className="ml-1"><KindBadge r={r} /></span>
                        <span className="ml-2 text-xs text-slate-400">{r.score}점 · 랭킹 {r.count}건</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {r.matched.map((k) => (
                          <span key={k} className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-800">{k}</span>
                        ))}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {pickedAll.length > TOP_REPORTERS && (
              <button onClick={() => setShowAllRep((v) => !v)} className="w-full border-t border-slate-100 px-5 py-3 text-center text-xs text-slate-500 hover:bg-slate-50">
                {showAllRep ? `상위 ${TOP_REPORTERS}명만 보기` : `더 보기 (최대 30명 / 전체 ${pickedAll.length}명)`}
              </button>
            )}
          </div>
        </div>
      )}
      {openR && <ReporterDrawer reporter={openR} onClose={() => setOpenReporter(null)} />}
    </div>
  );
}
