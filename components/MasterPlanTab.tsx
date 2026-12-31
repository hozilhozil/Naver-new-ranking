"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { eventsInWeek, seasonKeywords, weekRangeLabel } from "@/lib/insights";
import type { GlobalDay } from "@/lib/globalFormat";
import { gapLevel } from "@/lib/globalFormat";
import { parseCsv, useLocalStore } from "@/lib/useFashionArchive";
import {
  ADDRESS_KEY,
  isPromo,
  bookingDate,
  blankRow,
  defaultDetail,
  DRAFT_VERSION,
  expressionWarnings,
  headlineChecks,
  messageFocusWarning,
  FEATURE_TYPES,
  MEETING_QUESTIONS,
  findAddress,
  generateMonth,
  parseAddressCsv,
  PLAN_BRANDS,
  PLAN_YEAR,
  PR_TYPES,
  recommendReporters,
  STATUSES,
  writeDraft,
  weeksOfMonth,
  type AddressEntry,
  type PlanDetail,
  type PlannerPlan,
  type PlanRow,
  type SocialDigestWeek,
} from "@/lib/masterPlan";
import { brandByName, CORPORATE } from "@/lib/elandBrands";
import { exportPlanXlsx, importPlanXlsx } from "@/lib/planExcel";
import { fitOf, headlineCandidates } from "@/lib/headlineStudio";
import { GradeBadge, Notice, TabHeader, useReporters } from "./ReportersTab";

const ROWS_KEY = "naver-ranking:master-2027";
const PLANNER_KEY = "naver-ranking:plan-2027";

const SOURCE_STYLE: Record<string, string> = {
  "시즌 키워드": "bg-emerald-600 text-white",
  "사회 현상": "bg-sky-600 text-white",
  "글로벌 갭": "bg-rose-600 text-white",
  "주차 플래너": "bg-slate-900 text-white",
  "시즌 이벤트": "bg-violet-600 text-white",
  "직접 입력": "bg-slate-200 text-slate-700",
};
const STATUS_STYLE: Record<string, string> = {
  아이디어: "bg-slate-100 text-slate-600",
  "내부 미팅": "bg-sky-50 text-sky-700",
  초안: "bg-sky-100 text-sky-800",
  "기자 협의": "bg-amber-100 text-amber-900",
  품의: "bg-orange-100 text-orange-900",
  "배포·전달": "bg-emerald-100 text-emerald-800",
  "게재·성과 정리": "bg-emerald-600 text-white",
};

export default function MasterPlanTab() {
  const { loading, error, rows: articles, years, reporters } = useReporters();
  const [rows, setRows] = useLocalStore<PlanRow[]>(ROWS_KEY, []);
  const [book, setBook] = useLocalStore<AddressEntry[]>(ADDRESS_KEY, []);
  const [planner] = useLocalStore<PlannerPlan>(PLANNER_KEY, {});
  const [month, setMonth] = useState<number | "year">(1);
  const [globalDays, setGlobalDays] = useState<GlobalDay[]>([]);
  const [social, setSocial] = useState<SocialDigestWeek[] | null>(null);
  const [brandFilter, setBrandFilter] = useState("전체");
  const [msg, setMsg] = useState<string | null>(null);
  const bookRef = useRef<HTMLInputElement>(null);
  const xlsRef = useRef<HTMLInputElement>(null);

  // 글로벌 이슈 갭 (2025-01-01~)
  useEffect(() => {
    fetch("/api/archive/global")
      .then((r) => r.json())
      .then((i: { first: string | null; last: string | null }) =>
        i.first && i.last ? fetch(`/api/archive/global?from=${i.first}&to=${i.last}`).then((r) => r.json()) : { days: [] }
      )
      .then((r: { days: GlobalDay[] }) => setGlobalDays(r.days ?? []))
      .catch(() => setGlobalDays([]));
  }, []);

  // 전체 분야 트렌드 요약 (사회 현상 소재)
  useEffect(() => {
    fetch("/api/archive/trends?digest=1")
      .then((r) => r.json())
      .then((r: { weeks?: SocialDigestWeek[] }) => setSocial(r.weeks ?? []))
      .catch(() => setSocial([]));
  }, []);

  const pastYears = years.filter((y) => y < PLAN_YEAR).slice(-3);
  const seasons = useMemo(() => seasonKeywords(articles, pastYears), [articles, pastYears.join(",")]);
  const ctx = { seasons, globalDays, planner, reporters, book, social: social ?? [] };

  // 작성 기준이 바뀌기 전에 만든(손대지 않은) 추천 행은 새 기준으로 한 번 다시 만듦
  const migrated = useRef(false);
  useEffect(() => {
    if (migrated.current || loading || social === null) return;
    migrated.current = true;
    let saved: PlanRow[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(ROWS_KEY) ?? "[]");
    } catch {
      /* 무시 */
    }
    const stale = [...new Set(saved.filter((r) => r.auto && (r.v ?? 0) < DRAFT_VERSION).map((r) => r.month))];
    if (stale.length) {
      fill(stale);
      setTimeout(() => setMsg(`작성 기준(노션 기획기사 가이드·할인 소재 제외·사회 현상 연결)이 바뀌어, 손대지 않은 추천안 ${stale.length}개월 치를 새로 만들었습니다. 직접 고친 행은 그대로 두었습니다.`), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, social]);

  function fill(months: number[]) {
    setRows((cur) => {
      const keep = cur.filter((r) => !months.includes(r.month) || !r.auto);
      const added = months.flatMap((m) =>
        generateMonth(m, ctx).filter((n) => !keep.some((k) => k.month === n.month && k.brand === n.brand && k.keyword === n.keyword))
      );
      setMsg(`${months.length === 12 ? "12개월" : `${months[0]}월`} 추천안 ${added.length}건을 채웠습니다. 직접 고친 행은 그대로 두었습니다.`);
      return [...keep, ...added];
    });
  }

  const update = (id: string, patch: Partial<PlanRow>) =>
    setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch, auto: false } : r)));
  const remove = (id: string) => setRows((cur) => cur.filter((r) => r.id !== id));

  async function importBook(file: File) {
    try {
      const entries = parseAddressCsv(parseCsv(await file.text()));
      setBook(entries);
      setMsg(`주소록 ${entries.length}명을 이 브라우저에 불러왔습니다. (공개 저장소·사이트에는 올라가지 않습니다)`);
    } catch (e) {
      setMsg(`주소록을 읽지 못했습니다: ${(e as Error).message}`);
    }
  }

  const monthRows = (m: number) => rows.filter((r) => r.month === m && (brandFilter === "전체" || r.brand === brandFilter));
  const brandsUsed = PLAN_BRANDS.filter((b) => rows.some((r) => r.brand === b));

  return (
    <div>
      <TabHeader
        storage={[{ kind: "local", what: "계획·주소록" }]}
        title="2027 월별 알리기 마스터플랜"
        desc="주차 플래너의 시즌 키워드·우리 계획, 전체 분야 사회 흐름, 글로벌 이슈 갭, A급 기자를 묶어 '몇 월에 어떤 브랜드를, 어떤 주제·소재로, 어떤 기자에게' 제안할지 정리합니다. 기획 문장·헤드라인·본문 구성은 노션 '패션 기획기사 작성 및 기사화' 가이드를 따르고, 할인·혜택 소재는 넣지 않습니다."
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const n = rows.filter((r) => r.month === m).length;
            return (
              <button
                key={m}
                onClick={() => setMonth(m)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${month === m ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
              >
                {m}월{n > 0 && <span className="ml-1 text-xs opacity-60">{n}</span>}
              </button>
            );
          })}
          <button
            onClick={() => setMonth("year")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${month === "year" ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"}`}
          >
            연간 한눈에 보기
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {month !== "year" && (
            <button onClick={() => fill([month])} disabled={loading} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
              {month}월 추천안 채우기
            </button>
          )}
          <button onClick={() => fill(Array.from({ length: 12 }, (_, i) => i + 1))} disabled={loading} className="rounded-lg border border-emerald-600 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">
            12개월 전체 추천안 채우기
          </button>
          {month !== "year" && (
            <button onClick={() => setRows((cur) => [...cur, blankRow(month)])} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              + 직접 추가
            </button>
          )}
          <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
            <option>전체</option>
            {brandsUsed.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
          <div className="ml-auto flex flex-wrap gap-2">
            <button onClick={() => bookRef.current?.click()} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              내부 주소록 불러오기{book.length ? ` (${book.length}명)` : ""}
            </button>
            <input ref={bookRef} type="file" accept=".csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importBook(f); e.target.value = ""; }} />
            <button onClick={() => xlsRef.current?.click()} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              엑셀 불러오기
            </button>
            <input
              ref={xlsRef}
              type="file"
              accept=".xlsx"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const imported = await importPlanXlsx(f, reporters);
                  setRows(imported);
                  setMsg(`엑셀에서 ${imported.length}건을 불러왔습니다.`);
                } catch (err) {
                  setMsg(`엑셀을 읽지 못했습니다: ${(err as Error).message}`);
                }
              }}
            />
            <button
              onClick={() => exportPlanXlsx(rows, reporters, book)}
              disabled={!rows.length}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40"
            >
              엑셀(.xlsx) 내려받기
            </button>
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          [ ] 표시는 담당 부서에 확인해 채울 자리입니다 · 보도자료 부킹일은 배포 주 기준 D-7 · 계획과 내부 주소록은 이 브라우저에만 저장되며 공개 사이트·저장소에 올라가지 않습니다 (팀 공유는 엑셀로)
        </p>
      </TabHeader>

      <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-6 sm:px-6">
        {msg && (
          <div className="flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            {msg}
            <button onClick={() => setMsg(null)} className="ml-auto text-emerald-600">✕</button>
          </div>
        )}
        {error && <Notice tone="red">불러오지 못했습니다: {error}</Notice>}
        {loading && <p className="py-10 text-center text-sm text-slate-500">랭킹·기자 데이터를 불러오는 중…</p>}
        {!loading && !book.length && (
          <Notice tone="slate">
            노션 &lsquo;매체별 주소록&rsquo;을 CSV로 내보내(노션 표 오른쪽 위 ⋯ → 내보내기 → CSV) <b>내부 주소록 불러오기</b>로 올리면, 추천 기자 옆에 내부 중요도(A/B/C)·부서·비고가 함께 보입니다. 휴대전화 번호는 화면과 엑셀에 쓰지 않습니다.
          </Notice>
        )}

        {month === "year" ? (
          <YearView rows={rows} onPick={(m) => setMonth(m)} />
        ) : (
          !loading && (
            <>
              <MonthSummary month={month} ctx={ctx} rows={monthRows(month)} />
              {monthRows(month).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
                  아직 {month}월 계획이 없습니다. <b>{month}월 추천안 채우기</b>를 누르면 시즌 키워드·사회 현상·글로벌 갭·주차 플래너·시즌 이벤트로 초안을 만들어 드립니다.
                </div>
              ) : (
                weeksOfMonth(month)
                  .map((w) => [w, monthRows(month).filter((r) => r.week === w)] as const)
                  .concat([[0, monthRows(month).filter((r) => !weeksOfMonth(month).includes(r.week))] as const])
                  .filter(([, list]) => list.length)
                  .map(([w, list]) => (
                    <section key={w}>
                      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-700">
                        {w ? `${w}주차` : "다른 달 주차"}
                        {w > 0 && <span className="font-normal text-slate-500">{weekRangeLabel(PLAN_YEAR, w)}</span>}
                        {w > 0 &&
                          eventsInWeek(PLAN_YEAR, w).map((e) => (
                            <span key={e.name} className="rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">{e.name}</span>
                          ))}
                      </h3>
                      <div className="space-y-3">
                        {list.map((r) => (
                          <PlanCard key={r.id} row={r} reporters={reporters} book={book} social={social ?? []} onChange={(p) => update(r.id, p)} onRemove={() => remove(r.id)} />
                        ))}
                      </div>
                    </section>
                  ))
              )}
            </>
          )
        )}
      </div>
    </div>
  );
}

/* ---------------- 월 요약 ---------------- */
function MonthSummary({
  month,
  ctx,
  rows,
}: {
  month: number;
  ctx: { seasons: ReturnType<typeof seasonKeywords>; globalDays: GlobalDay[]; planner: PlannerPlan; social: SocialDigestWeek[] };
  rows: PlanRow[];
}) {
  const weeks = weeksOfMonth(month);
  const soc = new Map<string, { sig?: string; n: number; years: Set<string> }>();
  for (const w of ctx.social)
    if (+w.from.slice(5, 7) === month)
      for (const it of w.items) {
        const a = soc.get(it.p) ?? { sig: it.sig, n: 0, years: new Set<string>() };
        a.n += it.sn;
        a.years.add(w.from.slice(0, 4));
        soc.set(it.p, a);
      }
  const seasonKw = ctx.seasons.filter((s) => weeks.includes(s.pitchWeek) && !s.isBrand).slice(0, 10);
  const gaps = new Map<string, number>();
  for (const d of ctx.globalDays)
    if (+d.date.slice(5, 7) === month) for (const i of d.issues) if (i.kr >= 0 && gapLevel(i) !== "covered") gaps.set(i.name, (gaps.get(i.name) ?? 0) + i.sources.length);
  const events = weeks.flatMap((w) => eventsInWeek(PLAN_YEAR, w));
  const plans = weeks.filter((w) => ctx.planner[w]?.topic).map((w) => `${w}주 ${ctx.planner[w].topic}`);
  const byBrand = new Map<string, number>();
  rows.forEach((r) => byBrand.set(r.brand || "미정", (byBrand.get(r.brand || "미정") ?? 0) + 1));

  return (
    <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-5">
      <Box title={`${month}월 · ${weekRangeLabel(PLAN_YEAR, weeks[0])} ~ ${weekRangeLabel(PLAN_YEAR, weeks[weeks.length - 1]).split("~")[1]}`}>
        <div className="flex flex-wrap gap-1">
          {events.length ? events.map((e) => <Tag key={e.name} cls="bg-violet-100 text-violet-800">{e.name} {e.date.slice(5).replace("-", ".")}</Tag>) : <Muted>시즌 이벤트 없음</Muted>}
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {[...byBrand.entries()].map(([b, n]) => <Tag key={b} cls="bg-slate-100 text-slate-700">{b} {n}</Tag>)}
        </div>
      </Box>
      <Box title="이 달에 미리 배포할 시즌 키워드">
        <div className="flex flex-wrap gap-1">
          {seasonKw.length ? seasonKw.map((s) => <Tag key={s.keyword + s.peakWeek} cls="bg-emerald-50 text-emerald-800">{s.keyword}{s.years.length > 1 ? ` ×${s.years.length}` : ""} →{s.peakWeek}주</Tag>) : <Muted>과거 데이터가 더 쌓이면 표시됩니다</Muted>}
        </div>
      </Box>
      <Box title="과거 같은 달 사회 흐름 (전체 분야)">
        <div className="flex flex-wrap gap-1">
          {soc.size ? [...soc.entries()].sort((a, b) => b[1].years.size - a[1].years.size || b[1].n - a[1].n).slice(0, 10).map(([p, a]) => <Tag key={p} cls="bg-sky-50 text-sky-800">{p}{a.sig ? ` ${a.sig}` : ""}{a.years.size > 1 ? ` ×${a.years.size}` : ""}</Tag>) : <Muted>트렌드 리포트의 전체 분야 흐름이 쌓이면 표시됩니다</Muted>}
        </div>
      </Box>
      <Box title="과거 같은 달 글로벌 갭 이슈">
        <div className="flex flex-wrap gap-1">
          {gaps.size ? [...gaps.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => <Tag key={n} cls="bg-rose-50 text-rose-800">{n} <span className="opacity-60">해외 {c}</span></Tag>) : <Muted>글로벌 이슈 수집이 쌓이면 표시됩니다</Muted>}
        </div>
      </Box>
      <Box title="주차 플래너에 적은 우리 계획">
        {plans.length ? <ul className="space-y-0.5 text-xs text-slate-700">{plans.map((p) => <li key={p}>{p}</li>)}</ul> : <Muted>2027 주차 플래너 탭에서 입력한 계획이 여기 연결됩니다</Muted>}
      </Box>
    </section>
  );
}

/* ---------------- 계획 카드 ---------------- */
function PlanCard({
  row: r,
  reporters,
  book,
  social,
  onChange,
  onRemove,
}: {
  row: PlanRow;
  reporters: ReturnType<typeof useReporters>["reporters"];
  book: AddressEntry[];
  social: SocialDigestWeek[];
  onChange: (p: Partial<PlanRow>) => void;
  onRemove: () => void;
}) {
  const [showRec, setShowRec] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const warnings = useMemo(
    () => [...expressionWarnings(`${r.title} ${r.subtitle}`), ...(r.kind === "기획기사" ? headlineChecks(r.title, r.subtitle, r.brand) : [])],
    [r.title, r.subtitle, r.brand, r.kind]
  );
  const detail: PlanDetail = { ...defaultDetail(r), ...(r.plan ?? {}) };
  const setDetail = (k: keyof PlanDetail, v: string) => onChange({ plan: { ...(r.plan ?? {}), [k]: v } });
  const recs = useMemo(() => recommendReporters(r, reporters, book, 6), [r.keyword, r.brand, reporters, book]);
  const sel = reporters.find((x) => x.id === r.reporter);
  const internal = r.reporterName ? findAddress(book, r.reporterName, r.press) : undefined;
  const types = r.kind === "기획기사" ? FEATURE_TYPES : PR_TYPES;
  const booking = bookingDate(r);
  const input = "w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm focus:border-emerald-400 focus:outline-none";

  function redraft(patch: Partial<PlanRow>) {
    const next = { ...r, ...patch };
    const b = brandByName(next.brand) ?? CORPORATE;
    const d = writeDraft({ kind: next.kind, type: next.type, brand: b, keyword: next.keyword, month: next.month, source: next.source, context: { signal: next.signal } });
    onChange({ ...patch, ...d, gen: d.title });
  }

  // 헤드라인 스튜디오: 소재 × 브랜드 연결고리로 만든 후보
  const [seed, setSeed] = useState(0);
  const studio = useMemo(
    () => (r.kind === "기획기사" && r.brand ? headlineCandidates({ keyword: r.keyword, brand: r.brand, month: r.month, signal: r.signal, seed }) : null),
    [r.kind, r.brand, r.keyword, r.month, r.signal, seed]
  );
  // 이 브랜드와 말이 되게 엮이는, 과거 같은 달 사회 트렌드
  const trendChips = useMemo(() => {
    if (!r.brand || r.kind !== "기획기사") return [];
    const agg = new Map<string, { sig?: string; sn: number; years: Set<string>; t: string; n: number; pr: number }>();
    for (const w of social)
      if (+w.from.slice(5, 7) === r.month)
        for (const it of w.items) {
          if (isPromo(it.p) || isPromo(it.t)) continue;
          const a = agg.get(it.p) ?? { sig: it.sig, sn: 0, years: new Set<string>(), t: it.t, n: 0, pr: 0 };
          a.sn += it.sn;
          a.n += it.n;
          a.pr = Math.max(a.pr, it.pr);
          a.years.add(w.from.slice(0, 4));
          agg.set(it.p, a);
        }
    return [...agg.entries()]
      .filter(([p, a]) => a.sn >= Math.max(2, a.n * 0.3) && p !== r.keyword)
      .map(([p, a]) => ({ p, ...a, fit: fitOf(p, r.brand) }))
      .filter((x) => x.fit.ok && x.fit.theme?.id !== "general")
      .sort((a, b) => b.years.size - a.years.size || b.sn * b.pr - a.sn * a.pr)
      .slice(0, 6);
  }, [social, r.brand, r.month, r.kind, r.keyword]);

  return (
    <article className={`rounded-xl border bg-white p-4 shadow-sm ${r.auto ? "border-dashed border-slate-300" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${SOURCE_STYLE[r.source] ?? SOURCE_STYLE["직접 입력"]}`}>{r.source}</span>
        {r.auto && <span className="text-[11px] text-slate-400">추천 초안 · 고치면 확정됩니다</span>}
        <select value={r.kind} onChange={(e) => { const kind = e.target.value as PlanRow["kind"]; redraft({ kind, type: kind === "기획기사" ? FEATURE_TYPES[0] : PR_TYPES[0] }); }} className="rounded-md border border-slate-200 px-1.5 py-1 text-xs">
          <option>기획기사</option>
          <option>보도자료</option>
        </select>
        <select value={r.type} onChange={(e) => redraft({ type: e.target.value })} className="rounded-md border border-slate-200 px-1.5 py-1 text-xs">
          {!types.includes(r.type as never) && <option>{r.type || "유형 선택"}</option>}
          {types.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select value={r.status} onChange={(e) => onChange({ status: e.target.value as PlanRow["status"] })} className={`rounded-md px-1.5 py-1 text-xs font-medium ${STATUS_STYLE[r.status]}`}>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={r.week} onChange={(e) => onChange({ week: +e.target.value })} className="rounded-md border border-slate-200 px-1.5 py-1 text-xs">
          {Array.from({ length: 52 }, (_, i) => i + 1).map((w) => <option key={w} value={w}>{w}주차</option>)}
        </select>
        {booking && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">부킹 D-7: {booking.slice(5).replace("-", ".")}</span>}
        <button onClick={onRemove} className="ml-auto text-xs text-slate-400 hover:text-rose-600">삭제</button>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[13rem_1fr_19rem]">
        {/* 브랜드·소재 */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-500">브랜드</label>
          <select value={r.brand} onChange={(e) => redraft({ brand: e.target.value })} className={input}>
            <option value="">브랜드 선택</option>
            {PLAN_BRANDS.map((b) => <option key={b}>{b}</option>)}
          </select>
          <label className="block text-[11px] font-semibold text-slate-500">소재 (키워드·이슈)</label>
          <input
            value={r.keyword}
            onChange={(e) => onChange({ keyword: e.target.value, signal: undefined })}
            // 소재를 바꾸면, 헤드라인을 직접 고치지 않은 행은 새 소재로 다시 작성
            onBlur={() => { if (!r.title || r.title === r.gen) redraft({}); }}
            className={input}
          />
          {r.evidence && <p className="text-[11px] leading-snug text-slate-500">근거: {r.evidence}</p>}
        </div>

        {/* 주제·헤드라인 */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-500">기획 문장 (노션 기획 문장 틀)</label>
          <textarea value={r.topic} onChange={(e) => onChange({ topic: e.target.value })} rows={2} className={`${input} resize-y`} />
          <label className="block text-[11px] font-semibold text-slate-500">헤드라인 <span className="font-normal text-slate-400">— 가장 중요한 변화 한 가지</span></label>
          <input value={r.title} onChange={(e) => onChange({ title: e.target.value })} className={`${input} font-semibold`} />
          <label className="block text-[11px] font-semibold text-slate-500">부제 <span className="font-normal text-slate-400">— 이랜드월드·브랜드와 변화를 증명할 근거</span></label>
          <input value={r.subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} className={input} />
          {warnings.length > 0 && (
            <ul className="space-y-0.5 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">
              {warnings.map((w) => <li key={w}>표현 점검: {w}</li>)}
            </ul>
          )}
          {studio && (
            <div className="rounded-md border border-emerald-100 bg-emerald-50/40 p-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                <span className="font-semibold text-emerald-800">헤드라인 후보</span>
                {studio.fit.ok && studio.fit.bridge && studio.fit.theme?.id !== "general" ? (
                  <span className="text-slate-500">
                    연결고리: <b className="text-slate-700">{studio.fit.theme?.label}</b> → {studio.fit.bridge.item} · {studio.fit.bridge.scene}
                  </span>
                ) : studio.fit.ok ? (
                  <span className="text-amber-700">{studio.fit.reason}</span>
                ) : null}
                {studio.list.length > 0 && (
                  <button onClick={() => setSeed(seed + 1)} className="ml-auto rounded bg-white px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50">
                    다른 후보 보기
                  </button>
                )}
              </div>
              {!studio.fit.ok ? (
                <div className="mt-1.5 text-xs text-amber-800">
                  {studio.fit.reason}
                  {studio.fit.better.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="text-slate-500">이 소재와 잘 맞는 브랜드:</span>
                      {studio.fit.better.map((x) => (
                        <button key={x.brand} onClick={() => redraft({ brand: x.brand })} className="rounded bg-white px-1.5 py-0.5 text-[11px] text-slate-700 ring-1 ring-slate-200 hover:ring-emerald-300">
                          {x.brand} <span className="text-slate-400">({x.item})</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {studio.list.map((c) => (
                    <li key={c.form + c.title} className="flex items-start gap-2 rounded bg-white px-2 py-1.5 ring-1 ring-slate-100">
                      <span className="mt-0.5 shrink-0 rounded bg-slate-100 px-1 text-[10px] text-slate-600">{c.form}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold leading-snug">{c.title}</span>
                        <span className="block text-[11px] text-slate-500">{c.subtitle}</span>
                      </span>
                      <button
                        onClick={() => onChange({ title: c.title, subtitle: c.subtitle, gen: c.title })}
                        className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium ${r.title === c.title ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}
                      >
                        {r.title === c.title ? "적용됨" : "적용"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {trendChips.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px]">
                  <span className="text-slate-500">{r.brand}와 엮을 만한 {r.month}월 사회 트렌드:</span>
                  {trendChips.map((x) => (
                    <button
                      key={x.p}
                      title={`${[...x.years].sort().join("·")}년 ${r.month}월 랭킹 · 예: ${x.t}`}
                      onClick={() =>
                        redraft({
                          keyword: x.p,
                          signal: x.sig,
                          source: "사회 현상",
                          evidence: `${[...x.years].sort().join("·")}년 ${r.month}월 전체 분야 랭킹 '${x.p}${x.sig ? ` ${x.sig}` : ""}' 기사 ${x.n}건·매체 ${x.pr}곳 · 예: ${x.t}`,
                        })
                      }
                      className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-800 hover:bg-sky-100"
                    >
                      {x.p}
                      {x.sig ? ` ${x.sig}` : ""} <span className="text-sky-500">→ {x.fit.bridge?.item}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <input value={r.memo} onChange={(e) => onChange({ memo: e.target.value })} placeholder="메모 (담당 부서·참고 사항)" className={`${input} text-xs`} />
          <button onClick={() => setShowDetail(!showDetail)} className="text-[11px] font-medium text-emerald-700 hover:underline">
            {showDetail ? "기획안 상세 닫기" : `기획안 상세 열기 (노션 기획안 양식·내부 미팅 질문)${r.plan ? " · 작성 중" : ""}`}
          </button>
        </div>

        {/* 기자 */}
        <div className="rounded-lg bg-slate-50 p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500">제안할 기자</span>
            <button onClick={() => setShowRec(!showRec)} className="text-[11px] font-medium text-emerald-700 hover:underline">
              {showRec ? "닫기" : `추천 ${recs.length}명 보기`}
            </button>
          </div>
          {r.reporterName ? (
            <div className="mt-1.5 flex items-center gap-2">
              {sel && <GradeBadge grade={sel.grade} />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">
                  <b>{r.reporterName}</b> <span className="text-slate-500">{r.press}</span>
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {sel ? `랭킹 ${sel.count}건 · Top3 ${sel.top3}` : "직접 입력"}
                  {internal && <> · 내부 <b className={internal.grade === "A" ? "text-emerald-700" : ""}>{internal.grade || "-"}</b> {internal.title}</>}
                </div>
                {internal?.memo && <div className={`truncate text-[11px] ${/부정|주의/.test(internal.memo) ? "font-semibold text-rose-600" : "text-slate-500"}`}>비고: {internal.memo}</div>}
              </div>
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-400">기자를 고르거나 직접 입력하세요</p>
          )}
          <div className="mt-1.5 grid grid-cols-2 gap-1">
            <input value={r.reporterName} onChange={(e) => onChange({ reporterName: e.target.value, reporter: "" })} placeholder="기자" className="rounded border border-slate-200 px-1.5 py-1 text-xs" />
            <input value={r.press} onChange={(e) => onChange({ press: e.target.value, reporter: "" })} placeholder="매체" className="rounded border border-slate-200 px-1.5 py-1 text-xs" />
          </div>
          {showRec && (
            <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
              {recs.length === 0 && <li className="text-xs text-slate-400">기자명 수집이 쌓이면 추천이 표시됩니다.</li>}
              {recs.map((x) => (
                <li key={x.id}>
                  <button
                    onClick={() => { onChange({ reporter: x.id, reporterName: x.name, press: x.pressName }); setShowRec(false); }}
                    className={`flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left hover:bg-white ${x.id === r.reporter ? "bg-white ring-1 ring-emerald-300" : ""}`}
                  >
                    <GradeBadge grade={x.grade} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs"><b>{x.name}</b> {x.pressName} <span className="text-slate-400">{x.score}점</span></span>
                      <span className="block truncate text-[10px] text-slate-500">
                        {x.matched.length ? `겹치는 소재: ${x.matched.join(", ")}` : "패션 랭킹 A급"}
                        {x.internal && ` · 내부 ${x.internal.grade || "-"}`}
                      </span>
                      {x.internal?.memo && <span className={`block truncate text-[10px] ${/부정|주의/.test(x.internal.memo) ? "text-rose-600" : "text-slate-400"}`}>비고: {x.internal.memo}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {showDetail && (
        <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 lg:grid-cols-[1fr_19rem]">
          <div className="grid gap-2 md:grid-cols-2">
            {([
              ["why", "독자가 지금 관심을 가질 이유", 3],
              ["message", "회사 핵심 메시지 (이랜드월드·브랜드의 어떤 경쟁력)", 3],
              ["ebg", "대표 EBG 스토리 / 업무 변화 (발견 → 실행 → 결과)", 3],
              ["proof", "공개 가능한 근거 (수치 2~3개 · 기간·범위·출처)", 3],
              ["outline", "본문 구성 (소제목마다 하나의 질문)", 5],
              ["ask", "기자에게 확인할 것", 5],
              ["todo", "내부 보완 과제 (항목 / 담당자 / 확인 기한)", 2],
              ["photos", "준비할 사진 (주장과 연결되는 사진·캡션)", 2],
              ["approval", "공개 범위·품의", 2],
            ] as const).map(([k, label, rowsN]) => (
              <label key={k} className={k === "outline" || k === "ask" ? "md:col-span-1" : ""}>
                <span className="block text-[11px] font-semibold text-slate-500">{label}</span>
                <textarea value={detail[k]} onChange={(e) => setDetail(k, e.target.value)} rows={rowsN} className={`${input} resize-y text-xs leading-relaxed`} />
                {k === "message" && messageFocusWarning(detail.message) && <span className="mt-0.5 block text-[11px] text-amber-700">{messageFocusWarning(detail.message)}</span>}
              </label>
            ))}
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 text-xs">
            <div className="mb-1 font-semibold text-slate-600">내부 미팅 때 물을 것</div>
            <ul className="list-disc space-y-1 pl-4 text-slate-700">
              {[...(MEETING_QUESTIONS[r.type] ?? []), ...MEETING_QUESTIONS["공통"]].map((q) => <li key={q}>{q}</li>)}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">미팅 완료 기준: 성과 숫자만 받지 말고 &lsquo;왜 그런 결과가 났는지&rsquo;를 설명할 장면과 실행을 확보하고, 부족한 항목은 담당자·확인 기한을 정합니다.</p>
          </div>
        </div>
      )}
    </article>
  );
}

/* ---------------- 연간 한눈에 보기 ---------------- */
function YearView({ rows, onPick }: { rows: PlanRow[]; onPick: (m: number) => void }) {
  const brands = PLAN_BRANDS.filter((b) => rows.some((r) => r.brand === b));
  const reps = new Map<string, { name: string; press: string; months: Set<number>; n: number }>();
  rows.forEach((r) => {
    if (!r.reporterName) return;
    const k = `${r.reporterName}|${r.press}`;
    const v = reps.get(k) ?? { name: r.reporterName, press: r.press, months: new Set<number>(), n: 0 };
    v.months.add(r.month);
    v.n++;
    reps.set(k, v);
  });
  if (!rows.length) return <p className="py-16 text-center text-sm text-slate-500">아직 계획이 없습니다. <b>12개월 전체 추천안 채우기</b>로 시작해 보세요.</p>;
  const max = Math.max(1, ...brands.flatMap((b) => Array.from({ length: 12 }, (_, i) => rows.filter((r) => r.brand === b && r.month === i + 1).length)));

  return (
    <div className="space-y-5">
      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-semibold">브랜드 × 월 — 계획 건수</h2>
        <p className="mb-3 text-xs text-slate-500">칸을 누르면 그 달로 이동합니다. 색이 진할수록 계획이 많은 달입니다.</p>
        <table className="w-full min-w-[900px] text-center text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-1.5 text-left">브랜드</th>
              {Array.from({ length: 12 }, (_, i) => <th key={i} className="py-1.5">{i + 1}월</th>)}
              <th className="py-1.5">합계</th>
            </tr>
          </thead>
          <tbody>
            {brands.map((b) => (
              <tr key={b} className="border-t border-slate-100">
                <td className="py-1.5 text-left font-medium">{b}</td>
                {Array.from({ length: 12 }, (_, i) => {
                  const list = rows.filter((r) => r.brand === b && r.month === i + 1);
                  const n = list.length;
                  const shade = n === 0 ? "" : n / max > 0.66 ? "bg-emerald-600 text-white" : n / max > 0.33 ? "bg-emerald-200 text-emerald-900" : "bg-emerald-50 text-emerald-800";
                  return (
                    <td key={i} className="p-0.5">
                      <button onClick={() => onPick(i + 1)} title={list.map((r) => `${r.week}주 ${r.title}`).join("\n")} className={`h-8 w-full rounded ${shade} ${n ? "font-semibold" : "text-slate-300"}`}>
                        {n || "·"}
                      </button>
                    </td>
                  );
                })}
                <td className="font-semibold tabular-nums">{rows.filter((r) => r.brand === b).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-semibold">기자별 피칭 배분</h2>
        <p className="mb-3 text-xs text-slate-500">한 기자에게 제안이 몰리지 않았는지 확인하세요.</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[...reps.values()]
            .sort((a, b) => b.n - a.n)
            .map((v) => (
              <div key={v.name + v.press} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <b>{v.name}</b> <span className="text-slate-500">{v.press}</span>
                <span className="float-right text-xs tabular-nums text-slate-600">{v.n}건</span>
                <div className="mt-1 flex flex-wrap gap-0.5">
                  {[...v.months].sort((a, b) => a - b).map((m) => <span key={m} className="rounded bg-slate-100 px-1 text-[10px] text-slate-600">{m}월</span>)}
                </div>
              </div>
            ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 font-semibold">진행 상태</h2>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <span key={s} className={`rounded-md px-2.5 py-1 text-sm ${STATUS_STYLE[s]}`}>
              {s} <b>{rows.filter((r) => r.status === s).length}</b>
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}

const Box = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <h3 className="mb-1.5 text-xs font-semibold text-slate-500">{title}</h3>
    {children}
  </div>
);
const Tag = ({ cls, children }: { cls: string; children: React.ReactNode }) => <span className={`rounded px-1.5 py-0.5 text-[11px] ${cls}`}>{children}</span>;
const Muted = ({ children }: { children: React.ReactNode }) => <span className="text-xs text-slate-400">{children}</span>;
