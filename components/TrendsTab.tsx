"use client";

import { useMemo, useState } from "react";
import {
  angleStats,
  isoWeek,
  risingKeywords,
  seasonKeywords,
  shareOfVoice,
  weekRangeLabel,
  type Enriched,
} from "@/lib/insights";
import { BRAND_GROUP_OF } from "@/lib/brands";
import { useFashionArchive } from "@/lib/useFashionArchive";
import { Notice, TabHeader } from "./ReportersTab";
import { nextMonthOf, SendToPitchButton } from "@/lib/pitchPrefill";
import AllTrends from "./AllTrends";

const RANGES = [
  { id: 4, label: "최근 4주" },
  { id: 12, label: "최근 12주" },
  { id: 26, label: "최근 26주" },
  { id: 0, label: "전체" },
] as const;

// 차트 색 (검증 통과 팔레트: 이랜드 / 경쟁사)
const C_ELAND = "#059669";
const C_OTHERS = "#8b7ad8";

export default function TrendsTab() {
  const { loading, error, rows, last, years } = useFashionArchive();
  const [range, setRange] = useState<number>(12);
  const [openKw, setOpenKw] = useState<string | null>(null);

  const scoped = useMemo(() => {
    if (!last || !range) return rows;
    const from = new Date(Date.parse(`${last}T00:00:00Z`) - range * 7 * 86400_000).toISOString().slice(0, 10);
    return rows.filter((r) => r.date > from);
  }, [rows, last, range]);

  const rising = useMemo(() => (last ? risingKeywords(rows, last) : []), [rows, last]);
  const sov = useMemo(() => shareOfVoice(scoped), [scoped]);
  const angles = useMemo(() => angleStats(scoped), [scoped]);

  // 다가오는 4주(올해 기준 주차)에 미리 배포할 시즌 소재
  const upcoming = useMemo(() => {
    if (!last) return [];
    const nowW = isoWeek(last).week;
    const pastYears = years.slice(-3);
    return seasonKeywords(rows, pastYears)
      .filter((s) => {
        const d = (s.pitchWeek - nowW + 53) % 53;
        return d >= 0 && d <= 4;
      })
      .slice(0, 12)
      .map((s) => ({ ...s, inWeeks: (s.pitchWeek - nowW + 53) % 53 }));
  }, [rows, years, last]);

  const brandRank = useMemo(() => {
    const m = new Map<string, { n: number; pos: number; neg: number }>();
    for (const r of scoped)
      for (const b of r.brands) {
        const s = m.get(b) ?? { n: 0, pos: 0, neg: 0 };
        s.n++;
        if (r.tone === "pos") s.pos++;
        if (r.tone === "neg") s.neg++;
        m.set(b, s);
      }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 15);
  }, [scoped]);

  const sovTotal = sov.reduce((a, s) => ({ eland: a.eland + s.eland, total: a.total + s.total }), { eland: 0, total: 0 });
  const bestAngle = [...angles].filter((a) => a.count >= 5).sort((a, b) => b.top3 - a.top3)[0];
  const kwArticles = (kw: string): Enriched[] => {
    if (!last) return [];
    const from = new Date(Date.parse(`${last}T00:00:00Z`) - 7 * 86400_000).toISOString().slice(0, 10);
    return rows.filter((r) => r.date > from && r.keywords.includes(kw)).sort((a, b) => a.rank - b.rank);
  };

  return (
    <div>
      <TabHeader title="트렌드 리포트" desc="모든 분야 랭킹 기사의 이슈 흐름과, 패션 랭킹 기사로 본 급상승 키워드·배포 시점·이랜드 점유율·잘 오르는 앵글.">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">기간 (점유율·앵글·브랜드)</span>
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${range === r.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
            >
              {r.label}
            </button>
          ))}
          {last && <span className="ml-auto text-xs text-slate-500">데이터 기준일 {last.replaceAll("-", ".")} · 패션 랭킹 기사 {scoped.length.toLocaleString()}건</span>}
        </div>
      </TabHeader>

      <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-6 sm:px-6">
        {loading && <p className="py-20 text-center text-sm text-slate-500">데이터를 불러오는 중…</p>}
        {error && <Notice tone="red">불러오지 못했습니다: {error}</Notice>}

        {/* 전체 분야 이슈 흐름 (패션 외 기사 포함) */}
        <AllTrends />

        {!loading && !error && (
          <>
            {/* 요약 카드 */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="이번 주 급상승 키워드" value={rising[0]?.keyword ?? "—"} sub={rising[0] ? `이번 주 ${rising[0].now}건 · 직전 4주 평균 ${rising[0].before.toFixed(1)}건` : "데이터 부족"} />
              <Stat label="다가오는 4주 배포 권장 소재" value={`${upcoming.length}개`} sub={upcoming.slice(0, 3).map((u) => u.keyword).join(", ") || "—"} />
              <Stat
                label="이랜드 브랜드 점유율"
                value={sovTotal.total ? `${((sovTotal.eland / sovTotal.total) * 100).toFixed(1)}%` : "—"}
                sub={`브랜드 언급 패션 랭킹 기사 ${sovTotal.total}건 중 ${sovTotal.eland}건`}
              />
              <Stat
                label="Top3 진입률 가장 높은 앵글"
                value={bestAngle?.label ?? "—"}
                sub={bestAngle ? `Top3 진입 ${(bestAngle.top3 * 100).toFixed(0)}% · 기사 ${bestAngle.count}건` : "—"}
              />
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {/* 급상승 */}
              <Card title="급상승 키워드" sub={`마지막 주(${last ? weekRangeLabel(isoWeek(last).year, isoWeek(last).week) : ""}) vs 직전 4주 평균 · 누르면 기사`}>
                {rising.length === 0 ? (
                  <Empty />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {rising.map((r) => (
                      <li key={r.keyword}>
                        <button onClick={() => setOpenKw(openKw === r.keyword ? null : r.keyword)} className="flex w-full items-center gap-2 px-1 py-2 text-left text-sm hover:bg-slate-50">
                          <span className="font-semibold">{r.keyword}</span>
                          {r.isNew && <span className="rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-700">NEW</span>}
                          {r.keyword in BRAND_GROUP_OF && <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-500">브랜드</span>}
                          <span className="ml-auto tabular-nums text-xs text-slate-500">
                            이번 주 <b className="text-slate-800">{r.now}</b>건 · 이전 평균 {r.before.toFixed(1)}
                            {r.before > 0 && <span className="ml-1 text-emerald-700">×{r.ratio.toFixed(1)}</span>}
                          </span>
                        </button>
                        {openKw === r.keyword && (
                          <ul className="mb-2 space-y-1 rounded-md bg-slate-50 px-3 py-2">
                            {kwArticles(r.keyword).map((a) => (
                              <li key={a.url + a.date} className="text-xs">
                                <a href={a.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                  <span className="text-slate-400">{a.date.slice(5).replace("-", ".")} {a.pressName} {a.rank}위</span> {a.title}
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* 다가오는 배포 시점 */}
              <Card title="다가오는 4주 — 미리 배포할 시즌 소재" sub="과거 같은 시기 랭킹에 오르기 시작한 주의 1주 전을 배포 권장 시점으로 계산">
                {upcoming.length === 0 ? (
                  <Empty text="아직 비교할 과거 데이터가 부족합니다." />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {upcoming.map((u) => (
                      <li key={u.keyword + u.peakWeek} className="flex items-center gap-2 px-1 py-2 text-sm">
                        <span className={`w-16 shrink-0 rounded px-1.5 py-0.5 text-center text-[11px] font-bold ${u.inWeeks === 0 ? "bg-rose-600 text-white" : "bg-amber-100 text-amber-900"}`}>
                          {u.inWeeks === 0 ? "이번 주" : `${u.inWeeks}주 뒤 배포`}
                        </span>
                        <span className="font-semibold">{u.keyword}</span>
                        <span className="ml-auto text-xs text-slate-500">
                          {u.startWeek}주차 랭킹 진입 → {u.peakWeek}주차 피크 · {u.years.join("·")}년 · 기사 {u.total}건
                        </span>
                        <SendToPitchButton
                          label="기획"
                          prefill={{
                            headline: u.keyword,
                            memo: `[시즌 소재] ${u.keyword} — ${u.years.join("·")}년 반복, ${u.startWeek}주차 랭킹 진입 → ${u.peakWeek}주차 피크, 랭킹 기사 ${u.total}건`,
                            release: nextMonthOf(),
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            {/* 점유율 차트 */}
            <Card title="이랜드 vs 경쟁 브랜드 — 주차별 랭킹 기사 수" sub="브랜드가 언급된 패션 랭킹 기사 기준. 막대 위 숫자는 이랜드 점유율">
              <SovChart data={sov} />
            </Card>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {/* 앵글 */}
              <Card title="랭킹에 오른 기사 앵글" sub="제목 표현으로 분류 (한 기사가 여러 앵글에 해당할 수 있음)">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-slate-500">
                    <tr>
                      <th className="py-1.5">앵글</th>
                      <th className="py-1.5 text-right">기사</th>
                      <th className="py-1.5 text-right">비중</th>
                      <th className="py-1.5 text-right">Top3 진입</th>
                      <th className="py-1.5 text-right">평균 순위</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {angles.map((a) => (
                      <tr key={a.id} className="align-top">
                        <td className="py-2">
                          <div className="font-semibold">{a.label}</div>
                          <div className="text-[11px] text-slate-500">{a.desc}</div>
                          {a.examples[0] && (
                            <a href={a.examples[0].url} target="_blank" rel="noopener noreferrer" className="mt-0.5 block truncate text-[11px] text-slate-400 hover:underline">
                              예) {a.examples[0].title}
                            </a>
                          )}
                        </td>
                        <td className="py-2 text-right tabular-nums">{a.count}</td>
                        <td className="py-2 text-right tabular-nums">{(a.share * 100).toFixed(0)}%</td>
                        <td className={`py-2 text-right tabular-nums ${bestAngle?.id === a.id ? "font-bold text-emerald-700" : ""}`}>{(a.top3 * 100).toFixed(0)}%</td>
                        <td className="py-2 text-right tabular-nums">{a.count ? a.avgRank.toFixed(1) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              {/* 브랜드 순위 */}
              <Card title="브랜드 언급 순위" sub="선택 기간 패션 랭킹 기사 기준 · 긍정/부정 건수">
                {brandRank.length === 0 ? (
                  <Empty />
                ) : (
                  <ol className="space-y-1">
                    {brandRank.map(([b, s], i) => (
                      <li key={b} className="flex items-center gap-2 text-sm">
                        <span className="w-5 text-right text-xs font-bold tabular-nums text-slate-400">{i + 1}</span>
                        <span className="w-28 truncate font-medium">
                          {b}
                          {BRAND_GROUP_OF[b] === "이랜드" && <span className="ml-1 rounded bg-emerald-600 px-1 text-[9px] font-bold text-white">이랜드</span>}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded bg-slate-100">
                          <div className="h-full rounded" style={{ width: `${(s.n / brandRank[0][1].n) * 100}%`, background: BRAND_GROUP_OF[b] === "이랜드" ? C_ELAND : C_OTHERS }} />
                        </div>
                        <span className="w-28 text-right text-xs tabular-nums">
                          {s.pos > 0 && <span className="text-sky-700">긍{s.pos} </span>}
                          {s.neg > 0 && <span className="text-rose-700">부{s.neg} </span>}
                          <span className="text-slate-600">{s.n}건</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- 점유율 막대 차트 (이랜드 / 경쟁 누적) ---------------- */
function SovChart({ data }: { data: { year: number; week: number; eland: number; others: number; total: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <Empty />;
  const W = 1000;
  const H = 220;
  const pad = { l: 32, r: 8, t: 22, b: 28 };
  const max = Math.max(...data.map((d) => d.eland + d.others), 1);
  const bw = (W - pad.l - pad.r) / data.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, Math.round(max / 2), max];

  return (
    <div className="relative">
      <div className="mb-2 flex items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_ELAND }} />이랜드 브랜드 언급</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_OTHERS }} />경쟁 브랜드 언급</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="주차별 이랜드·경쟁 브랜드 언급 기사 수">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" fontSize={10} fill="#64748b">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + i * bw + bw * 0.15;
          const w = Math.max(2, bw * 0.7);
          const yE = y(d.eland);
          const yO = y(d.eland + d.others);
          const share = d.total ? Math.round((d.eland / d.total) * 100) : 0;
          return (
            <g key={`${d.year}-${d.week}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill={hover === i ? "#f1f5f9" : "transparent"} />
              {/* 경쟁(위) — 2px 간격, 위쪽 둥근 모서리 */}
              {d.others > 0 && <rect x={x} y={yO} width={w} height={Math.max(0, yE - yO - (d.eland ? 2 : 0))} rx={Math.min(4, w / 2)} fill={C_OTHERS} />}
              {d.eland > 0 && <rect x={x} y={yE} width={w} height={H - pad.b - yE} rx={Math.min(4, w / 2)} fill={C_ELAND} />}
              {d.eland > 0 && (
                <text x={x + w / 2} y={yO - 4} textAnchor="middle" fontSize={9} fill="#0f172a">{share}%</text>
              )}
              {(i % Math.ceil(data.length / 12) === 0 || i === data.length - 1) && (
                <text x={x + w / 2} y={H - pad.b + 14} textAnchor="middle" fontSize={9} fill="#64748b">
                  {String(d.year).slice(2)}.{d.week}주
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute right-2 top-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
          <div className="font-semibold">{data[hover].year}년 {data[hover].week}주차 ({weekRangeLabel(data[hover].year, data[hover].week)})</div>
          <div>이랜드 {data[hover].eland}건 · 경쟁 {data[hover].others}건</div>
          <div className="text-slate-500">점유율 {data[hover].total ? ((data[hover].eland / data[hover].total) * 100).toFixed(0) : 0}%</div>
        </div>
      )}
    </div>
  );
}

/* ---------------- 조각 ---------------- */
function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 truncate text-2xl font-bold tracking-tight">{value}</div>
      <div className="mt-1 truncate text-xs text-slate-500">{sub}</div>
    </div>
  );
}

function Card({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">{title}</h2>
      <p className="mb-3 text-xs text-slate-500">{sub}</p>
      {children}
    </section>
  );
}

const Empty = ({ text = "해당 데이터가 없습니다." }: { text?: string }) => <p className="py-6 text-center text-sm text-slate-400">{text}</p>;
