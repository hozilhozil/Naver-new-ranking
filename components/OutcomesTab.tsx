"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocalStore } from "@/lib/useFashionArchive";
import { ALL_PLAN_BRANDS } from "@/lib/elandBrands";
import { aidOf } from "@/lib/archiveFormat";
import { exportOutcomesXlsx, newOutcome, PLACEMENTS, STAGES, summarize, TOOLS, type Outcome } from "@/lib/outcomes";

export const OUTCOME_PREFILL = "naver-ranking:outcome-prefill";
const OWNER_KEY = "naver-ranking:owner-name";
const box = "rounded-xl border border-slate-200 bg-white";
const field = "w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500";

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

  async function load() {
    const r = await fetch("/api/outcomes", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.status === 503) return setState("setup");
    if (!r.ok) {
      setMsg(j.message ?? "불러오기 실패");
      return setState("error");
    }
    setList(j.list ?? []);
    setState("ok");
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

  async function save(o: Outcome) {
    const r = await fetch("/api/outcomes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return alert(j.message ?? j.error ?? "저장 실패");
    setList((cur) => [j.item, ...cur.filter((x) => x.id !== o.id)].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
    setEdit(null);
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-bold">성과 기록</h1>
          <p className="mt-1 text-sm text-slate-500">기획 → 피칭 → 게재 → 대문·면탑까지 팀이 함께 기록합니다. &lsquo;툴 활용&rsquo;과 &lsquo;기존 방식&rsquo;을 나눠 적으면 차이가 숫자로 나옵니다.</p>
        </div>
        <label className="ml-auto text-xs text-slate-500">
          내 이름
          <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="담당자 이름" className={`${field} mt-0.5 w-32`} />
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
      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        <Stat label="기록" value={all.total} />
        <Stat label="피칭" value={all.pitched} />
        <Stat label="게재 (게재율)" value={`${all.published} (${pct(all.publishRate)})`} />
        <Stat label="대문·면탑" value={all.topPlacement} strong />
        <Stat label="네이버 랭킹 진입" value={all.ranked} />
        <Stat label="시간 단축률" value={pct(all.savedPct)} sub={all.avgMinutes != null ? `평균 ${Math.round(all.avgMinutes)}분 / 기존 ${Math.round(all.avgBaseline ?? 0)}분` : "소요 시간을 적으면 계산"} />
      </div>
      {tool.total > 0 && base.total > 0 && (
        <div className={`${box} overflow-x-auto p-3`}>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="py-1">비교</th>
                <th>기록</th>
                <th>게재율</th>
                <th>대문·면탑</th>
                <th>랭킹 진입</th>
                <th>평균 소요</th>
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
                    <td>{x.topPlacement}</td>
                    <td>{x.ranked}</td>
                    <td>{x.avgMinutes != null ? `${Math.round(x.avgMinutes)}분` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 필터 + 목록 */}
      <div className="flex flex-wrap gap-2 text-sm">
        <select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })} className={`${field} w-auto`}>
          <option value="">모든 단계</option>
          {STAGES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} className={`${field} w-auto`}>
          <option value="">모든 방식</option>
          <option>툴 활용</option>
          <option>기존 방식</option>
        </select>
        <select value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} className={`${field} w-auto`}>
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
              <th className="px-3 py-2">랭킹</th>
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
                      <span className={/대문|면탑/.test(o.placement) ? "font-semibold text-emerald-700" : ""}>{o.placement}</span>
                      <span className="block text-slate-400">{o.publishDate}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2 text-xs">{o.naverRank ? `${o.naverRank}위` : "—"}</td>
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
                <select value={o.placement} onChange={(e) => set({ placement: e.target.value as Outcome["placement"] })} className={field}>{PLACEMENTS.map((p) => <option key={p}>{p}</option>)}</select>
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
            </>
          )}
          <L t="이번 소요 시간(분)"><input type="number" value={o.minutes ?? ""} onChange={(e) => set({ minutes: num(e.target.value) })} placeholder="기획~기획자료 완성" className={field} /></L>
          <L t="기존 방식이면(분)"><input type="number" value={o.baselineMinutes ?? ""} onChange={(e) => set({ baselineMinutes: num(e.target.value) })} placeholder="예상 시간" className={field} /></L>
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
