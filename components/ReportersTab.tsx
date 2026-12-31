"use client";

import { useEffect, useMemo, useState } from "react";
import { REPORTER_KINDS, reporterRanking, type Reporter, type ReporterKind } from "@/lib/insights";
import { downloadCsv, useFashionArchive, useLocalStore } from "@/lib/useFashionArchive";
import { subscriberLabel } from "@/lib/subscribers";
import { TONE_LABEL } from "@/lib/sentiment";
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_STYLE, categoryFromGroup, categoryOf, type Category } from "@/lib/pressCategories";
import { BEAT_FILTERS, BEAT_STALE_DAYS, buildCpIndex, cpCodeOf, daysSince, matchBeat, sameFamily, useBeatList, type BeatEntry, type BeatTags } from "@/lib/beatList";

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

export type Contact = { id: string; date: string; note: string; result: "대기" | "보도" | "미보도" };
export const CONTACT_KEY = "naver-ranking:contacts";

export function GradeBadge({ grade }: { grade: Reporter["grade"] }) {
  const cls =
    grade === "A" ? "bg-emerald-600 text-white" : grade === "B" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500";
  return <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${cls}`}>{grade}</span>;
}

export function Chips({ items, tone = "slate" }: { items: [string, number][]; tone?: "slate" | "emerald" }) {
  if (!items.length) return <span className="text-xs text-slate-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {items.map(([k, n]) => (
        <span
          key={k}
          className={`rounded px-1.5 py-0.5 text-[11px] ${tone === "emerald" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
        >
          {k} <span className="opacity-60">{n}</span>
        </span>
      ))}
    </span>
  );
}

/** 기자 랭킹 계산 (플래너에서도 사용) */
export function useReporters() {
  const data = useFashionArchive();
  const reporters = useMemo(() => (data.last ? reporterRanking(data.rows, data.last) : []), [data.rows, data.last]);
  return { ...data, reporters };
}

export default function ReportersTab() {
  const { loading, error, reporters, bylineCoverage, rows } = useReporters();
  const [grade, setGrade] = useState<"전체" | "A" | "B" | "C">("전체");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"score" | "count" | "recent">("score");
  const [openId, setOpenId] = useState<string | null>(null);
  const [contacts] = useLocalStore<Contact[]>(CONTACT_KEY, []);
  const beat = useBeatList();
  const [beatOnly, setBeatOnly] = useState(false);
  const [beatFilter, setBeatFilter] = useState<string | null>(null);
  // 매체 유형(종합지·경제지·방송…)과 네이버 CP 여부
  const [cat, setCat] = useState<Category | null>(null);
  const [cpOnly, setCpOnly] = useState(false);
  const [kind, setKind] = useState<ReporterKind | null>(null); // 기사 유형 필터
  const presses = usePressList();
  const cpIdx = useMemo(() => buildCpIndex(presses), [presses]);
  const entryType = (e: BeatEntry) => {
    const code = cpCodeOf(cpIdx, e.press);
    return { code, cat: code ? categoryOf(code) : categoryFromGroup(e.group) };
  };
  // 랭킹 기자 ↔ 출입기자 명단 (이름·매체가 모두 같을 때만)
  const beatOf = useMemo(() => {
    const m = new Map<string, { e: BeatEntry; t: BeatTags }>();
    for (const r of reporters) {
      const x = matchBeat(beat.index, r.name, r.pressName);
      if (x) m.set(r.id, x);
    }
    return m;
  }, [reporters, beat.index]);
  const filterFn = BEAT_FILTERS.find((f) => f.id === beatFilter)?.test;
  const beatPass = (id: string) => {
    const b = beatOf.get(id);
    if ((beatOnly || filterFn) && !b) return false;
    return !filterFn || filterFn(b!.t);
  };

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return reporters
      .filter((r) => grade === "전체" || r.grade === grade)
      .filter((r) => beatPass(r.id))
      .filter((r) => !cat || categoryOf(r.pressCode) === cat)
      .filter((r) => !kind || r.kind === kind)
      .filter(
        (r) =>
          !query ||
          r.name.includes(query) ||
          r.pressName.toLowerCase().includes(query) ||
          r.keywords.some(([k]) => k.toLowerCase().includes(query)) ||
          r.brands.some(([k]) => k.toLowerCase().includes(query)) ||
          r.corners.some(([k]) => k.toLowerCase().includes(query)) ||
          (beatOf.get(r.id)?.e.beat ?? "").includes(query)
      )
      .sort((a, b) =>
        sort === "count" ? b.count - a.count : sort === "recent" ? (a.lastDate < b.lastDate ? 1 : -1) : b.score - a.score
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reporters, grade, q, sort, beatOf, beatOnly, beatFilter, cat, kind]);

  // 랭킹 기록이 아직 없는 출입기자 (출입기자만 보기·담당 필터일 때 아래에 따로 표시)
  const beatNoRank = useMemo(() => {
    if (!beat.rows.length || (!beatOnly && !filterFn)) return [];
    const used = new Set([...beatOf.values()].map((x) => x.e));
    const query = q.trim();
    return [...beat.index.values()]
      .flat()
      .filter((x) => !used.has(x.e) && (!filterFn || filterFn(x.t)))
      .filter((x) => {
        const t = entryType(x.e);
        return (!cat || t.cat === cat) && (!cpOnly || !!t.code);
      })
      .filter((x) => !query || x.e.name.includes(query) || x.e.press.includes(query) || x.e.beat.includes(query))
      .map((x) => x.e);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat.rows, beat.index, beatOf, beatOnly, beatFilter, q, cat, cpOnly, cpIdx]);
  const beatCount = (id: string) => [...beat.index.values()].flat().filter((x) => BEAT_FILTERS.find((f) => f.id === id)!.test(x.t)).length;

  const gradeCount = (g: Reporter["grade"]) => reporters.filter((r) => r.grade === g).length;
  const open = reporters.find((r) => r.id === openId) ?? null;
  const contactCount = (id: string) => contacts.filter((c) => c.id === id).length;

  function exportList() {
    downloadCsv("A급기자_후보.csv", [
      ["등급", "기자", "매체", "매체 유형", "네이버 CP", "출입기자", "NEW 담당", "점수", "랭킹 기사", "Top3", "평균 순위", "최근 랭킹", "코너", "주력 키워드", "다룬 브랜드", "이랜드 기사(긍/부/중)", "최근 기사 URL"],
      ...list.map((r) => [
        r.grade,
        r.name,
        r.pressName,
        CATEGORY_LABEL[categoryOf(r.pressCode)],
        "CP",
        beatOf.has(r.id) ? "출입" : "",
        beatOf.get(r.id)?.e.beat ?? "",
        r.score,
        r.count,
        r.top3,
        r.avgRank.toFixed(1),
        r.lastDate,
        r.corners.map(([c]) => `[${c}]`).join(" "),
        r.keywords.map(([k]) => k).join(", "),
        r.brands.map(([k]) => k).join(", "),
        `${r.elandTone.pos}/${r.elandTone.neg}/${r.elandTone.neu}`,
        r.articles[0]?.url ?? "",
      ]),
    ]);
  }

  return (
    <div>
      <TabHeader
        storage={[{ kind: "local", what: "출입명단·연락 기록·메모" }]}
        title="A급 기자 찾기"
        desc="패션 랭킹 기사를 쓴 기자를 랭킹 진입 횟수·순위·매체 구독자 규모·최근 90일 활동·꾸준함·기획 코너 운영으로 점수화했습니다. 상위 10%가 A급, 다음 25%가 B급입니다."
      >
        <div className="flex flex-wrap items-center gap-2">
          {(["전체", "A", "B", "C"] as const).map((g) => (
            <button
              key={g}
              onClick={() => setGrade(g)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${grade === g ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
            >
              {g === "전체" ? `전체 ${reporters.length}` : `${g}급 ${gradeCount(g)}`}
            </button>
          ))}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="기자·매체·키워드·브랜드·코너 검색"
            className="w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="score">점수순</option>
            <option value="count">랭킹 기사 많은 순</option>
            <option value="recent">최근 활동순</option>
          </select>
          <button onClick={exportList} disabled={!list.length} className="ml-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            기자 목록 엑셀(CSV)
          </button>
          <button
            onClick={() =>
              downloadCsv("기자_연락기록.csv", [
                ["날짜", "기자", "매체", "결과", "메모"],
                ...contacts.map((c) => {
                  const r = reporters.find((x) => x.id === c.id);
                  const [name, code] = c.id.split("|");
                  return [c.date, name, r?.pressName ?? code, c.result, c.note];
                }),
              ])
            }
            disabled={!contacts.length}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            연락 기록 내보내기 {contacts.length ? `(${contacts.length})` : ""}
          </button>
        </div>
      </TabHeader>

      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        {loading && <p className="py-20 text-center text-sm text-slate-500">데이터를 불러오는 중…</p>}
        {error && <Notice tone="red">불러오지 못했습니다: {error}</Notice>}
        {!loading && !error && (
          <>
            <Notice tone={bylineCoverage < 0.8 ? "amber" : "slate"}>
              저장된 패션 랭킹 기사 {rows.length.toLocaleString()}건 중 <b>{Math.round(bylineCoverage * 100)}%</b>의 기자명을 확인했습니다.
              {bylineCoverage < 0.8 && " 기자명은 매일 자동으로 300건씩 채워지며, Actions에서 mode=bylines로 실행하면 더 빨리 채울 수 있습니다."}
              {" "}기자 이메일은 공개 저장소에 쌓이지 않도록 저장하지 않습니다. 프로필의 &lsquo;최근 기사 원문&rsquo;에서 확인하세요.
            </Notice>

            <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500" title="기자가 쓴 패션 랭킹 기사 중 가장 많은 유형. 대문·면탑 기획기사는 '산업·유통'형이 맞습니다">기사 유형</span>
              <button onClick={() => setKind(null)} className={`rounded-full px-2.5 py-1 font-medium ${!kind ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>전체</button>
              {REPORTER_KINDS.map((k) => (
                <button key={k} onClick={() => setKind(kind === k ? null : k)} className={`rounded-full px-2.5 py-1 font-medium ${kind === k ? "bg-slate-900 text-white" : KIND_STYLE[k] + " hover:opacity-80"}`}>
                  {k} {reporters.filter((r) => r.kind === k).length}
                </button>
              ))}
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500">매체 유형</span>
              {CATEGORIES.filter((c) => reporters.some((r) => categoryOf(r.pressCode) === c)).map((c) => (
                <button
                  key={c}
                  onClick={() => setCat(cat === c ? null : c)}
                  className={`rounded-full px-2.5 py-1 ${cat === c ? "bg-slate-900 text-white" : `${CATEGORY_STYLE[c]} hover:opacity-80`}`}
                >
                  {CATEGORY_LABEL[c]} <span className="opacity-60">{reporters.filter((r) => categoryOf(r.pressCode) === c).length}</span>
                </button>
              ))}
              <span className="ml-1 text-[11px] text-slate-400">랭킹은 네이버 CP(콘텐츠 제휴) 언론사 기사만 집계되므로, 아래 랭킹 기자는 모두 CP사 소속입니다.</span>
            </div>

            <BeatPanel beat={beat} matched={beatOf.size} cpCount={beat.rows.filter((e) => cpCodeOf(cpIdx, e.press)).length} />
            {beat.rows.length > 0 && reporters.length > 0 && <BeatInsights reporters={reporters} beat={beat} beatOf={beatOf} onOpen={setOpenId} />}
            {beat.rows.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  onClick={() => setBeatOnly(!beatOnly)}
                  className={`rounded-full px-3 py-1 font-medium ${beatOnly ? "bg-amber-500 text-white" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}
                >
                  ★ 출입기자만 보기
                </button>
                <span className="mx-1 text-slate-300">|</span>
                <span className="text-slate-500">NEW 담당</span>
                {BEAT_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setBeatFilter(beatFilter === f.id ? null : f.id)}
                    className={`rounded-full px-2.5 py-1 ${beatFilter === f.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                  >
                    {f.label} <span className="opacity-60">{beatCount(f.id)}</span>
                  </button>
                ))}
              </div>
            )}

            {reporters.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-500">아직 기자명이 수집되지 않았습니다. 다음 자동 수집 후 다시 확인해 주세요.</p>
            ) : (
              <>
                {/* A급 카드 */}
                {grade !== "B" && grade !== "C" && !q && (
                  <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {reporters
                      .filter((r) => r.grade === "A" && beatPass(r.id))
                      .slice(0, 8)
                      .map((r, i) => (
                        <button
                          key={r.id}
                          onClick={() => setOpenId(r.id)}
                          className="rounded-xl border border-emerald-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-400 hover:shadow"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-emerald-600">#{i + 1}</span>
                            <span className="text-base font-bold">{r.name}</span>
                            <span className="text-sm text-slate-500">{r.pressName}</span>
                            <PressType code={r.pressCode} />
                            {beatOf.has(r.id) && <BeatBadge b={beatOf.get(r.id)!.e} />}
                            <KindBadge r={r} />
                            <span className="ml-auto text-xs text-slate-400">{r.score}점</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            랭킹 {r.count}건 · Top3 {r.top3}건 · 평균 최고 {r.avgRank.toFixed(1)}위 · 최근 {r.lastDate.slice(5).replace("-", ".")}
                          </p>
                          <div className="mt-2">
                            <Chips items={r.keywords.slice(0, 5)} tone="emerald" />
                          </div>
                          {r.corners.length > 0 && <p className="mt-2 truncate text-xs text-slate-500">코너 {r.corners.map(([c]) => `[${c}]`).join(" ")}</p>}
                        </button>
                      ))}
                  </div>
                )}

                {/* 전체 표 */}
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                  <table className="w-full min-w-[1000px] text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">등급</th>
                        <th className="px-3 py-2.5">기자 · 매체</th>
                        <th className="px-3 py-2.5 text-right">점수</th>
                        <th className="px-3 py-2.5 text-right">랭킹 기사</th>
                        <th className="px-3 py-2.5 text-right">Top3</th>
                        <th className="px-3 py-2.5 text-right">평균 순위</th>
                        <th className="px-3 py-2.5">최근 랭킹</th>
                        <th className="px-3 py-2.5">주력 키워드</th>
                        <th className="px-3 py-2.5">이랜드 기사</th>
                        <th className="px-3 py-2.5">연락</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {list.map((r) => (
                        <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer hover:bg-slate-50">
                          <td className="px-3 py-2.5"><GradeBadge grade={r.grade} /></td>
                          <td className="px-3 py-2.5">
                            <span className="font-semibold">{r.name}</span> <span className="text-slate-500">{r.pressName}</span>
                            <PressType code={r.pressCode} />
                            {beatOf.has(r.id) && <BeatBadge b={beatOf.get(r.id)!.e} />}
                            {subscriberLabel(r.pressName) && <span className="ml-1 text-[11px] text-emerald-700">구독 {subscriberLabel(r.pressName)}</span>}
                            {r.corners.length > 0 && <div className="truncate text-[11px] text-slate-400">{r.corners.slice(0, 2).map(([c]) => `[${c}]`).join(" ")}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.score}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{r.count}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{r.top3}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{r.avgRank.toFixed(1)}</td>
                          <td className="px-3 py-2.5 tabular-nums text-slate-600">{r.lastDate.replaceAll("-", ".")}</td>
                          <td className="px-3 py-2.5"><Chips items={r.keywords.slice(0, 3)} /></td>
                          <td className="px-3 py-2.5 text-xs tabular-nums">
                            {r.elandTone.pos + r.elandTone.neg + r.elandTone.neu === 0 ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <>
                                <span className="text-sky-700">긍{r.elandTone.pos}</span> <span className="text-rose-700">부{r.elandTone.neg}</span>{" "}
                                <span className="text-slate-500">중{r.elandTone.neu}</span>
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-500">{contactCount(r.id) ? `${contactCount(r.id)}회` : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {beatNoRank.length > 0 && (
                  <div className="mt-6">
                    <div className="mb-1 flex items-center gap-2">
                      <label className="flex items-center gap-1 text-xs text-slate-600">
                        <input type="checkbox" checked={cpOnly} onChange={(e) => setCpOnly(e.target.checked)} /> 네이버 CP사만
                      </label>
                      <span className="text-[11px] text-slate-400">CP가 아닌 매체 기사는 네이버 랭킹에 잡히지 않아, 이 표에 남는 것이 정상입니다.</span>
                    </div>
                    <h3 className="mb-2 text-sm font-semibold text-slate-700">
                      랭킹 기록이 아직 없는 출입기자 <span className="font-normal text-slate-500">{beatNoRank.length}명 · 패션 랭킹 기사에서 이름이 확인되지 않은 기자</span>
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                      <table className="w-full min-w-[700px] text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                          <tr>
                            <th className="px-3 py-2">매체 유형</th>
                            <th className="px-3 py-2">네이버</th>
                            <th className="px-3 py-2">매체 · 부서</th>
                            <th className="px-3 py-2">기자</th>
                            <th className="px-3 py-2">NEW 담당</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {beatNoRank.slice(0, 300).map((e, i) => {
                            const t = entryType(e);
                            return (
                            <tr key={i}>
                              <td className="px-3 py-2"><CatBadge c={t.cat} title={e.group ? `공유판 구분: ${e.group}` : undefined} /></td>
                              <td className="px-3 py-2"><CpBadge cp={!!t.code} /></td>
                              <td className="px-3 py-2">{e.press.split("\n")[0]} <span className="text-xs text-slate-400">{e.dept}</span></td>
                              <td className="px-3 py-2"><span className="font-medium">{e.name}</span> <span className="text-xs text-slate-500">{e.title}</span></td>
                              <td className="px-3 py-2 text-xs text-slate-600">{e.beat}</td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {beatNoRank.length > 300 && <p className="mt-1 text-xs text-slate-400">앞의 300명만 표시합니다. 검색이나 NEW 담당 필터로 좁혀 보십시오.</p>}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {open && <ReporterDrawer reporter={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/* ---------------- 기자 프로필 (오른쪽 패널) ---------------- */
export function ReporterDrawer({ reporter: r, onClose }: { reporter: Reporter; onClose: () => void }) {
  const [contacts, setContacts] = useLocalStore<Contact[]>(CONTACT_KEY, []);
  const mine = contacts.filter((c) => c.id === r.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const [date, setDate] = useState(() => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [result, setResult] = useState<Contact["result"]>("대기");
  const maxDay = Math.max(1, ...r.weekday);
  const toneTotal = r.tone.pos + r.tone.neg + r.tone.neu || 1;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <div className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <GradeBadge grade={r.grade} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">
              {r.name} <span className="text-base font-normal text-slate-500">{r.pressName}</span>
            </h2>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              <CatBadge c={categoryOf(r.pressCode)} /> <CpBadge cp />
            </p>
            <DrawerBeat name={r.name} press={r.pressName} />
            <p className="text-xs text-slate-500">
              {r.score}점 · 랭킹 기사 {r.count}건(중복 제외) · Top3 {r.top3}건 · 기사별 최고 순위 평균 {r.avgRank.toFixed(1)}위 · 최근 90일 {r.recent90}건 · {r.weeks}개 주에 걸쳐 활동
            </p>
          </div>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">✕</button>
        </div>

        <div className="space-y-5 px-5 py-4">
          {r.articles[0] && (
            <a
              href={r.articles[0].url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 hover:bg-emerald-100"
            >
              연락처(이메일)는 최근 기사 원문 하단에서 확인 → <span className="font-medium">{r.articles[0].title}</span>
            </a>
          )}

          <Section title="주력 키워드"><Chips items={r.keywords} tone="emerald" /></Section>
          <Section title="다룬 브랜드"><Chips items={r.brands} /></Section>
          <Section title="코너 · 말머리"><Chips items={r.corners.map(([c, n]) => [`[${c}]`, n] as [string, number])} /></Section>

          <div className="grid grid-cols-2 gap-4">
            <Section title="랭킹 기사 요일">
              <div className="flex h-20 items-end gap-1.5">
                {r.weekday.map((n, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${WEEKDAY[i]}요일 ${n}건`}>
                    <div className="w-full rounded-t bg-emerald-500" style={{ height: `${(n / maxDay) * 56}px`, minHeight: n ? 3 : 0 }} />
                    <span className="text-[10px] text-slate-500">{WEEKDAY[i]}</span>
                  </div>
                ))}
              </div>
            </Section>
            <Section title="논조">
              {(["pos", "neg", "neu"] as const).map((t) => (
                <div key={t} className="mb-1 flex items-center gap-2 text-xs">
                  <span className="w-8 text-slate-500">{TONE_LABEL[t]}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded bg-slate-100">
                    <div
                      className={t === "pos" ? "h-full bg-sky-500" : t === "neg" ? "h-full bg-rose-500" : "h-full bg-slate-400"}
                      style={{ width: `${(r.tone[t] / toneTotal) * 100}%` }}
                    />
                  </div>
                  <span className="w-6 text-right tabular-nums text-slate-600">{r.tone[t]}</span>
                </div>
              ))}
              <p className="mt-1 text-[11px] text-slate-500">
                이랜드 기사: 긍{r.elandTone.pos} · 부{r.elandTone.neg} · 중{r.elandTone.neu}
              </p>
            </Section>
          </div>

          <Section title={`연락 기록 (${mine.length})`}>
            <p className="mb-2 text-[11px] text-slate-400">이 브라우저에만 저장됩니다. 상단 &lsquo;연락 기록 내보내기&rsquo;로 백업하세요.</p>
            <div className="flex flex-wrap gap-1.5">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-sm" />
              <select value={result} onChange={(e) => setResult(e.target.value as Contact["result"])} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
                <option>대기</option>
                <option>보도</option>
                <option>미보도</option>
              </select>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="피칭 소재·메모"
                className="min-w-40 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm"
              />
              <button
                disabled={!note.trim()}
                onClick={() => {
                  setContacts((cur) => [...cur, { id: r.id, date, note: note.trim(), result }]);
                  setNote("");
                }}
                className="rounded-md bg-emerald-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-40"
              >
                추가
              </button>
            </div>
            {mine.length > 0 && (
              <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
                {mine.map((c, i) => (
                  <li key={i} className="flex items-center gap-2 px-2.5 py-1.5 text-sm">
                    <span className="tabular-nums text-xs text-slate-500">{c.date.replaceAll("-", ".")}</span>
                    <span
                      className={`rounded px-1.5 text-[11px] ${c.result === "보도" ? "bg-emerald-50 text-emerald-700" : c.result === "미보도" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}
                    >
                      {c.result}
                    </span>
                    <span className="flex-1">{c.note}</span>
                    <button
                      onClick={() => setContacts((cur) => cur.filter((x) => x !== c))}
                      className="text-xs text-slate-400 hover:text-rose-600"
                    >
                      삭제
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={`랭킹 기사 (${r.articles.length})`}>
            <ul className="divide-y divide-slate-100">
              {r.articles.map((a) => (
                <li key={a.url + a.date}>
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="group flex gap-2 py-2 text-sm">
                    <span className="w-16 shrink-0 text-xs tabular-nums text-slate-400">{a.date.slice(2).replaceAll("-", ".")}</span>
                    <span className={`w-14 shrink-0 text-xs font-bold ${a.rank <= 3 ? "text-emerald-600" : "text-slate-400"}`} title="여러 날 랭킹에 올랐으면 가장 높았던 순위">최고 {a.rank}위</span>
                    <span className="text-slate-700 group-hover:underline">
                      {a.title}
                      {a.days > 1 && <span className="ml-1.5 text-[11px] text-slate-400">랭킹 {a.days}일</span>}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 공통 조각 ---------------- */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-semibold text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

export function Notice({ tone, children }: { tone: "amber" | "red" | "slate"; children: React.ReactNode }) {
  const cls =
    tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : tone === "red"
        ? "border-red-200 bg-red-50 text-red-700"
        : "border-slate-200 bg-white text-slate-600";
  return <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

export const KIND_STYLE: Record<ReporterKind, string> = {
  "산업·유통": "bg-emerald-50 text-emerald-800",
  명품: "bg-violet-50 text-violet-800",
  "화보·연예·라이프": "bg-pink-50 text-pink-800",
  영상: "bg-sky-50 text-sky-800",
};
export function KindBadge({ r }: { r: Pick<Reporter, "kind" | "kinds" | "count"> }) {
  const share = Math.round((r.kinds[r.kind] / Math.max(1, r.count)) * 100);
  return (
    <span title={REPORTER_KINDS.map((k) => `${k} ${r.kinds[k]}건`).join(" · ")} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${KIND_STYLE[r.kind]}`}>
      {r.kind} {share}%
    </span>
  );
}

/** 저장 위치 표시 — 모든 탭에서 같은 문구 */
export type StorageKind = "local" | "shared" | "paid";
const STORAGE_INFO: Record<StorageKind, { label: string; tip: string; cls: string }> = {
  local: { label: "🔒 내 브라우저에만 저장", tip: "이 컴퓨터·이 브라우저에만 남습니다. 서버·공개 저장소에 올라가지 않으며, 다른 사람과 나누려면 내려받기로 전달하세요.", cls: "bg-slate-100 text-slate-700" },
  shared: { label: "👥 팀 공유 저장", tip: "사이트 비밀번호를 아는 팀원 모두가 같은 내용을 봅니다 (Upstash 저장소).", cls: "bg-sky-50 text-sky-800" },
  paid: { label: "💳 AI 작성은 유료", tip: "근거·추천 기자는 무료, AI 작성·다시 쓰기 버튼만 Claude API 비용이 듭니다. 사이트 비밀번호 + 기획 자료 암호가 있어야 실행됩니다.", cls: "bg-amber-50 text-amber-800" },
};
export function StorageNote({ kind, what }: { kind: StorageKind; what?: string }) {
  const i = STORAGE_INFO[kind];
  return (
    <span title={i.tip} className={`inline-flex cursor-help items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${i.cls}`}>
      {what && <span className="opacity-70">{what}:</span>}
      {i.label}
    </span>
  );
}

export function TabHeader({ title, desc, storage, children }: { title: string; desc: string; storage?: { kind: StorageKind; what?: string }[]; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-[1600px] space-y-3 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold tracking-tight">{title}</h1>
            <p className="mt-0.5 text-xs text-slate-500">{desc}</p>
          </div>
          {storage && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {storage.map((x, i) => (
                <StorageNote key={i} {...x} />
              ))}
            </div>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}

/* ---------------- 출입기자 명단 ---------------- */
export function BeatBadge({ b }: { b: BeatEntry }) {
  return (
    <span className="ml-1 inline-flex items-center gap-1 align-middle" title={`${b.press.split("\n")[0]} ${b.dept} · ${b.title} · NEW 담당 ${b.beat}`}>
      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">★출입</span>
      {b.beat && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{b.beat}</span>}
    </span>
  );
}

function DrawerBeat({ name, press }: { name: string; press: string }) {
  const { index } = useBeatList();
  const b = matchBeat(index, name, press)?.e;
  if (!b) return null;
  return (
    <p className="mt-1 text-xs text-amber-800">
      ★ 출입기자 · {b.dept || "부서 미기재"} {b.title} · NEW 담당 <b>{b.beat || "미기재"}</b>
    </p>
  );
}

function BeatPanel({ beat, matched, cpCount }: { beat: ReturnType<typeof useBeatList>; matched: number; cpCount: number }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showDiff, setShowDiff] = useState(false);
  const connected = beat.rows.length > 0;
  const age = daysSince(beat.fetchedAt);
  const stale = connected && age >= BEAT_STALE_DAYS;
  const soon = connected && !stale && age >= BEAT_STALE_DAYS - 7;
  const d = beat.lastDiff;
  const diffN = d ? d.added.length + d.removed.length + d.beatChanged.length : 0;
  const when = (s: string) => (s ? new Date(s).toLocaleDateString("ko-KR", { year: "numeric", month: "numeric", day: "numeric" }) : "");
  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    setMsg("");
    try {
      const n = await beat.importFile(f);
      setMsg(`${n.toLocaleString()}명을 반영했습니다.`);
      setShowDiff(true);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  const tone = !connected ? "border-amber-200 bg-amber-50/50" : stale ? "border-rose-300 bg-rose-50" : soon ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white";
  return (
    <div className={`mb-3 rounded-xl border px-4 py-3 text-sm ${tone}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-amber-900">★ 출입기자 명단</span>
        {connected ? (
          <span className="text-xs text-slate-600">
            {beat.rows.length.toLocaleString()}명 (네이버 CP사 {cpCount.toLocaleString()}명) · 패션 랭킹 기자 중 <b>{matched}명</b> 일치 · {when(beat.fetchedAt)} 반영
            {beat.fileName ? ` (${beat.fileName})` : ""}
          </span>
        ) : (
          <span className="text-xs text-slate-500">공유판 엑셀을 올리면 랭킹 기자 중 출입기자와 NEW 담당을 표시합니다.</span>
        )}
        {stale && <span className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white">{age}일째 그대로 — 최신 엑셀로 바꿔 주십시오</span>}
        {soon && <span className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">최신화 {BEAT_STALE_DAYS - age}일 남음</span>}
        <span className="ml-auto flex items-center gap-1.5">
          {d && diffN > 0 && (
            <button onClick={() => setShowDiff(!showDiff)} className="rounded-md bg-white px-2.5 py-1 text-xs text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              지난 명단 대비 변동 {diffN}건
            </button>
          )}
          <label className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ${connected ? "bg-white text-amber-800 ring-1 ring-amber-300 hover:bg-amber-50" : "bg-amber-600 text-white hover:bg-amber-700"}`}>
            {busy ? "읽는 중…" : connected ? "최신 엑셀로 바꾸기" : "엑셀 올리기"}
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={busy} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {connected && (
            <button
              onClick={() => confirm("이 브라우저에 저장된 출입기자 명단을 지울까요?") && beat.disconnect()}
              className="rounded-md px-2 py-1 text-xs text-slate-400 hover:text-slate-600"
            >
              지우기
            </button>
          )}
        </span>
      </div>
      {msg && <p className="mt-1 text-xs text-slate-600">{msg}</p>}
      {showDiff && d && (
        <div className="mt-2 grid gap-2 border-t border-slate-100 pt-2 text-xs md:grid-cols-3">
          <DiffList title="새로 추가된 출입기자" items={d.added} tone="text-emerald-700" />
          <DiffList title="명단에서 빠진 기자" items={d.removed} tone="text-rose-700" />
          <DiffList title="NEW 담당이 바뀐 기자" items={d.beatChanged} tone="text-sky-700" />
        </div>
      )}
      {!connected && (
        <p className="mt-2 text-[11px] text-slate-500">
          공유판에서 파일 → 다운로드 → Microsoft Excel(.xlsx). 전체 탭이 든 파일을 그대로 올려도 &lsquo;NEW 담당&rsquo; 탭을 찾아 읽습니다.
          명단은 <b>이 브라우저에만</b> 저장되고 공개 저장소·서버에 올라가지 않으며, 전화번호·이메일·비고 열은 읽자마자 버립니다.
        </p>
      )}
    </div>
  );
}

function DiffList({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return (
    <div>
      <div className="mb-0.5 font-semibold text-slate-600">
        {title} <span className="font-normal text-slate-400">{items.length}</span>
      </div>
      {items.length ? (
        <ul className={`max-h-32 space-y-0.5 overflow-y-auto ${tone}`}>
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      ) : (
        <span className="text-slate-400">없음</span>
      )}
    </div>
  );
}

/* ---------------- 출입기자 × 랭킹 점검 (등록 후보 / 담당 재분류 / 매체 이동) ---------------- */
const isFashionBeat = (t: BeatTags) => t.tags.includes("패션") || t.focus.includes("패션") || (t.tags.includes("전체") && !t.exclude.includes("패션"));

function BeatInsights({
  reporters,
  beat,
  beatOf,
  onOpen,
}: {
  reporters: Reporter[];
  beat: ReturnType<typeof useBeatList>;
  beatOf: Map<string, { e: BeatEntry; t: BeatTags }>;
  onOpen: (id: string) => void;
}) {
  const [view, setView] = useState<"add" | "beat" | "move" | null>(null);
  const data = useMemo(() => {
    // 이름이 명단에 있고 매체만 다른 랭킹 기자 — 그 명단 기자가 원래 매체에서도 랭킹에 잡히면 동명이인으로 보고 제외
    const matchedEntries = new Set([...beatOf.values()].map((x) => x.e));
    // 같은 계열 매체(조선일보→조선비즈 등)면 이동 가능성 높음, 그 외는 랭킹 3건 이상일 때만 '동명이인 가능'으로
    const move = reporters
      .filter((r) => !beatOf.has(r.id) && beat.index.has(r.name))
      .map((r) => {
        const cands = beat.index.get(r.name)!.filter((x) => !matchedEntries.has(x.e)).map((x) => x.e);
        return { r, cands, family: cands.some((e) => sameFamily(r.pressName, e.press)) };
      })
      .filter((x) => x.cands.length > 0 && (x.family || x.r.count >= 3))
      .sort((a, b) => Number(b.family) - Number(a.family) || (a.r.lastDate < b.r.lastDate ? 1 : -1));
    const moveIds = new Set(move.map((x) => x.r.id));
    const add = reporters.filter((r) => r.grade !== "C" && !beatOf.has(r.id) && !moveIds.has(r.id)).sort((a, b) => b.score - a.score);
    const re = reporters
      .filter((r) => beatOf.has(r.id) && !isFashionBeat(beatOf.get(r.id)!.t) && (r.count >= 3 || r.weeks >= 2))
      .sort((a, b) => b.count - a.count);
    return { add, re, move };
  }, [reporters, beat.index, beatOf]);

  const cards = [
    { id: "add" as const, title: "출입 등록 후보", n: data.add.length, desc: "패션 랭킹 A·B급인데 출입기자 명단에 없는 기자", tone: "emerald" },
    { id: "beat" as const, title: "담당 재분류 후보", n: data.re.length, desc: "NEW 담당에 패션이 없는데 패션 랭킹 기사를 꾸준히 쓰는 출입기자", tone: "sky" },
    { id: "move" as const, title: "매체 이동 확인", n: data.move.length, desc: "명단과 이름은 같은데 다른 매체에서 랭킹 기사를 쓴 기자 (동명이인일 수 있음)", tone: "violet" },
  ];
  const th = "px-3 py-2";
  const td = "px-3 py-2";
  const row = (r: Reporter, extra: React.ReactNode, extra2?: React.ReactNode) => (
    <tr key={r.id} onClick={() => onOpen(r.id)} className="cursor-pointer hover:bg-slate-50">
      <td className={td}><GradeBadge grade={r.grade} /></td>
      <td className={td}>
        <span className="font-semibold">{r.name}</span> <span className="text-slate-500">{r.pressName}</span>
        <PressType code={r.pressCode} />
      </td>
      <td className={`${td} text-right tabular-nums`}>{r.count}</td>
      <td className={`${td} tabular-nums text-slate-600`}>{r.lastDate.replaceAll("-", ".")}</td>
      <td className={td}>{extra}</td>
      {extra2 !== undefined && <td className={td}>{extra2}</td>}
    </tr>
  );

  return (
    <div className="mb-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {cards.map((c) => (
          <button
            key={c.id}
            onClick={() => setView(view === c.id ? null : c.id)}
            className={`rounded-xl border bg-white px-4 py-3 text-left transition hover:shadow-sm ${view === c.id ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200"}`}
          >
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold">{c.title}</span>
              <span className={`text-lg font-bold ${c.tone === "emerald" ? "text-emerald-700" : c.tone === "sky" ? "text-sky-700" : "text-violet-700"}`}>{c.n}</span>
              <span className="ml-auto text-[11px] text-slate-400">{view === c.id ? "닫기" : "보기"}</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{c.desc}</p>
          </button>
        ))}
      </div>

      {view && (
        <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className={th}>등급</th>
                <th className={th}>기자 · 랭킹 매체</th>
                <th className={`${th} text-right`}>랭킹 기사</th>
                <th className={th}>최근 랭킹</th>
                {view === "add" && <th className={th}>주력 키워드</th>}
                {view === "beat" && (
                  <>
                    <th className={th}>현재 NEW 담당</th>
                    <th className={th}>쓴 패션 키워드</th>
                  </>
                )}
                {view === "move" && <th className={th}>명단상 매체 · 부서</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {view === "add" && data.add.slice(0, 50).map((r) => row(r, <Chips items={r.keywords.slice(0, 3)} />))}
              {view === "beat" &&
                data.re.slice(0, 50).map((r) => {
                  const b = beatOf.get(r.id)!.e;
                  return row(r, <span className="text-xs">{b.beat || "미기재"} <span className="text-slate-400">· {b.dept}</span></span>, <Chips items={r.keywords.slice(0, 3)} />);
                })}
              {view === "move" &&
                data.move.slice(0, 50).map(({ r, cands, family }) =>
                  row(
                    r,
                    <span className="text-xs">
                      <span className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${family ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500"}`}>
                        {family ? "같은 계열 · 가능성 높음" : "동명이인 가능"}
                      </span>
                      {cands.map((e, i) => (
                        <span key={i} className="mr-2">
                          {e.press.split("\n")[0]} <span className="text-slate-400">{e.dept} {e.title}</span>
                        </span>
                      ))}
                    </span>
                  )
                )}
            </tbody>
          </table>
          {((view === "add" && data.add.length > 50) || (view === "beat" && data.re.length > 50) || (view === "move" && data.move.length > 50)) && (
            <p className="px-3 py-2 text-xs text-slate-400">앞의 50명만 표시합니다.</p>
          )}
          <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500">
            {view === "add" && "점수순입니다. 명단에 넣을지 판단해 공유판에 추가한 뒤 최신 엑셀을 다시 올리면 여기서 빠집니다."}
            {view === "beat" && "패션 랭킹 기사 3건 이상 또는 2주 이상 쓴 기자만 모았습니다. 공유판의 NEW 담당에 '패션'을 더할지 검토하십시오."}
            {view === "move" &&
              "같은 계열 매체(조선일보→조선비즈 등)는 이동·겸직 가능성이 높아 위에 둡니다. 그 외는 랭킹 기사 3건 이상만 '동명이인 가능'으로 표시하며, 명단의 같은 이름 기자가 원래 매체에서도 랭킹에 잡히면 동명이인으로 보고 뺐습니다. 기자를 눌러 기사 원문의 바이라인으로 확인하십시오."}
          </p>
        </div>
      )}
    </div>
  );
}

/* ---------------- 매체 유형·CP 배지 ---------------- */
function CatBadge({ c, title }: { c: Category; title?: string }) {
  return (
    <span title={title} className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${CATEGORY_STYLE[c]}`}>
      {CATEGORY_LABEL[c]}
    </span>
  );
}
function CpBadge({ cp }: { cp: boolean }) {
  return cp ? (
    <span title="네이버 뉴스 콘텐츠 제휴(CP) 언론사 — 기사가 네이버 안에서 열리고 랭킹에 잡힙니다" className="inline-block rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
      CP
    </span>
  ) : (
    <span title="네이버 콘텐츠 제휴(CP)가 아닌 매체 — 검색 제휴 등으로, 네이버 언론사별 랭킹에는 잡히지 않습니다" className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
      비CP
    </span>
  );
}
function PressType({ code }: { code: string }) {
  return (
    <span className="ml-1 align-middle">
      <CatBadge c={categoryOf(code)} />
    </span>
  );
}

/** 네이버 CP 언론사 목록 (랭킹 수집 대상 언론사) */
function usePressList() {
  const [p, setP] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch("/api/archive/presses")
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Record<string, string>) => !("error" in d) && setP(d))
      .catch(() => {});
  }, []);
  return p;
}
