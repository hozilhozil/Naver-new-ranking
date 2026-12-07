"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { eventsInWeek, seasonKeywords, weekRangeLabel } from "@/lib/insights";
import type { GlobalDay } from "@/lib/globalFormat";
import { gapLevel } from "@/lib/globalFormat";
import { parseCsv, useLocalStore } from "@/lib/useFashionArchive";
import {
  ADDRESS_KEY,
  bookingDate,
  blankRow,
  draftHeadline,
  FEATURE_TYPES,
  findAddress,
  generateMonth,
  parseAddressCsv,
  PLAN_BRANDS,
  PLAN_YEAR,
  PR_TYPES,
  recommendReporters,
  STATUSES,
  topicSentence,
  weeksOfMonth,
  type AddressEntry,
  type PlannerPlan,
  type PlanRow,
} from "@/lib/masterPlan";
import { brandByName, CORPORATE } from "@/lib/elandBrands";
import { exportPlanXlsx, importPlanXlsx } from "@/lib/planExcel";
import { GradeBadge, Notice, TabHeader, useReporters } from "./ReportersTab";

const ROWS_KEY = "naver-ranking:master-2027";
const PLANNER_KEY = "naver-ranking:plan-2027";

const SOURCE_STYLE: Record<string, string> = {
  "시즌 키워드": "bg-emerald-600 text-white",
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

  const pastYears = years.filter((y) => y < PLAN_YEAR).slice(-3);
  const seasons = useMemo(() => seasonKeywords(articles, pastYears), [articles, pastYears.join(",")]);
  const ctx = { seasons, globalDays, planner, reporters, book };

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
        title="2027 월별 알리기 마스터플랜"
        desc="주차 플래너의 시즌 키워드·우리 계획, 글로벌 이슈 갭, A급 기자를 묶어 '몇 월에 어떤 브랜드를, 어떤 주제·소재로, 어떤 기자에게' 제안할지 정리합니다. 문장 틀과 기사 유형은 노션 인수인계 가이드(기획기사 6유형·보도자료 11유형·D-7 부킹)를 따릅니다."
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
                  아직 {month}월 계획이 없습니다. <b>{month}월 추천안 채우기</b>를 누르면 시즌 키워드·글로벌 갭·주차 플래너·시즌 이벤트로 초안을 만들어 드립니다.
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
                          <PlanCard key={r.id} row={r} reporters={reporters} book={book} onChange={(p) => update(r.id, p)} onRemove={() => remove(r.id)} />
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
  ctx: { seasons: ReturnType<typeof seasonKeywords>; globalDays: GlobalDay[]; planner: PlannerPlan };
  rows: PlanRow[];
}) {
  const weeks = weeksOfMonth(month);
  const seasonKw = ctx.seasons.filter((s) => weeks.includes(s.pitchWeek) && !s.isBrand).slice(0, 10);
  const gaps = new Map<string, number>();
  for (const d of ctx.globalDays)
    if (+d.date.slice(5, 7) === month) for (const i of d.issues) if (i.kr >= 0 && gapLevel(i) !== "covered") gaps.set(i.name, (gaps.get(i.name) ?? 0) + i.sources.length);
  const events = weeks.flatMap((w) => eventsInWeek(PLAN_YEAR, w));
  const plans = weeks.filter((w) => ctx.planner[w]?.topic).map((w) => `${w}주 ${ctx.planner[w].topic}`);
  const byBrand = new Map<string, number>();
  rows.forEach((r) => byBrand.set(r.brand || "미정", (byBrand.get(r.brand || "미정") ?? 0) + 1));

  return (
    <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-4">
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
  onChange,
  onRemove,
}: {
  row: PlanRow;
  reporters: ReturnType<typeof useReporters>["reporters"];
  book: AddressEntry[];
  onChange: (p: Partial<PlanRow>) => void;
  onRemove: () => void;
}) {
  const [showRec, setShowRec] = useState(false);
  const recs = useMemo(() => recommendReporters(r, reporters, book, 6), [r.keyword, r.brand, reporters, book]);
  const sel = reporters.find((x) => x.id === r.reporter);
  const internal = r.reporterName ? findAddress(book, r.reporterName, r.press) : undefined;
  const types = r.kind === "기획기사" ? FEATURE_TYPES : PR_TYPES;
  const booking = bookingDate(r);
  const input = "w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm focus:border-emerald-400 focus:outline-none";

  function redraft(patch: Partial<PlanRow>) {
    const next = { ...r, ...patch };
    const b = brandByName(next.brand) ?? CORPORATE;
    const h = draftHeadline(next.kind, next.type, b, next.keyword, next.month, next.source === "시즌 이벤트" ? next.keyword : undefined, next.source === "글로벌 갭");
    onChange({ ...patch, title: h.title, subtitle: h.subtitle, topic: topicSentence(`${next.keyword || "[주제]"} 관련 시장·고객의 변화`, b) });
  }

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
          <input value={r.keyword} onChange={(e) => onChange({ keyword: e.target.value })} className={input} />
          {r.evidence && <p className="text-[11px] leading-snug text-slate-500">근거: {r.evidence}</p>}
        </div>

        {/* 주제·헤드라인 */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-500">기획 문장 (노션 기획 문장 틀)</label>
          <textarea value={r.topic} onChange={(e) => onChange({ topic: e.target.value })} rows={2} className={`${input} resize-y`} />
          <label className="block text-[11px] font-semibold text-slate-500">가제</label>
          <input value={r.title} onChange={(e) => onChange({ title: e.target.value })} className={`${input} font-semibold`} />
          <label className="block text-[11px] font-semibold text-slate-500">부제</label>
          <input value={r.subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} className={input} />
          <input value={r.memo} onChange={(e) => onChange({ memo: e.target.value })} placeholder="메모 (담당 부서·내부 보완 과제·사진 등)" className={`${input} text-xs`} />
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
