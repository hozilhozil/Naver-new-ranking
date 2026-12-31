"use client";

import { useEffect, useMemo, useState } from "react";
import { ENTITY_BY_ID, GLOBAL_CATS, TREND_CAT } from "@/lib/globalEntities";
import { nextMonthOf, SendToPitchButton } from "@/lib/pitchPrefill";
import {
  GAP_LABEL,
  GLOBAL_START,
  gapLevel,
  gapScore,
  type GapLevel,
  type GlobalDay,
  type GlobalIssue,
  type Headline,
} from "@/lib/globalFormat";
import { downloadCsv } from "@/lib/useFashionArchive";
import { Notice, TabHeader } from "./ReportersTab";

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const dot = (date: string) => date.replaceAll("-", ".");

const GAP_STYLE: Record<GapLevel | "unknown", string> = {
  none: "bg-rose-600 text-white",
  low: "bg-amber-100 text-amber-900",
  covered: "bg-slate-100 text-slate-600",
  unknown: "bg-slate-100 text-slate-400",
};
const levelOf = (i: { kr: number; sources: string[] }): GapLevel | "unknown" => (i.kr < 0 ? "unknown" : gapLevel(i));

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`서버 응답 오류 (HTTP ${res.status})`);
  }
  if (!res.ok) throw new Error((json as { message?: string }).message ?? "불러오기 실패");
  return json as T;
}

/** 기간 보기용: 같은 이슈를 여러 날에 걸쳐 합침 */
type Agg = GlobalIssue & { days: string[]; daySources: number; recent?: number };

export default function GlobalTab() {
  const [index, setIndex] = useState<{ dates: string[]; first: string | null; last: string | null } | null>(null);
  const [mode, setMode] = useState<"day" | "range">("day");
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [days, setDays] = useState<GlobalDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<GapLevel | "all">("all");
  const [cat, setCat] = useState<string>("전체");
  const [q, setQ] = useState("");
  const [calMonth, setCalMonth] = useState("");

  useEffect(() => {
    getJson<{ dates: string[]; first: string | null; last: string | null }>("/api/archive/global")
      .then((i) => {
        setIndex(i);
        const last = i.last ?? addDays(new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10), -1);
        setDay(last);
        setTo(last);
        setFrom(addDays(last, -29));
        setCalMonth(last.slice(0, 7));
      })
      .catch((e) => {
        setError((e as Error).message);
        setLoading(false);
      });
  }, []);

  // 날짜별: 달력 표시를 위해 그 달 전체를 불러옴 / 기간별: 기간 전체
  const monthEnd = (m: string) => addDays(`${addDays(`${m}-28`, 7).slice(0, 7)}-01`, -1);
  // 날짜별 보기에서도 '최근 7일 중 며칠 화제였는지' 계산하려고 그 달 1일보다 7일 앞부터 불러옴
  const fetchFrom = mode === "day" ? (calMonth ? addDays(`${calMonth}-01`, -7) : "") : from;
  const fetchTo = mode === "day" ? (calMonth ? monthEnd(calMonth) : "") : to;
  useEffect(() => {
    if (!calMonth || !fetchFrom || !fetchTo || fetchFrom > fetchTo) return;
    setLoading(true);
    setError(null);
    getJson<{ days: GlobalDay[] }>(`/api/archive/global?from=${fetchFrom}&to=${fetchTo}`)
      .then((r) => setDays(r.days))
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [fetchFrom, fetchTo, calMonth]);

  const dayData = days.find((d) => d.date === day);

  // 화면에 보일 이슈 목록
  const issues: Agg[] = useMemo(() => {
    if (mode === "day") {
      const week = days.filter((d) => d.date <= day && d.date > addDays(day, -7));
      return (dayData?.issues ?? []).map((i) => ({
        ...i,
        days: [day],
        daySources: i.sources.length,
        recent: week.filter((d) => d.issues.some((x) => x.id === i.id)).length,
      }));
    }
    const map = new Map<string, Agg>();
    for (const d of days) {
      if (d.date < from || d.date > to) continue;
      for (const i of d.issues) {
        const a = map.get(i.id);
        if (!a) {
          map.set(i.id, { ...i, days: [d.date], daySources: i.sources.length, sources: [...i.sources], heads: [...i.heads] });
        } else {
          a.days.push(d.date);
          a.daySources += i.sources.length;
          a.n += i.n;
          a.sources = [...new Set([...a.sources, ...i.sources])];
          a.kr = a.kr < 0 || i.kr < 0 ? Math.max(a.kr, i.kr) : Math.max(a.kr, i.kr); // 국내 기사는 기간이 겹쳐 최대값 사용
          a.rank = a.rank || i.rank;
          // 같은 기사가 여러 날 잡히므로 제목 기준으로 중복 제거
          const seen = new Set(a.heads.map((h) => h[0]));
          for (const h of i.heads) if (a.heads.length < 6 && !seen.has(h[0])) (a.heads.push(h), seen.add(h[0]));
          const seenKr = new Set(a.krHeads.map((h) => h[0]));
          for (const h of i.krHeads) if (a.krHeads.length < 3 && !seenKr.has(h[0])) (a.krHeads.push(h), seenKr.add(h[0]));
        }
      }
    }
    return [...map.values()];
  }, [mode, dayData, day, days, from, to]);

  const query = q.trim().toLowerCase();
  const filtered = issues
    .filter((i) => cat === "전체" || i.cat === cat)
    .filter((i) => status === "all" || levelOf(i) === status)
    .filter(
      (i) =>
        !query ||
        i.name.toLowerCase().includes(query) ||
        i.en.toLowerCase().includes(query) ||
        i.heads.some(([t]) => t.toLowerCase().includes(query))
    )
    .sort((a, b) => gapScore(b) - gapScore(a) || b.daySources - a.daySources);
  // 트렌드는 '얼마나 여러 매체·여러 날 다뤘는지'가 기획 근거라 그 순서로
  const trendList = filtered
    .filter((i) => i.cat === TREND_CAT)
    .sort((a, b) => (b.recent ?? b.days.length) - (a.recent ?? a.days.length) || b.daySources - a.daySources || gapScore(b) - gapScore(a));
  const otherList = filtered.filter((i) => i.cat !== TREND_CAT);
  const trendPending = mode === "day" ? !!dayData && !dayData.tv : days.some((d) => d.date >= from && d.date <= to && !d.tv);

  const countBy = (lv: GapLevel) => issues.filter((i) => (cat === "전체" || i.cat === cat) && levelOf(i) === lv).length;
  const catCount = (c: string) => issues.filter((i) => i.cat === c).length;
  const biggest = [...issues].sort((a, b) => gapScore(b) - gapScore(a))[0];

  function exportCsv() {
    downloadCsv(`글로벌이슈갭_${mode === "day" ? day : `${from}_${to}`}.csv`, [
      ["상태", "이슈", "영문", "분류", "해외 매체 수", "해외 기사 수", "국내 기사 수", "네이버 랭킹 진입", "화제 날짜", "해외 대표 기사", "해외 매체"],
      ...filtered.map((i) => [
        levelOf(i) === "unknown" ? "확인 실패" : GAP_LABEL[levelOf(i) as GapLevel],
        i.name,
        i.en,
        i.cat,
        i.sources.length,
        i.n,
        i.kr < 0 ? "" : i.kr,
        i.rank ? "O" : "",
        i.days.join(" "),
        i.heads[0]?.[0] ?? "",
        i.sources.join(", "),
      ]),
    ]);
  }

  const pickDay = (d: string) => {
    setMode("day");
    setDay(d);
    setCalMonth(d.slice(0, 7));
  };
  const min = index?.first ?? GLOBAL_START;
  const max = index?.last ?? "";
  const empty = index !== null && index.dates.length === 0;
  const chip = (on: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium ${on ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`;
  const dateInput = "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm";

  return (
    <div>
      <TabHeader
        title="글로벌 이슈 갭"
        desc="해외(영어권) 패션 기사에서 뜨는 트렌드·소비 키워드(듀프, 코스트 퍼 웨어 등)와 브랜드·인물·행사 이슈를 찾고, 같은 시기 국내 기사 수와 비교해 '해외에선 화제인데 국내엔 덜 알려진' 소재를 보여 줍니다. 2025년 1월 1일부터 매일 업데이트됩니다."
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg bg-slate-100 p-1">
            {(["day", "range"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
              >
                {m === "day" ? "날짜별" : "기간별"}
              </button>
            ))}
          </div>
          {mode === "day" ? (
            <div className="flex items-center gap-1.5">
              <button className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={!day || day <= min} onClick={() => { const d = addDays(day, -1); setDay(d); setCalMonth(d.slice(0, 7)); }}>◀</button>
              <input type="date" className={dateInput} value={day} min={min} max={max} onChange={(e) => { if (e.target.value) { setDay(e.target.value); setCalMonth(e.target.value.slice(0, 7)); } }} />
              <button className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={!day || day >= max} onClick={() => { const d = addDays(day, 1); setDay(d); setCalMonth(d.slice(0, 7)); }}>▶</button>
              {day && <span className="text-sm text-slate-500">({WEEKDAY[dow(day)]})</span>}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <input type="date" className={dateInput} value={from} min={min} max={max} onChange={(e) => e.target.value && setFrom(e.target.value)} />
              <span className="text-slate-400">~</span>
              <input type="date" className={dateInput} value={to} min={min} max={max} onChange={(e) => e.target.value && setTo(e.target.value)} />
              {([["7", "최근 7일"], ["30", "최근 30일"], ["90", "최근 90일"], ["2025", "2025년"], ["2026", "2026년"]] as const).map(([k, l]) => (
                <button
                  key={k}
                  className={chip(false)}
                  onClick={() => {
                    if (k.length === 4) {
                      setFrom(`${k}-01-01` < min ? min : `${k}-01-01`);
                      setTo(`${k}-12-31` > max ? max : `${k}-12-31`);
                    } else {
                      setTo(max);
                      setFrom(addDays(max, -(+k - 1)));
                    }
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="이슈·브랜드·영문 제목 검색"
            className="w-52 rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
          <button onClick={exportCsv} disabled={!filtered.length} className="ml-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            엑셀(CSV) 내려받기
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400">국내 보도</span>
            <button className={chip(status === "all")} onClick={() => setStatus("all")}>전체</button>
            {(["none", "low", "covered"] as const).map((lv) => (
              <button key={lv} className={chip(status === lv)} onClick={() => setStatus(status === lv ? "all" : lv)}>
                {GAP_LABEL[lv]} <span className="opacity-60">{countBy(lv)}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400">분류</span>
            <button className={chip(cat === "전체")} onClick={() => setCat("전체")}>전체</button>
            {GLOBAL_CATS.map((c) =>
              catCount(c) ? (
                <button key={c} className={chip(cat === c)} onClick={() => setCat(cat === c ? "전체" : c)}>
                  {c} <span className="opacity-60">{catCount(c)}</span>
                </button>
              ) : null
            )}
          </div>
        </div>
      </TabHeader>

      <div className="mx-auto flex max-w-[1600px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 space-y-4">
          {empty && (
            <Notice tone="amber">
              아직 수집된 글로벌 이슈가 없습니다. GitHub 저장소 → Actions → &lsquo;글로벌 이슈 갭&rsquo; → Run workflow(mode=backfill)를 실행하면 최근 날짜부터 2025년 1월 1일까지 채워집니다.
            </Notice>
          )}
          {error && <Notice tone="red">불러오지 못했습니다: {error}</Notice>}

          {/* 요약 */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Stat
              label={mode === "day" ? "해외 화제 이슈" : "기간 내 해외 화제 이슈"}
              value={`${issues.length}개`}
              sub={`트렌드 ${issues.filter((i) => i.cat === TREND_CAT).length} · 브랜드·산업 ${issues.filter((i) => i.cat !== TREND_CAT).length}${mode === "day" && dayData ? ` · 해외 기사 ${dayData.total}건` : ""}`}
            />
            <Stat label="국내 미보도" value={`${countBy("none")}개`} sub="같은 시기 국내 기사 0건" tone="rose" />
            <Stat label="국내 보도 적음" value={`${countBy("low")}개`} sub="국내 기사 3건 이하 또는 해외 매체 수의 절반 미만" tone="amber" />
            <Stat label="갭이 가장 큰 이슈" value={biggest ? biggest.name : "—"} sub={biggest ? `해외 ${biggest.sources.length}개 매체 · 국내 ${Math.max(0, biggest.kr)}건` : ""} />
          </div>

          {loading ? (
            <p className="py-20 text-center text-sm text-slate-500">불러오는 중…</p>
          ) : mode === "day" && !dayData && !empty ? (
            <p className="py-20 text-center text-sm text-slate-500">{dot(day)} 데이터가 아직 수집되지 않았습니다. 오른쪽 달력에서 수집된 날짜를 골라 주세요.</p>
          ) : (
            <div className="space-y-6">
              {(cat === "전체" || cat === TREND_CAT) && (
                <IssueSection
                  title="트렌드·소비 키워드"
                  desc="브랜드가 아니라 '현상'이라 기획 소재로 바로 쓰기 좋은 것들입니다. 여러 날·여러 매체에서 이어지는 키워드일수록 위에 둡니다."
                  empty={trendPending ? "이 기간은 트렌드 사전이 들어가기 전에 수집된 날짜가 섞여 있습니다. 과거 날짜는 매일 자동으로 30일씩(최근 날짜부터) 채워지고, 바로 채우려면 Actions → '글로벌 이슈 갭' → mode=backfill을 실행하면 됩니다." : "이 기간에 잡힌 트렌드 키워드가 없습니다."}
                >
                  {trendList.map((i) => (
                    <IssueCard key={i.id} issue={i} mode={mode} onPickDay={pickDay} />
                  ))}
                </IssueSection>
              )}
              {cat !== TREND_CAT && (
                <IssueSection title="브랜드·인물·행사·산업 이슈" desc="해외 매체 2곳 이상이 다룬 브랜드·디자이너·행사·정책 이슈입니다. 국내 보도가 적은 순서로 둡니다." empty="조건에 맞는 이슈가 없습니다.">
                  {otherList.map((i) => (
                    <IssueCard key={i.id} issue={i} mode={mode} onPickDay={pickDay} />
                  ))}
                </IssueSection>
              )}
            </div>
          )}
        </div>

        {/* 달력 */}
        <aside className="w-full shrink-0 space-y-4 lg:sticky lg:top-44 lg:w-80">
          <GapCalendar
            month={calMonth}
            days={days}
            selected={mode === "day" ? day : ""}
            min={min}
            max={max}
            onMonth={(m) => setCalMonth(m)}
            onPick={(d) => {
              setMode("day");
              setDay(d);
            }}
          />
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-500 shadow-sm">
            <p className="mb-1 font-semibold text-slate-700">이렇게 판단합니다</p>
            <p>① Google 뉴스 영어판에서 그날 패션 기사를 모읍니다. 산업 뉴스 검색어와 함께 보그·후 왓 웨어·BoF 같은 트렌드 매체, 트렌드 표현(status dupe, cost per wear 등)으로도 따로 찾습니다.</p>
            <p className="mt-1">② 사전에 등록된 트렌드 키워드(하루 최대 10개, 매체 1곳 이상)와 브랜드·디자이너·행사·이슈(최대 15개, 매체 2곳 이상)별로 묶습니다.</p>
            <p className="mt-1">③ 같은 이슈를 Google 뉴스 한국판에서 그날 전날~3일 뒤까지 검색해 국내 기사 수를 셉니다(최대 100건).</p>
            <p className="mt-1">④ 국내 기사 0건이면 &lsquo;미보도&rsquo;, 3건 이하이거나 해외 매체 수의 절반에 못 미치면 &lsquo;보도 적음&rsquo;입니다. 최근 5일은 국내 기사가 뒤늦게 나올 수 있어 매일 다시 확인합니다.</p>
            <p className="mt-1">트렌드 키워드는 국내에서 실제로 부르는 말(예: 듀프, 코스트 퍼 웨어)로 국내 기사를 셉니다. 사전은 lib/globalEntities.ts에서 추가할 수 있습니다.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ---------------- 이슈 카드 ---------------- */
function IssueCard({ issue: i, mode, onPickDay }: { issue: Agg; mode: "day" | "range"; onPickDay: (d: string) => void }) {
  const lv = levelOf(i);
  const [open, setOpen] = useState(false);
  const heads = open ? i.heads : i.heads.slice(0, 3);
  const desc = ENTITY_BY_ID.get(i.id)?.desc;
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-2 py-0.5 text-xs font-bold ${GAP_STYLE[lv]}`}>{lv === "unknown" ? "국내 확인 실패" : GAP_LABEL[lv]}</span>
        <h3 className="text-lg font-bold">{i.name}</h3>
        <span className="text-sm text-slate-400">{i.en}</span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{i.cat}</span>
        {mode === "day" && (i.recent ?? 0) >= 3 && (
          <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-700" title="최근 7일 중 화제였던 날 수">
            7일 중 {i.recent}일 화제 · 지속
          </span>
        )}
        {mode === "range" && i.days.length >= 3 && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-700">{i.days.length}일 지속</span>}
        {i.rank && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">네이버 랭킹 진입</span>}
        <span className="ml-auto text-sm tabular-nums text-slate-600">
          해외 <b className="text-slate-900">{i.sources.length}</b>개 매체 · 기사 {i.n}건
          <span className="mx-1.5 text-slate-300">|</span>
          국내 <b className={lv === "none" ? "text-rose-600" : "text-slate-900"}>{i.kr < 0 ? "?" : i.kr}</b>건
          <span className="ml-2 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-white">갭 {gapScore(i)}</span>
        </span>
        <SendToPitchButton
          prefill={{
            headline: `해외에서 뜨는 '${i.name}'`,
            memo: [
              `[글로벌 이슈] ${i.name} (${i.en}) · 해외 ${i.sources.length}개 매체 · 국내 ${i.kr < 0 ? "확인 실패" : `${i.kr}건`}${desc ? ` · ${desc}` : ""}`,
              ...i.heads.slice(0, 3).map((h) => `- ${h[0]}${h[1] ? ` (${h[1]})` : ""}`),
            ].join("\n"),
            release: nextMonthOf(),
          }}
        />
      </div>

      {desc && <p className="mt-1.5 text-sm text-slate-600">{desc}</p>}

      {mode === "range" && (
        <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
          화제 {i.days.length}일:
          {i.days.slice(0, 12).map((d) => (
            <button key={d} onClick={() => onPickDay(d)} className="rounded bg-slate-100 px-1.5 py-0.5 tabular-nums hover:bg-slate-200">
              {d.slice(5).replace("-", ".")}
            </button>
          ))}
          {i.days.length > 12 && <span>외 {i.days.length - 12}일</span>}
        </div>
      )}

      <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-slate-500">해외 기사</p>
          <ul className="space-y-1">
            {heads.map((h, k) => (
              <HeadRow key={k} h={h} translate />
            ))}
          </ul>
          {i.heads.length > 3 && (
            <button onClick={() => setOpen(!open)} className="mt-1 text-xs text-slate-500 hover:text-slate-800">
              {open ? "접기" : `해외 기사 ${i.heads.length - 3}건 더 보기`}
            </button>
          )}
          <p className="mt-1.5 line-clamp-2 break-words text-[11px] text-slate-400" title={i.sources.join(", ")}>
            매체 {i.sources.length}곳: {i.sources.join(", ")}
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="mb-1 text-xs font-semibold text-slate-500">국내 기사 (같은 시기)</p>
          {i.krHeads.length ? (
            <ul className="space-y-1">
              {i.krHeads.map((h, k) => (
                <HeadRow key={k} h={h} />
              ))}
            </ul>
          ) : (
            <p className="text-xs text-rose-600">{i.kr < 0 ? "국내 기사 확인에 실패했습니다. 다음 업데이트 때 다시 확인합니다." : "같은 시기 국내 기사가 없습니다."}</p>
          )}
          <a
            href={`https://search.naver.com/search.naver?where=news&query=${encodeURIComponent(i.name)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-xs font-medium text-emerald-700 hover:underline"
          >
            네이버 뉴스에서 &lsquo;{i.name}&rsquo; 직접 확인 →
          </a>
        </div>
      </div>
    </article>
  );
}

function IssueSection({ title, desc, empty, children }: { title: string; desc: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-bold text-slate-900">
          {title} <span className="text-sm font-medium text-slate-400">{children.length}</span>
        </h2>
        <p className="text-xs text-slate-500">{desc}</p>
      </div>
      {children.length ? <div className="space-y-3">{children}</div> : <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">{empty}</p>}
    </section>
  );
}

function HeadRow({ h: [title, source, link], translate }: { h: Headline; translate?: boolean }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      <a href={link} target="_blank" rel="noopener noreferrer" className="flex-1 text-slate-700 hover:underline">
        {title} <span className="text-xs text-slate-400">— {source}</span>
      </a>
      {translate && (
        <a
          href={`https://translate.google.com/?sl=auto&tl=ko&text=${encodeURIComponent(title)}&op=translate`}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded border border-slate-200 px-1.5 text-[11px] text-slate-500 hover:bg-slate-50"
        >
          번역
        </a>
      )}
    </li>
  );
}

/* ---------------- 달력: 날짜별 국내 미보도·보도 적음 이슈 수 ---------------- */
// 한 가지 색(장미색)의 진하기로 갭 이슈 수를 표시 (순차 색상)
const HEAT = ["bg-rose-50 text-rose-900", "bg-rose-100 text-rose-900", "bg-rose-200 text-rose-950", "bg-rose-400 text-white", "bg-rose-600 text-white"];

function GapCalendar({
  month,
  days,
  selected,
  min,
  max,
  onMonth,
  onPick,
}: {
  month: string;
  days: GlobalDay[];
  selected: string;
  min: string;
  max: string;
  onMonth: (m: string) => void;
  onPick: (d: string) => void;
}) {
  if (!month) return null;
  const first = `${month}-01`;
  const lastDay = addDays(`${addDays(`${month}-28`, 7).slice(0, 7)}-01`, -1);
  const cells: (string | null)[] = Array(dow(first)).fill(null);
  for (let d = first; d <= lastDay; d = addDays(d, 1)) cells.push(d);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const gapCount = (d: GlobalDay) => d.issues.filter((i) => i.kr >= 0 && gapLevel(i) !== "covered").length;
  const prev = addDays(first, -1).slice(0, 7);
  const next = addDays(lastDay, 1).slice(0, 7);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center">
        <button disabled={prev < min.slice(0, 7)} onClick={() => onMonth(prev)} className="rounded px-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30">◀</button>
        <h3 className="flex-1 text-center font-semibold">{month.slice(0, 4)}년 {+month.slice(5)}월</h3>
        <button disabled={!max || next > max.slice(0, 7)} onClick={() => onMonth(next)} className="rounded px-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30">▶</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
        {WEEKDAY.map((w) => (
          <div key={w} className="py-1 text-slate-400">{w}</div>
        ))}
        {cells.map((d, k) => {
          if (!d) return <div key={k} />;
          const data = byDate.get(d);
          const n = data ? gapCount(data) : 0;
          const heat = HEAT[Math.min(HEAT.length - 1, n === 0 ? 0 : n <= 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4)];
          return (
            <button
              key={d}
              disabled={!data}
              onClick={() => onPick(d)}
              title={data ? `${d} · 국내 미보도·보도 적음 ${n}개 / 이슈 ${data.issues.length}개` : `${d} · 수집 전`}
              className={`flex aspect-square flex-col items-center justify-center rounded-md ${
                data ? heat : "border border-dashed border-slate-200 text-slate-300"
              } ${selected === d ? "ring-2 ring-slate-900 ring-offset-1" : ""}`}
            >
              <span className="font-medium">{+d.slice(8)}</span>
              {data && n > 0 && <span className="text-[9px] leading-none opacity-80">{n}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">
        <span>국내 미보도·적음 이슈 수</span>
        <span className="ml-auto">적음</span>
        {HEAT.map((h, k) => (
          <span key={k} className={`h-3 w-3 rounded-sm ${h.split(" ")[0]}`} />
        ))}
        <span>많음</span>
      </div>
    </section>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "rose" | "amber" }) {
  const color = tone === "rose" ? "text-rose-600" : tone === "amber" ? "text-amber-700" : "text-slate-900";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 truncate text-2xl font-bold tracking-tight ${color}`}>{value}</div>
      <div className="mt-1 truncate text-xs text-slate-500">{sub}</div>
    </div>
  );
}
