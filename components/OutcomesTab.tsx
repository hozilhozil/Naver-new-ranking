"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocalStore } from "@/lib/useFashionArchive";
import { StorageNote } from "./ReportersTab";
import { ALL_PLAN_BRANDS } from "@/lib/elandBrands";
import { aidOf } from "@/lib/archiveFormat";
import {
  emptyGoals,
  normalizeGoals,
  yearGoal,
  exportOutcomesXlsx,
  GOAL_KEYS,
  lastStat,
  monthly,
  newOutcome,
  normalizeOutcome,
  STAGES,
  summarize,
  TOOLS,
  type GoalKey,
  type Goals,
  type Outcome,
  type StatSnap,
  RANK_TOP,
} from "@/lib/outcomes";

export const OUTCOME_PREFILL = "naver-ranking:outcome-prefill";
const OWNER_KEY = "naver-ranking:owner-name";
const box = "rounded-xl border border-slate-200 bg-white";
const field = "w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500";
const pick = "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500";

const STAGE_STYLE: Record<string, string> = {
  기획: "bg-slate-100 text-slate-700",
  피칭: "bg-sky-100 text-sky-800",
  수락: "bg-violet-100 text-violet-800",
  게재: "bg-emerald-100 text-emerald-800",
  "보류·거절": "bg-rose-100 text-rose-700",
};

export default function OutcomesTab() {
  const [list, setList] = useState<Outcome[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "setup" | "error">("loading");
  const [msg, setMsg] = useState("");
  const [owner, setOwner] = useLocalStore<string>(OWNER_KEY, "");
  const [edit, setEdit] = useState<Outcome | null>(null);
  const [f, setF] = useState({ stage: "", owner: "", method: "" });
  const [year, setYear] = useState(new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear());
  const [goals, setGoals] = useState<Goals>(emptyGoals());
  const [editGoals, setEditGoals] = useState(false);
  useEffect(() => {
    fetch(`/api/outcomes/goals?year=${year}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setGoals(normalizeGoals(j.goals)))
      .catch(() => {});
  }, [year]);
  async function saveGoals(g: Goals) {
    setGoals(g);
    setEditGoals(false);
    await fetch("/api/outcomes/goals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ year, goals: g }) });
  }

  async function load() {
    const r = await fetch("/api/outcomes", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.status === 503) return setState("setup");
    if (!r.ok) {
      setMsg(j.message ?? "불러오기 실패");
      return setState("error");
    }
    const l: Outcome[] = (j.list ?? []).map(normalizeOutcome);
    setList(l);
    setState("ok");
    autoTrack(l);
  }

  // 게재 30일 이내 기사는 탭을 열 때 6시간마다 한 번씩 댓글·공감·랭킹을 새로 기록 (팀 공유)
  async function autoTrack(l: Outcome[]) {
    const now = Date.now();
    const due = l
      .filter((o) => o.stage === "게재" && o.url && o.publishDate && now - new Date(o.publishDate).getTime() < 31 * 86400000)
      .filter((o) => !lastStat(o) || now - new Date(lastStat(o)!.at).getTime() > 6 * 3600000)
      .slice(0, 8);
    for (const o of due) {
      const next = await trackOnce(o);
      if (next) await save(next, true);
    }
  }
  useEffect(() => {
    load();
    // '기획 자료 준비' 탭에서 넘어온 기록
    try {
      const raw = localStorage.getItem(OUTCOME_PREFILL);
      if (raw) {
        localStorage.removeItem(OUTCOME_PREFILL);
        setEdit({ ...newOutcome(JSON.parse(localStorage.getItem(OWNER_KEY) ?? '""')), ...JSON.parse(raw) });
      }
    } catch {
      /* 무시 */
    }
  }, []);

  async function save(o: Outcome, quiet = false) {
    const r = await fetch("/api/outcomes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return quiet ? undefined : alert(j.message ?? j.error ?? "저장 실패");
    setList((cur) => [normalizeOutcome(j.item), ...cur.filter((x) => x.id !== o.id)].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
    if (!quiet) setEdit(null);
  }
  async function remove(id: string) {
    if (!confirm("이 기록을 지울까요? 팀 전체에서 지워집니다.")) return;
    await fetch(`/api/outcomes?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setList((cur) => cur.filter((x) => x.id !== id));
    setEdit(null);
  }

  const owners = useMemo(() => [...new Set(list.map((o) => o.owner).filter(Boolean))], [list]);
  const shown = list.filter((o) => (!f.stage || o.stage === f.stage) && (!f.owner || o.owner === f.owner) && (!f.method || o.method === f.method));
  const all = summarize(shown);
  const tool = summarize(shown.filter((o) => o.method === "툴 활용"));
  const base = summarize(shown.filter((o) => o.method === "기존 방식"));
  const pct = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)}%`);

  if (state === "setup") return <SetupGuide />;

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
            성과 기록 <StorageNote kind="shared" what="기록·목표" />
          </h1>
          <p className="mt-1 text-sm text-slate-500">기획 → 피칭 → 게재 → 대문·면탑까지 팀이 함께 기록합니다. &lsquo;툴 활용&rsquo;과 &lsquo;기존 방식&rsquo;을 나눠 적으면 차이가 숫자로 나옵니다.</p>
        </div>
        <label className="ml-auto text-xs text-slate-500">
          내 이름
          <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="담당자 이름" className={`${pick} mt-0.5 block w-36`} />
        </label>
        <button onClick={() => exportOutcomesXlsx(shown)} className="rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-300 hover:bg-slate-50">
          엑셀 내려받기
        </button>
        <button onClick={() => setEdit(newOutcome(owner))} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700">
          + 기록 추가
        </button>
      </div>

      {state === "error" && <p className="text-sm text-rose-700">{msg}</p>}

      {/* 요약 */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-7">
        <Stat label="기록" value={all.total} />
        <Stat label="피칭" value={all.pitched} />
        <Stat label="게재 (게재율)" value={`${all.published} (${pct(all.publishRate)})`} />
        <Stat label="대문" value={all.daemun} strong />
        <Stat label="면탑" value={all.myeontap} strong />
        <Stat label="랭킹 진입률 (TOP5)" value={pct(all.rankRate)} sub={`피칭 ${all.pitched}건 중 ${all.ranked}건 TOP5 진입`} />
        <Stat label="기사 반응" value={`${all.comments.toLocaleString()}`} sub={`댓글 합계 · 공감 ${all.reactions.toLocaleString()}`} />
      </div>
      <GoalsPanel list={list} year={year} setYear={setYear} goals={goals} onEdit={() => setEditGoals(true)} />
      {editGoals && <GoalEditor value={goals} year={year} onCancel={() => setEditGoals(false)} onSave={saveGoals} />}

      {tool.total > 0 && base.total > 0 && (
        <div className={`${box} overflow-x-auto p-3`}>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="py-1">비교</th>
                <th>기록</th>
                <th>게재율</th>
                <th>대문</th>
                <th>면탑</th>
                <th>TOP5 진입</th>
                <th>랭킹 진입률(TOP5)</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["툴 활용", tool],
                ["기존 방식", base],
              ].map(([k, s]) => {
                const x = s as typeof tool;
                return (
                  <tr key={k as string} className="border-t border-slate-100">
                    <td className="py-1.5 font-medium">{k as string}</td>
                    <td>{x.total}</td>
                    <td>{pct(x.publishRate)}</td>
                    <td>{x.daemun}</td>
                    <td>{x.myeontap}</td>
                    <td>{x.ranked}</td>
                    <td>{pct(x.rankRate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 필터 + 목록 */}
      <div className="flex flex-wrap gap-2 text-sm">
        <select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })} className={pick}>
          <option value="">모든 단계</option>
          {STAGES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} className={pick}>
          <option value="">모든 방식</option>
          <option>툴 활용</option>
          <option>기존 방식</option>
        </select>
        <select value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} className={pick}>
          <option value="">모든 담당자</option>
          {owners.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <span className="self-center text-xs text-slate-400">{state === "loading" ? "불러오는 중…" : `${shown.length}건`}</span>
      </div>

      <div className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">단계</th>
              <th className="px-3 py-2">브랜드 · 헤드라인</th>
              <th className="px-3 py-2">기자 · 매체</th>
              <th className="px-3 py-2">게재</th>
              <th className="px-3 py-2">랭킹 · 반응</th>
              <th className="px-3 py-2">방식</th>
              <th className="px-3 py-2">담당</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((o) => (
              <tr key={o.id} onClick={() => setEdit(o)} className="cursor-pointer hover:bg-slate-50">
                <td className="px-3 py-2">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STAGE_STYLE[o.stage]}`}>{o.stage}</span>
                </td>
                <td className="px-3 py-2">
                  <span className="text-xs text-slate-500">{o.brand}</span> <span className="font-medium">{o.headline || "(헤드라인 없음)"}</span>
                </td>
                <td className="px-3 py-2 text-slate-600">{[o.reporter, o.press].filter(Boolean).join(" · ") || "—"}</td>
                <td className="px-3 py-2 text-xs">
                  {o.stage === "게재" ? (
                    <>
                      {o.daemun && <span className="mr-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">대문</span>}
                      {o.myeontap && <span className="mr-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">면탑</span>}
                      {!o.daemun && !o.myeontap && <span className="text-slate-500">일반</span>}
                      <span className="block text-slate-400">{o.publishDate}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2 text-xs">
                  {o.naverRank ? <span className={o.naverRank <= RANK_TOP ? "font-semibold text-emerald-700" : "text-slate-500"}>{o.naverRank}위{o.naverRank <= RANK_TOP ? " · TOP5" : ""}</span> : "—"}
                  {lastStat(o) && (
                    <span className="block text-slate-400">
                      댓글 {lastStat(o)!.comments ?? "—"} · 공감 {lastStat(o)!.reactions ?? "—"}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-xs">
                  {o.method}
                  {o.tools.includes("기획 자료 AI") && (
                    <span className={`ml-1 rounded px-1 ${o.reviewed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{o.reviewed ? "검수 완료" : "검수 전"}</span>
                  )}
                </td>
                <td className="px-3 py-2 text-xs text-slate-500">{o.owner}</td>
              </tr>
            ))}
            {state === "ok" && !shown.length && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">
                  아직 기록이 없습니다. &lsquo;+ 기록 추가&rsquo;나 &lsquo;기획 자료 준비&rsquo; 탭의 &lsquo;성과 기록에 추가&rsquo;로 시작하세요.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {edit && <Editor value={edit} onCancel={() => setEdit(null)} onSave={save} onDelete={list.some((x) => x.id === edit.id) ? () => remove(edit.id) : undefined} />}
    </div>
  );
}

function Stat({ label, value, sub, strong }: { label: string; value: string | number; sub?: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl px-3 py-2.5 ${strong ? "bg-emerald-50" : "bg-slate-100"}`}>
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`text-xl font-bold ${strong ? "text-emerald-700" : ""}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-400">{sub}</div>}
    </div>
  );
}

/** 게재 기사 주소로 네이버 언론사별 랭킹 진입 여부·최고 순위 확인 (게재일부터 4일) */
async function findRank(url: string, from: string): Promise<{ rank: number | null; title: string; press: string }> {
  const aid = aidOf(url);
  if (!aid || !from) return { rank: null, title: "", press: "" };
  let best: { rank: number; title: string; press: string } | null = null;
  for (let i = 0; i < 4; i++) {
    const d = new Date(new Date(from).getTime() + i * 86400000).toISOString().slice(0, 10);
    const r = await fetch(`/api/archive/day?date=${d}`);
    if (!r.ok) continue;
    const j = await r.json();
    for (const p of j.presses ?? [])
      for (const a of p.articles ?? [])
        if (a.url.includes(aid) && (!best || a.rank < best.rank)) best = { rank: a.rank, title: a.title, press: p.pressName };
  }
  return best ?? { rank: null, title: "", press: "" };
}

function Editor({ value, onCancel, onSave, onDelete }: { value: Outcome; onCancel: () => void; onSave: (o: Outcome) => void; onDelete?: () => void }) {
  const [o, setO] = useState(value);
  const [checking, setChecking] = useState("");
  const set = (p: Partial<Outcome>) => setO((x) => ({ ...x, ...p }));
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Number(v) || 0));
  const needsReview = o.tools.includes("기획 자료 AI") && !o.reviewed && o.stage !== "기획";
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onCancel}>
      <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center">
          <h2 className="text-lg font-semibold">성과 기록</h2>
          <button onClick={onCancel} className="ml-auto text-slate-400 hover:text-slate-700">✕</button>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <L t="담당자"><input value={o.owner} onChange={(e) => set({ owner: e.target.value })} className={field} /></L>
          <L t="브랜드">
            <select value={o.brand} onChange={(e) => set({ brand: e.target.value })} className={field}>
              <option value="">선택</option>
              {ALL_PLAN_BRANDS.map((b) => <option key={b.name}>{b.name}</option>)}
            </select>
          </L>
          <L t="헤드라인" wide><input value={o.headline} onChange={(e) => set({ headline: e.target.value })} className={field} /></L>
          <L t="구분">
            <select value={o.kind} onChange={(e) => set({ kind: e.target.value as Outcome["kind"] })} className={field}><option>기획기사</option><option>보도자료</option></select>
          </L>
          <L t="방식 (비교용)">
            <select value={o.method} onChange={(e) => set({ method: e.target.value as Outcome["method"] })} className={field}><option>툴 활용</option><option>기존 방식</option></select>
          </L>
          {o.method === "툴 활용" && (
            <L t="활용한 기능" wide>
              <div className="flex flex-wrap gap-1.5">
                {TOOLS.map((t) => (
                  <button key={t} onClick={() => set({ tools: o.tools.includes(t) ? o.tools.filter((x) => x !== t) : [...o.tools, t] })}
                    className={`rounded-full px-2.5 py-1 text-xs ${o.tools.includes(t) ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}>{t}</button>
                ))}
              </div>
            </L>
          )}
          {o.tools.includes("기획 자료 AI") && (
            <L t="AI 초안 검수" wide>
              <label className={`flex items-center gap-2 rounded-lg px-3 py-2 ${o.reviewed ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
                <input type="checkbox" checked={o.reviewed} onChange={(e) => set({ reviewed: e.target.checked })} />
                수치·사실·표현을 사람이 확인했습니다 (기자에게 보내기 전 필수)
              </label>
            </L>
          )}
          <L t="단계">
            <select value={o.stage} onChange={(e) => set({ stage: e.target.value as Outcome["stage"] })} className={field}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
          </L>
          <L t="피칭일"><input type="date" value={o.pitchDate} onChange={(e) => set({ pitchDate: e.target.value })} className={field} /></L>
          <L t="기자"><input value={o.reporter} onChange={(e) => set({ reporter: e.target.value })} className={field} /></L>
          <L t="매체"><input value={o.press} onChange={(e) => set({ press: e.target.value })} className={field} /></L>
          {o.stage === "게재" && (
            <>
              <L t="게재일"><input type="date" value={o.publishDate} onChange={(e) => set({ publishDate: e.target.value })} className={field} /></L>
              <L t="게재 위치">
                <div className="flex gap-2 pt-1">
                  <label className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${o.daemun ? "bg-emerald-600 text-white" : "bg-slate-100"}`}>
                    <input type="checkbox" checked={o.daemun} onChange={(e) => set({ daemun: e.target.checked })} /> 대문
                  </label>
                  <label className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${o.myeontap ? "bg-emerald-100 text-emerald-900" : "bg-slate-100"}`}>
                    <input type="checkbox" checked={o.myeontap} onChange={(e) => set({ myeontap: e.target.checked })} /> 면탑
                  </label>
                </div>
              </L>
              <L t="기사 주소 (네이버)" wide>
                <div className="flex gap-2">
                  <input value={o.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://n.news.naver.com/article/…" className={field} />
                  <button
                    onClick={async () => {
                      setChecking("확인 중…");
                      const r = await findRank(o.url, o.publishDate);
                      set({ naverRank: r.rank, publishedTitle: r.title || o.publishedTitle, press: o.press || r.press });
                      setChecking(r.rank ? `${r.press} 많이 본 뉴스 최고 ${r.rank}위` : "게재일부터 4일간 언론사별 랭킹 10위 안에는 없었습니다");
                    }}
                    disabled={!aidOf(o.url) || !o.publishDate}
                    className="shrink-0 rounded-lg bg-white px-2.5 text-xs ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40"
                  >랭킹 확인</button>
                </div>
                {checking && <p className="mt-1 text-xs text-slate-500">{checking}</p>}
              </L>
              <L t="기사 반응 추적 (댓글·공감·랭킹)" wide>
                <div className="rounded-lg border border-slate-200 p-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">
                      {lastStat(o) ? `최근 ${new Date(lastStat(o)!.at).toLocaleString("ko-KR")} · 댓글 ${lastStat(o)!.comments ?? "—"} · 공감 ${lastStat(o)!.reactions ?? "—"} (좋아요 ${lastStat(o)!.like ?? "—"})` : "아직 기록 없음 — 게재 후 30일 동안 탭을 열 때마다 6시간 간격으로 자동 기록"}
                    </span>
                    <button
                      onClick={async () => {
                        setChecking("반응 확인 중…");
                        const next = await trackOnce(o);
                        if (next) {
                          setO(next);
                          setChecking(next.stats.length ? "반응을 기록했습니다" : "");
                        } else setChecking("댓글·공감을 가져오지 못했습니다. 네이버 기사 주소인지 확인해 주세요.");
                      }}
                      disabled={!o.url}
                      className="ml-auto shrink-0 rounded bg-white px-2 py-1 text-xs ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40"
                    >지금 갱신</button>
                  </div>
                  {o.stats.length > 1 && <Spark stats={o.stats} />}
                </div>
              </L>
            </>
          )}
          <L t="메모" wide><textarea value={o.memo} onChange={(e) => set({ memo: e.target.value })} rows={3} className={field} /></L>
        </div>
        {needsReview && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">AI 초안을 쓴 기획입니다. 피칭 단계로 넘기기 전에 &lsquo;AI 초안 검수&rsquo;를 체크해 주세요.</p>}
        <div className="mt-4 flex gap-2">
          {onDelete && <button onClick={onDelete} className="rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">삭제</button>}
          <button onClick={onCancel} className="ml-auto rounded-lg px-3 py-2 text-sm ring-1 ring-slate-300">취소</button>
          <button onClick={() => onSave(o)} disabled={needsReview} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40">저장 (팀 공유)</button>
        </div>
      </div>
    </div>
  );
}

function L({ t, wide, children }: { t: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block ${wide ? "col-span-2" : ""}`}>
      <span className="mb-0.5 block text-xs text-slate-500">{t}</span>
      {children}
    </label>
  );
}

function SetupGuide() {
  return (
    <div className="mx-auto max-w-2xl space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
      <h1 className="text-lg font-bold">성과 기록을 쓰려면 팀 공유 저장소를 한 번 연결해야 합니다</h1>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Vercel 프로젝트 → 왼쪽 메뉴 <b>Storage</b> → <b>Create Database</b></li>
        <li><b>Upstash for Redis</b>(무료 Free 플랜) 선택 → 지역은 Tokyo 또는 Seoul 근처 → 만들기</li>
        <li>만든 저장소에서 <b>Connect Project</b> → 이 프로젝트 선택 (환경변수가 자동으로 추가됩니다)</li>
        <li>Deployments → 맨 위 배포 ⋯ → <b>Redeploy</b></li>
      </ol>
      <p className="text-xs text-amber-800">저장소는 비공개이고, 사이트 전체 암호(SITE_PASSWORD)를 아는 사람만 기록을 보고 쓸 수 있습니다.</p>
    </div>
  );
}

/* ---------------- 반응 추적 ---------------- */
/** 기사 주소로 댓글·공감·랭킹을 한 번 확인해 stats에 덧붙인 새 기록을 돌려줌 (실패하면 null) */
async function trackOnce(o: Outcome): Promise<Outcome | null> {
  if (!o.url) return null;
  try {
    const r = await fetch(`/api/article-stats?url=${encodeURIComponent(o.url)}`, { cache: "no-store" });
    const j = await r.json();
    if (!r.ok || (j.comments == null && j.reactionTotal == null)) return null;
    let rank = o.naverRank;
    if (o.publishDate) {
      const f = await findRank(o.url, o.publishDate);
      if (f.rank) rank = rank ? Math.min(rank, f.rank) : f.rank;
    }
    const snap: StatSnap = { at: new Date().toISOString(), comments: j.comments, reactions: j.reactionTotal, like: j.reactions?.["좋아요"] ?? null, rank };
    return { ...o, naverRank: rank, stats: [...(o.stats ?? []), snap].slice(-60) };
  } catch {
    return null;
  }
}

function Spark({ stats }: { stats: StatSnap[] }) {
  const W = 480, H = 70, P = 4;
  const series = [
    { k: "comments" as const, color: "#0ea5e9", label: "댓글" },
    { k: "reactions" as const, color: "#10b981", label: "공감" },
  ];
  const max = Math.max(1, ...stats.flatMap((s) => [s.comments ?? 0, s.reactions ?? 0]));
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, stats.length - 1);
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  return (
    <div className="mt-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full">
        {series.map((se) => (
          <polyline key={se.k} fill="none" stroke={se.color} strokeWidth={2} points={stats.map((s, i) => `${x(i)},${y(s[se.k] ?? 0)}`).join(" ")} />
        ))}
      </svg>
      <div className="flex gap-3 text-[11px] text-slate-500">
        {series.map((se) => (
          <span key={se.k}><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: se.color }} />{se.label}</span>
        ))}
        <span className="ml-auto">{stats[0].at.slice(5, 10)} → {stats[stats.length - 1].at.slice(5, 10)} · {stats.length}회 기록</span>
      </div>
    </div>
  );
}

/* ---------------- 목표 · 그래프 ---------------- */
function GoalsPanel({ list, year, setYear, goals, onEdit }: { list: Outcome[]; year: number; setYear: (y: number) => void; goals: Goals; onEdit: () => void }) {
  const months = monthly(list, year);
  const tot = months.reduce((a, m) => ({ pitched: a.pitched + m.pitched, published: a.published + m.published, daemun: a.daemun + m.daemun, myeontap: a.myeontap + m.myeontap }), { pitched: 0, published: 0, daemun: 0, myeontap: 0 });
  const nowM = new Date().getFullYear() === year ? new Date().getMonth() : new Date().getFullYear() > year ? 11 : -1;
  const thisMonth = nowM >= 0 ? months[nowM] : null;
  const hasGoal = GOAL_KEYS.some((g) => yearGoal(goals, g.key) > 0);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">목표 대비 실적</h2>
        <select value={year} onChange={(e) => setYear(+e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
          {[2026, 2027, 2028].map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <button onClick={onEdit} className="ml-auto rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-slate-300 hover:bg-slate-50">{hasGoal ? "목표 수정" : "목표 설정"}</button>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        {GOAL_KEYS.map(({ key, label }) => (
          <div key={key} className="rounded-lg bg-slate-50 p-3">
            <div className="text-xs text-slate-500">{label}</div>
            <Progress label={goals.year[key] ? "연간" : "연간(월 합계)"} value={tot[key as keyof typeof tot]} goal={yearGoal(goals, key)} />
            {thisMonth && <Progress label={`${nowM + 1}월`} value={thisMonth[key as keyof typeof thisMonth] as number} goal={goals.months[key][nowM]} />}
          </div>
        ))}
      </div>
      {months.some((m) => m.pitched || m.published) || GOAL_KEYS.some(({ key }) => goals.months[key].some(Boolean)) ? (
        <MonthlyChart months={months} goals={goals} />
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
          아직 {year}년 기록과 목표가 없습니다. &lsquo;새 기록&rsquo;으로 첫 피칭을 남기거나 &lsquo;목표 수정&rsquo;에서 월별 목표를 넣으면 월별 그래프가 그려집니다.
        </p>
      )}
    </div>
  );
}

function Progress({ label, value, goal }: { label: string; value: number; goal: number }) {
  const pct = goal ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  return (
    <div className="mt-1.5">
      <div className="flex items-baseline text-xs">
        <span className="text-slate-500">{label}</span>
        <span className="ml-auto font-semibold text-slate-800">{value}</span>
        <span className="text-slate-400">{goal ? ` / ${goal} (${pct}%)` : " / 목표 없음"}</span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-600" : "bg-emerald-400"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** 월별 막대: 대문 / 면탑 / 그 외 게재를 나란히, 피칭은 연한 막대, 월 목표(대문+면탑)는 점선 */
function MonthlyChart({ months, goals }: { months: ReturnType<typeof monthly>; goals: Goals }) {
  const W = 1400, H = 230, L = 30, B = 24, T = 20;
  const goalOf = (i: number) => goals.months.daemun[i] + goals.months.myeontap[i];
  const goalLine = Math.max(0, ...months.map((_, i) => goalOf(i)));
  const max = Math.max(4, goalLine, ...goals.months.published, ...months.map((m) => Math.max(m.pitched, m.published)));
  const cw = (W - L) / 12;
  const y = (v: number) => H - B - (v / max) * (H - B - T);
  const bars = [
    { k: "pitched" as const, color: "#e2e8f0", label: "피칭" },
    { k: "published" as const, color: "#94a3b8", label: "게재" },
    { k: "myeontap" as const, color: "#6ee7b7", label: "면탑" },
    { k: "daemun" as const, color: "#059669", label: "대문" },
  ];
  const bw = (cw - 10) / bars.length;
  const [tip, setTip] = useState<string>("");
  return (
    <div className="mt-4">
      <div className="mb-1 flex flex-wrap gap-3 text-[11px] text-slate-500">
        {bars.map((b) => (
          <span key={b.k}><span className="mr-1 inline-block h-2 w-3 rounded-sm align-middle" style={{ background: b.color }} />{b.label}</span>
        ))}
        {goalLine > 0 && <span><span className="mr-1 inline-block w-4 border-t-2 border-dashed border-rose-400 align-middle" />월별 목표(대문+면탑)</span>}
        <span className="ml-auto text-slate-600">{tip}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setTip("")}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(max * t)} y2={y(max * t)} stroke="#f1f5f9" />
            <text x={L - 4} y={y(max * t) + 3} fontSize="10" textAnchor="end" fill="#94a3b8">{Math.round(max * t)}</text>
          </g>
        ))}
        {months.map((m, i) => (
          <g key={m.m} onMouseEnter={() => setTip(`${m.m}월 · 피칭 ${m.pitched}/${goals.months.pitched[i] || "-"} · 게재 ${m.published}/${goals.months.published[i] || "-"} · 대문 ${m.daemun}/${goals.months.daemun[i] || "-"} · 면탑 ${m.myeontap}/${goals.months.myeontap[i] || "-"} · 랭킹 TOP5 ${m.ranked} · 댓글 ${m.comments} · 공감 ${m.reactions}`)}>
            <rect x={L + i * cw} y={T} width={cw} height={H - B - T} fill="transparent" />
            {bars.map((b, j) => (
              <rect key={b.k} x={L + i * cw + 5 + j * bw} y={y(m[b.k])} width={bw - 2} height={H - B - y(m[b.k])} rx={2} fill={b.color} />
            ))}
            <text x={L + i * cw + cw / 2} y={H - 8} fontSize="11" textAnchor="middle" fill="#64748b">{m.m}월</text>
            {goalOf(i) > 0 && (
              <>
                <line x1={L + i * cw + 3} x2={L + (i + 1) * cw - 3} y1={y(goalOf(i))} y2={y(goalOf(i))} stroke="#fb7185" strokeWidth={1.5} strokeDasharray="5 4" />
                {(i === 0 || goalOf(i) !== goalOf(i - 1)) && (
                  <text x={L + i * cw + 5} y={y(goalOf(i)) - 4} fontSize="10" fill="#e11d48">목표 {goalOf(i)}</text>
                )}
              </>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

function GoalEditor({ value, year, onCancel, onSave }: { value: Goals; year: number; onCancel: () => void; onSave: (g: Goals) => void }) {
  const [g, setG] = useState<Goals>(normalizeGoals(value));
  const num = (v: string) => Math.max(0, Number(v) || 0);
  const setMonth = (k: GoalKey, i: number, v: string) =>
    setG((x) => ({ ...x, months: { ...x.months, [k]: x.months[k].map((n, j) => (j === i ? num(v) : n)) } }));
  const fillAll = (k: GoalKey, v: number) => setG((x) => ({ ...x, months: { ...x.months, [k]: x.months[k].map(() => v) } }));
  const setYear = (k: GoalKey, v: string) => setG((x) => ({ ...x, year: { ...x.year, [k]: num(v) } }));
  const sum = (k: GoalKey) => g.months[k].reduce((a, b) => a + b, 0);
  const cell = "w-14 rounded border border-slate-300 px-1.5 py-1 text-center text-sm";
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4" onClick={onCancel}>
      <div className="max-h-full w-full max-w-5xl overflow-auto rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-1 text-lg font-semibold">{year}년 팀 목표</h2>
        <p className="mb-3 text-xs text-slate-500">
          달마다 목표를 따로 넣을 수 있습니다. 시즌(예: 2·3월 새 학기, 9·10월 FW)에 맞춰 높게 잡으세요. 연간 목표 칸을 비우면 월 목표 합계가 연간 목표가 됩니다. 팀 전체가 같은 목표를 봅니다.
        </p>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="whitespace-nowrap py-1 pr-2 text-left">항목</th>
                {Array.from({ length: 12 }, (_, i) => (
                  <th key={i} className="px-0.5 font-medium">{i + 1}월</th>
                ))}
                <th className="whitespace-nowrap px-2 font-medium">월 합계</th>
                <th className="px-2 font-medium">연간 목표</th>
                <th className="px-2 text-left font-medium">한 번에 채우기</th>
              </tr>
            </thead>
            <tbody>
              {GOAL_KEYS.map(({ key, label }) => (
                <tr key={key}>
                  <td className="whitespace-nowrap py-1.5 pr-2 font-medium">{label}</td>
                  {g.months[key].map((v, i) => (
                    <td key={i} className="px-0.5">
                      <input type="number" min={0} value={v || ""} onChange={(e) => setMonth(key, i, e.target.value)} className={cell} />
                    </td>
                  ))}
                  <td className="px-2 text-center font-semibold text-slate-700">{sum(key)}</td>
                  <td className="px-2">
                    <input type="number" min={0} value={g.year[key] || ""} placeholder={String(sum(key))} onChange={(e) => setYear(key, e.target.value)} className={`${cell} w-16`} />
                  </td>
                  <td className="px-2">
                    <FillAll onFill={(v) => fillAll(key, v)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-lg px-3 py-2 text-sm ring-1 ring-slate-300">취소</button>
          <button onClick={() => onSave(g)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">저장 (팀 공유)</button>
        </div>
      </div>
    </div>
  );
}

/** 12개월에 같은 값을 한 번에 넣는 작은 입력칸 */
function FillAll({ onFill }: { onFill: (v: number) => void }) {
  const [v, setV] = useState("");
  return (
    <span className="flex items-center gap-1">
      <input type="number" min={0} value={v} onChange={(e) => setV(e.target.value)} placeholder="값" className="w-14 rounded border border-slate-300 px-1.5 py-1 text-center text-sm" />
      <button onClick={() => v !== "" && onFill(Math.max(0, Number(v) || 0))} className="whitespace-nowrap rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200">
        모든 달에
      </button>
    </span>
  );
}
