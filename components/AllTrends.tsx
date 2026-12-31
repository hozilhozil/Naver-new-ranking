"use client";

// 전체 분야 트렌드 — 패션이 아니어도 모든 언론사 랭킹 기사에서 이슈 문구를 뽑아,
// 패션 기사와 엮을 소재(날씨·소비·여가·연예 흐름)를 찾는 용도.

import { useEffect, useMemo, useState } from "react";
import { FIELDS, type Field, type TrendPhrase, type TrendWeek } from "@/lib/trendPhrases";
import { brandsForKeyword } from "@/lib/elandBrands";

const FIELD_STYLE: Record<Field, string> = {
  패션: "bg-emerald-50 text-emerald-700",
  "날씨·시즌": "bg-sky-50 text-sky-700",
  "소비·유통": "bg-amber-50 text-amber-800",
  "운동·여가": "bg-lime-50 text-lime-800",
  "연예·문화": "bg-fuchsia-50 text-fuchsia-700",
  일반: "bg-slate-100 text-slate-600",
  "경제·증시": "bg-slate-100 text-slate-400",
  "사회·정치": "bg-slate-100 text-slate-400",
};

/** 'NEW'·급상승으로 올리려면 이 기간 최소 기사 수와 매체 수 (적은 건수의 우연한 등장 제외) */
const HOT_MIN_N = 5;
const HOT_MIN_PRESS = 2;
type Row = TrendPhrase & { perWeek: number; prev: number; rise: number; isNew: boolean };

function merge(weeks: TrendWeek[]): Map<string, TrendPhrase> {
  const m = new Map<string, TrendPhrase & { sigs: Map<string, number> }>();
  for (const w of weeks)
    for (const p of w.phrases) {
      const cur = m.get(p.p);
      if (!cur) {
        m.set(p.p, { ...p, s: [...p.s], sigs: new Map(p.sig ? [[p.sig, p.n]] : []) });
        continue;
      }
      cur.n += p.n;
      cur.sn = (cur.sn ?? 0) + (p.sn ?? 0);
      cur.pr = Math.max(cur.pr, p.pr);
      cur.best = Math.min(cur.best, p.best);
      if (p.sig) cur.sigs.set(p.sig, (cur.sigs.get(p.sig) ?? 0) + p.n);
      if (cur.s.length < 3) cur.s.push(...p.s.slice(0, 3 - cur.s.length));
    }
  for (const v of m.values()) v.sig = [...v.sigs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return m;
}

/**
 * 같은 사건을 가리키는 문구 묶기 (예: '이삭토스트', '이삭토스트 사과', '토스트 가맹점'…)
 * 대표 기사를 2건 이상 같이 쓰거나, 단어 하나를 공유하면서 대표 기사 1건 이상을 같이 쓰면 같은 이슈로 봄.
 * 정렬된 순서에서 앞(더 중요한) 문구가 대표가 되고, 나머지는 '관련 문구'로 붙음.
 */
function groupSameIssue<T extends TrendPhrase>(list: T[]): (T & { related: string[] })[] {
  const arts = list.map((r) => new Set(r.s.map(([, code, aid]) => `${code}/${aid}`)));
  const words = list.map((r) => new Set(r.p.split(" ")));
  const parent = list.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      let shared = 0;
      for (const a of arts[i]) if (arts[j].has(a)) shared++;
      // 한 문구가 다른 문구를 통째로 포함 ('이삭토스트' ⊂ '이삭토스트 매출')하고 건수가 크게 차이 나지 않으면 같은 이슈
      const [small, big] = words[i].size <= words[j].size ? [i, j] : [j, i];
      const contains = [...words[small]].every((w) => words[big].has(w)) && Math.max(list[i].n, list[j].n) <= 4 * Math.min(list[i].n, list[j].n);
      if (!shared && !contains) continue;
      const sameWord = [...words[i]].some((w) => words[j].has(w));
      if (shared >= 2 || (shared && sameWord) || contains) {
        const a = find(i), b = find(j);
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); // 앞쪽(정렬상 위) 문구가 대표
      }
    }
  const out = new Map<number, T & { related: string[] }>();
  list.forEach((r, i) => {
    const root = find(i);
    if (root === i) out.set(i, { ...r, related: [] });
    else out.get(root)?.related.push(r.p);
  });
  return [...out.values()];
}

const dot = (d: string) => d.slice(5).replace("-", ".");

export default function AllTrends() {
  const [data, setData] = useState<TrendWeek[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState(0); // 0 = 가장 최근 주
  const [span, setSpan] = useState<1 | 4>(1);
  const [fields, setFields] = useState<Set<Field>>(new Set(FIELDS.filter((f) => f !== "사회·정치" && f !== "경제·증시")));
  const [sort, setSort] = useState<"rise" | "count">("rise");
  const [q, setQ] = useState("");
  const [onlySig, setOnlySig] = useState(true); // 인기·열풍·품절·성장 같은 흐름 단어와 함께 나온 문구만
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(40);

  useEffect(() => {
    fetch("/api/archive/trends?weeks=16")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.message ?? `HTTP ${r.status}`);
        const ws = j.weeks as TrendWeek[];
        setData(ws);
        // 가장 최근 주가 며칠치만 모인 상태면(진행 중인 주) 직전의 완성된 주를 먼저 보여 줌
        if (ws.length > 1 && ws[0].articles < ws[1].articles * 0.7) setSel(1);
      })
      .catch((e) => setErr((e as Error).message));
  }, []);

  const rows: Row[] = useMemo(() => {
    if (!data?.length) return [];
    const now = merge(data.slice(sel, sel + span));
    const before = merge(data.slice(sel + span, sel + span + 4)); // 직전 4주
    const prevWeeks = Math.max(1, Math.min(4, data.length - sel - span));
    const list: Row[] = [];
    for (const p of now.values()) {
      const perWeek = p.n / span;
      const prev = (before.get(p.p)?.n ?? 0) / prevWeeks;
      const enough = p.n >= HOT_MIN_N && p.pr >= HOT_MIN_PRESS;
      list.push({ ...p, perWeek, prev, rise: prev ? perWeek / prev : enough ? Infinity : 1, isNew: prev === 0 && enough });
    }
    return list;
  }, [data, sel, span]);

  const shown = useMemo(() => {
    const kw = q.trim();
    const list = rows.filter(
      (r) => fields.has(r.f) && (!onlySig || (r.sn ?? 0) >= 2 || !!kw) && (!kw || r.p.includes(kw) || r.s.some((s) => s[0].includes(kw)))
    );
    const score = (r: Row) => r.n * Math.log2(1 + r.pr);
    if (sort === "count") list.sort((a, b) => score(b) - score(a));
    else
      list.sort(
        (a, b) =>
          // 새로 떴거나 2배 이상 늘어난 문구 먼저, 같은 묶음 안에서는 많이 나온 순
          Number(b.isNew || (b.rise >= 2 && b.n >= HOT_MIN_N)) - Number(a.isNew || (a.rise >= 2 && a.n >= HOT_MIN_N)) ||
          (b.perWeek - b.prev) * Math.log2(1 + b.pr) - (a.perWeek - a.prev) * Math.log2(1 + a.pr)
      );
    // 화면에 보일 앞쪽 800개만 묶음 계산 (그 뒤는 그대로)
    return [...groupSameIssue(list.slice(0, 800)), ...list.slice(800).map((r) => ({ ...r, related: [] as string[] }))];
  }, [rows, fields, sort, q, onlySig]);

  const toggleField = (f: Field) =>
    setFields((cur) => {
      const next = new Set(cur);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });

  const cur = data?.[sel];
  const spanFrom = data?.[Math.min(sel + span - 1, (data?.length ?? 1) - 1)]?.from;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-semibold">
          전체 분야 이슈 흐름 <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">모든 분야 랭킹 기사 기준</span>
        </h2>
        <p className="text-xs text-slate-500">
          패션이 아닌 기사까지 모든 언론사 랭킹 제목에서 함께 나온 문구를 모았습니다. 날씨·소비·여가 흐름을 패션 기사와 엮을 소재로 쓰십시오.
        </p>
      </div>

      {err && <p className="mt-3 text-sm text-red-600">불러오지 못했습니다: {err}</p>}
      {!err && !data && <p className="py-8 text-center text-sm text-slate-400">불러오는 중…</p>}
      {data && data.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-500">
          아직 만들어지지 않았습니다. GitHub Actions → 랭킹 아카이브 → mode <b>reindex</b>로 한 번 실행하면 지난 주차까지 모두 생성되고, 이후에는 매일 자동으로 갱신됩니다.
        </p>
      )}

      {data && data.length > 0 && cur && (
        <>
          {/* 조작 */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <select value={sel} onChange={(e) => setSel(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1">
              {data.map((w, i) => (
                <option key={w.week} value={i}>
                  {i === 0 && data.length > 1 && w.articles < data[1].articles * 0.7 ? "(집계 중) " : ""}
                  {w.week.replace("-W", "년 ")}주차 · {dot(w.from)}~{dot(w.to)}
                </option>
              ))}
            </select>
            {([1, 4] as const).map((n) => (
              <button key={n} onClick={() => setSpan(n)} className={`rounded-full px-3 py-1 font-medium ${span === n ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                {n === 1 ? "그 주만" : "4주 합산"}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-slate-200" />
            {([
              ["rise", "급상승 순"],
              ["count", "많이 나온 순"],
            ] as const).map(([id, label]) => (
              <button key={id} onClick={() => setSort(id)} className={`rounded-full px-3 py-1 font-medium ${sort === id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                {label}
              </button>
            ))}
            <label className="flex items-center gap-1 text-slate-600">
              <input type="checkbox" checked={onlySig} onChange={(e) => setOnlySig(e.target.checked)} />
              흐름 문구만 (인기·열풍·품절·완판·성장 등과 함께 나온 문구)
            </label>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="문구·제목 검색 (예: 스타킹, 한파)" className="ml-auto w-56 rounded-md border border-slate-300 px-2 py-1" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400">분야</span>
            {FIELDS.map((f) => (
              <button
                key={f}
                onClick={() => toggleField(f)}
                className={`rounded-full px-2.5 py-0.5 font-medium ring-1 ${fields.has(f) ? `${FIELD_STYLE[f]} ring-transparent` : "bg-white text-slate-300 ring-slate-200"}`}
              >
                {f}
              </button>
            ))}
            <span className="ml-auto text-slate-500">
              {spanFrom && dot(spanFrom)}~{dot(cur.to)} · 랭킹 기사 {data.slice(sel, sel + span).reduce((a, w) => a + w.articles, 0).toLocaleString()}건 · 문구 {shown.length}개
            </span>
          </div>

          {/* 목록 */}
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">조건에 맞는 문구가 없습니다.</p>
          ) : (
            <ul className="mt-3 grid grid-cols-1 gap-x-6 lg:grid-cols-2">
              {shown.slice(0, limit).map((r) => {
                const brands = [...new Set(r.p.split(" ").flatMap((w) => brandsForKeyword(w).map((b) => b.name)))];
                return (
                  <li key={r.p} className="border-b border-slate-100">
                    <button onClick={() => setOpen(open === r.p ? null : r.p)} className="flex w-full items-center gap-2 px-1 py-2 text-left text-sm hover:bg-slate-50">
                      <span className="font-semibold">{r.p}</span>
                      {r.related.length > 0 && (
                        <span title={`같은 이슈로 묶인 문구: ${r.related.join(", ")}`} className="rounded bg-slate-100 px-1.5 text-[10px] text-slate-500">
                          +관련 {r.related.length}
                        </span>
                      )}
                      {r.sig && <span className="rounded bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">{r.sig}</span>}
                      <span className={`rounded px-1.5 text-[10px] ${FIELD_STYLE[r.f]}`}>{r.f}</span>
                      <span className="ml-auto shrink-0 tabular-nums text-xs text-slate-500">
                        {r.n}건 · 매체 {r.pr}곳
                        {r.isNew ? (
                          <span className="ml-1.5 rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-700">NEW</span>
                        ) : r.rise >= 1.5 ? (
                          <span className="ml-1.5 font-semibold text-emerald-700">▲×{r.rise.toFixed(1)}</span>
                        ) : r.rise <= 0.6 ? (
                          <span className="ml-1.5 text-slate-400">▼</span>
                        ) : null}
                      </span>
                    </button>
                    {open === r.p && (
                      <div className="mb-2 rounded-md bg-slate-50 px-3 py-2 text-xs">
                        <ul className="space-y-1">
                          {r.s.map(([title, code, aid, rank]) => (
                            <li key={code + aid}>
                              <a href={`https://n.news.naver.com/article/${code}/${aid}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                <span className="mr-1 font-semibold text-slate-400">최고 {rank}위</span>
                                {title}
                              </a>
                            </li>
                          ))}
                        </ul>
                        {r.related.length > 0 && <p className="mt-2 text-slate-500">같은 이슈로 묶은 문구: {r.related.join(" · ")}</p>}
                        <p className="mt-2 text-slate-500">
                          직전 4주 평균 주 {r.prev.toFixed(1)}건 → {span === 1 ? "이번" : "최근 4주 평균"} 주 {r.perWeek.toFixed(1)}건
                          {brands.length > 0 && <> · 엮을 수 있는 이랜드 브랜드: <b className="text-slate-700">{brands.join(", ")}</b></>}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {shown.length > limit && (
            <button onClick={() => setLimit(limit + 40)} className="mt-3 w-full rounded-md bg-slate-50 py-2 text-xs text-slate-600 hover:bg-slate-100">
              더 보기 ({shown.length - limit}개 더)
            </button>
          )}
        </>
      )}
    </section>
  );
}
