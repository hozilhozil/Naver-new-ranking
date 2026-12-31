"use client";

import { useEffect, useMemo, useState } from "react";
import { StorageNote, useReporters } from "./ReportersTab";
import { useLocalStore } from "@/lib/useFashionArchive";
import { useBeatList } from "@/lib/beatList";
import { ALL_PLAN_BRANDS, brandByName } from "@/lib/elandBrands";
import { BRAND_PROFILE } from "@/lib/headlineStudio";
import type { TrendWeek } from "@/lib/trendPhrases";
import type { GlobalDay } from "@/lib/globalFormat";
import { buildEvidence, DOC_SECTIONS, FACT_FIELDS, recommendReporters, topicKeywords, type Evidence, type PitchDoc, type PitchInput } from "@/lib/pitch";
import { downloadPitchDocx } from "@/lib/pitchDocx";
import { OUTCOME_PREFILL } from "./OutcomesTab";
import { PITCH_PREFILL, type PitchPrefill } from "@/lib/pitchPrefill";

const KEY_STORE = "naver-ranking:pitch-key";
const PRESET_STORE = "naver-ranking:brand-presets"; // 브랜드별 기본 팩트·금기 (이 브라우저)
type BrandPreset = { product?: string; taboo?: string };
const DRAFT_STORE = "naver-ranking:pitch-draft";
type Draft = { input: PitchInput; month: number; year?: number; doc: PitchDoc | null; evidence: Evidence | null; at: string };

/** 기본 배포 시점 = 다음 달 */
function nextMonth() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}
const RELEASE_OPTIONS = (() => {
  const out: { year: number; month: number }[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < 13; i++) {
    out.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
    d.setMonth(d.getMonth() + 1);
  }
  return out;
})();

const box = "rounded-xl border border-slate-200 bg-white";
const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

export default function PitchTab() {
  const { loading, rows, reporters, last } = useReporters();
  const beat = useBeatList();
  const [pass, setPass] = useLocalStore<string>(KEY_STORE, "");
  const [draft, setDraft] = useLocalStore<Draft>(DRAFT_STORE, {
    input: { brand: "스파오", headline: "", subtitle: "", memo: "" },
    ...nextMonth(),
    doc: null,
    evidence: null,
    at: "",
  });
  const { input: inp, doc, evidence } = draft;
  // 예전 초안(연도 없음)이거나 지난 달이면 다음 달로 맞춤
  const releaseYear = draft.year ?? nextMonth().year;
  useEffect(() => {
    const n = nextMonth();
    if (!draft.year || draft.year * 12 + draft.month < n.year * 12 + n.month - 1) setDraft((d) => ({ ...d, ...n }));
    // 다른 탭에서 보낸 내용 채우기
    const raw = localStorage.getItem(PITCH_PREFILL);
    if (raw) {
      localStorage.removeItem(PITCH_PREFILL);
      try {
        const p = JSON.parse(raw) as PitchPrefill;
        setDraft((d) => ({
          ...d,
          input: (() => {
            const brand = p.brand || d.input.brand;
            let pr: BrandPreset = {};
            try {
              pr = (JSON.parse(localStorage.getItem(PRESET_STORE) ?? "{}") as Record<string, BrandPreset>)[brand] ?? {};
            } catch {}
            return { brand, headline: p.headline ?? "", subtitle: p.subtitle ?? "", memo: p.memo ?? "", product: pr.product ?? "", taboo: pr.taboo ?? "" };
          })(),
          ...(p.release ? { year: +p.release.slice(0, 4), month: +p.release.slice(5, 7) } : {}),
          doc: null,
          evidence: null,
          at: "",
        }));
        setSentFrom(true);
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [sentFrom, setSentFrom] = useState(false);
  const setInp = (p: Partial<PitchInput>) => setDraft((d) => ({ ...d, input: { ...d.input, ...p } }));
  const [presets, setPresets] = useLocalStore<Record<string, BrandPreset>>(PRESET_STORE, {});
  const preset = presets[inp.brand] ?? {};
  // 브랜드를 바꾸면 그 브랜드 기본값(대표 상품·금기)을 채움 — 이미 적은 값은 그대로
  const changeBrand = (brand: string) => {
    const p = presets[brand] ?? {};
    setDraft((d) => ({ ...d, input: { ...d.input, brand, taboo: p.taboo ?? "", product: d.input.product || p.product || "" } }));
  };
  const savePreset = () => setPresets((all) => ({ ...all, [inp.brand]: { product: inp.product ?? "", taboo: inp.taboo ?? "" } }));

  // 근거 데이터 (비용 없음)
  const [recentWeeks, setRecentWeeks] = useState<TrendWeek[]>([]);
  const [digest, setDigest] = useState<Parameters<typeof buildEvidence>[0]["digest"]>([]);
  const [globalDays, setGlobalDays] = useState<GlobalDay[]>([]);
  useEffect(() => {
    fetch("/api/archive/trends?weeks=4").then((r) => r.json()).then((j) => setRecentWeeks(j.weeks ?? [])).catch(() => {});
    fetch("/api/archive/trends?digest=1").then((r) => r.json()).then((j) => setDigest(j.weeks ?? [])).catch(() => {});
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
    fetch(`/api/archive/global?from=${from}&to=${to}`).then((r) => r.json()).then((j) => setGlobalDays(j.days ?? [])).catch(() => {});
  }, []);

  const keywords = useMemo(() => topicKeywords(inp.headline, inp.subtitle), [inp.headline, inp.subtitle]);
  const liveEvidence = useMemo(
    () => (inp.headline.trim() ? buildEvidence({ input: inp, rows, recentWeeks, digest, globalDays, month: draft.month, year: releaseYear }) : null),
    [inp, rows, recentWeeks, digest, globalDays, draft.month, releaseYear]
  );
  const recs = useMemo(() => recommendReporters(reporters, beat.index, keywords), [reporters, beat.index, keywords]);

  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [askPass, setAskPass] = useState(false);
  const [includeReporters, setIncludeReporters] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  useEffect(() => setReviewed(false), [draft.at]); // 새로 작성하면 검수를 다시 받음
  function toOutcome() {
    localStorage.setItem(
      OUTCOME_PREFILL,
      JSON.stringify({
        brand: inp.brand,
        headline: doc?.headline || inp.headline,
        method: "툴 활용",
        tools: ["기획 자료 AI", "트렌드 리포트", "랭킹 분석", ...(recs.length ? ["기자 추천"] : [])],
        reviewed,
      })
    );
    location.hash = "outcomes";
    location.reload();
  }

  async function call(body: object) {
    const res = await fetch("/api/pitch", { method: "POST", headers: { "content-type": "application/json", "x-pitch-key": pass }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setAskPass(true);
      throw new Error("기획 자료 암호를 확인해 주세요.");
    }
    if (!res.ok) throw new Error(j.message ?? j.error ?? `오류 (HTTP ${res.status})`);
    return j;
  }
  const payload = (ev: Evidence) => ({
    input: inp,
    release: `${releaseYear}년 ${draft.month}월`,
    brandIntro: `이랜드월드가 전개하는 ${brandByName(inp.brand)?.desc ?? ""} ${inp.brand}${BRAND_PROFILE[inp.brand] ? ` (주 고객: ${BRAND_PROFILE[inp.brand].target}, 강점: ${BRAND_PROFILE[inp.brand].strength})` : ""}`,
    evidence: ev,
  });

  const needDiff = !!liveEvidence?.lastYear?.length && !inp.diff?.trim();
  async function writeAll() {
    if (!inp.headline.trim()) return setErr("헤드라인을 먼저 써 주세요.");
    if (needDiff) return setErr("작년 같은 시기에 비슷한 랭킹 기사가 있습니다. 아래 '작년과 다른 점'을 한 줄 적어 주세요.");
    if (!pass) return setAskPass(true);
    setErr("");
    setBusy("all");
    try {
      const ev = liveEvidence!;
      const j = await call({ mode: "full", ...payload(ev) });
      const d = j.doc as PitchDoc;
      setDraft((x) => ({ ...x, evidence: ev, doc: { ...emptyDoc(), ...d }, at: new Date().toISOString() }));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(null);
  }
  async function rewrite(key: keyof PitchDoc, label: string) {
    if (!doc || !evidence) return;
    setErr("");
    setBusy(key);
    try {
      const j = await call({ mode: "section", section: `${label}(${key})`, doc, ...payload(evidence) });
      setDraft((x) => ({ ...x, doc: { ...x.doc!, [key]: j.value } }));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(null);
  }
  const setDoc = (p: Partial<PitchDoc>) => setDraft((x) => ({ ...x, doc: { ...x.doc!, ...p } }));

  const ev = evidence && doc ? evidence : liveEvidence;

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-6">
      <div>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
          기획 자료 준비 <StorageNote kind="local" what="입력·초안" /> <StorageNote kind="paid" />
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          브랜드와 헤드라인을 넣으면 사이트의 랭킹·트렌드·글로벌 이슈에서 근거를 모으고, Claude가 대문·면탑 기획 자료 초안을 씁니다. 헤드라인을 쓰면 아래에 근거와 추천 기자가 바로 뜹니다(무료). 근거가 부실하면 헤드라인을 고친 뒤, 충분할 때만 &lsquo;AI 기획자료 작성&rsquo;(유료)을 누르세요.
        </p>
      </div>

      {/* 입력 */}
      <div className={`${box} p-4`}>
        <div className="grid gap-3 md:grid-cols-[160px_1fr]">
          <label className="pt-2 text-sm text-slate-600">브랜드</label>
          <div className="flex gap-2">
            <select value={inp.brand} onChange={(e) => changeBrand(e.target.value)} className={`${input} max-w-[200px]`}>
              {ALL_PLAN_BRANDS.map((b) => (
                <option key={b.name}>{b.name}</option>
              ))}
            </select>
            <select
              value={`${releaseYear}-${draft.month}`}
              onChange={(e) => {
                const [y, m] = e.target.value.split("-").map(Number);
                setDraft((d) => ({ ...d, year: y, month: m }));
              }}
              className={`${input} max-w-[190px]`}
              title="배포 예정 시점 — 과거 같은 달의 흐름을 근거로 씁니다"
            >
              {[...RELEASE_OPTIONS, ...(RELEASE_OPTIONS.some((o) => o.year === releaseYear && o.month === draft.month) ? [] : [{ year: releaseYear, month: draft.month }])].map((o) => (
                <option key={`${o.year}-${o.month}`} value={`${o.year}-${o.month}`}>
                  배포 {o.year}년 {o.month}월
                </option>
              ))}
            </select>
          </div>
          <label className="pt-2 text-sm text-slate-600">헤드라인</label>
          <input value={inp.headline} onChange={(e) => setInp({ headline: e.target.value })} placeholder="패딩 대신 코트…따뜻한 겨울에 '출근룩 코트' 다시 뜬다" className={input} />
          <label className="pt-2 text-sm text-slate-600">부제 (선택)</label>
          <input value={inp.subtitle} onChange={(e) => setInp({ subtitle: e.target.value })} placeholder="미쏘, 울 블렌드 코트 판매 [공란]% 증가" className={input} />
          <label className="pt-2 text-sm text-slate-600">
            내부 자료 메모 (선택)
            <span className="block text-[11px] text-slate-400">실적·상품명·담당자 코멘트</span>
          </label>
          <textarea value={inp.memo} onChange={(e) => setInp({ memo: e.target.value })} rows={3} placeholder="여기 적은 수치·사실만 초안에 수치로 들어갑니다. 없으면 [공란]으로 남깁니다." className={`${input} resize-y`} />
          {FACT_FIELDS.map(({ key, label, ph }) => (
            <FactRow key={key} label={label}>
              <input value={(inp[key] as string) ?? ""} onChange={(e) => setInp({ [key]: e.target.value })} placeholder={ph} className={input} />
            </FactRow>
          ))}
          <label className="pt-2 text-sm text-slate-600">
            금기·주의 (선택)
            <span className="block text-[11px] text-slate-400">브랜드별 기본값으로 저장 가능</span>
          </label>
          <div className="flex gap-2">
            <input value={inp.taboo ?? ""} onChange={(e) => setInp({ taboo: e.target.value })} placeholder="예: 경쟁사 실명 비교 금지, '최초' 표현 금지, 가격 강조 금지" className={input} />
            <button
              onClick={savePreset}
              title="대표 상품·금기를 이 브랜드의 기본값으로 저장 (이 브라우저)"
              className={`shrink-0 rounded-lg px-3 text-xs ring-1 ${preset.taboo === (inp.taboo ?? "") && preset.product === (inp.product ?? "") && (preset.taboo || preset.product) ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50"}`}
            >
              {inp.brand} 기본값 저장
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {keywords.length > 0 && (
            <span className="text-xs text-slate-500">
              주제 키워드: {keywords.map((k) => <span key={k} className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">{k}</span>)}
            </span>
          )}
          <button
            onClick={writeAll}
            disabled={!!busy || loading}
            className="ml-auto rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {busy === "all" ? "작성 중… (20~40초)" : doc ? "처음부터 다시 작성 (유료)" : "AI 기획자료 작성 (유료)"}
          </button>
        </div>
        {err && <p className="mt-2 text-sm text-rose-700">{err}</p>}
        {(askPass || !pass) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            기획 자료 암호(Vercel의 PITCH_PASSWORD)를 한 번 넣어 두면 이 브라우저에 기억합니다.
            <input type="password" defaultValue={pass} onBlur={(e) => { setPass(e.target.value); setAskPass(false); }} className="w-48 rounded border border-amber-300 bg-white px-2 py-1" />
          </div>
        )}
      </div>

      {sentFrom && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">다른 탭에서 보낸 내용으로 채웠습니다. 브랜드와 헤드라인을 다듬은 뒤 아래 근거를 확인하세요.</p>}

      {/* 근거 */}
      {!ev && (
        <p className={`${box} px-4 py-6 text-center text-sm text-slate-500`}>헤드라인을 쓰면 근거(트렌드·랭킹 기사·글로벌 이슈)와 추천 기자가 여기에 바로 뜹니다 — 무료</p>
      )}
      {ev && (
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          근거 미리보기 <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">무료</span>
          <span className="text-xs font-normal text-slate-500">
            트렌드 {ev.recentTrends.length + ev.seasonTrends.length} · 랭킹 기사 {ev.articles.length} · 글로벌 {ev.global.length} · 추천 기자 {recs.length}명
            {ev.recentTrends.length + ev.seasonTrends.length + ev.articles.length + ev.global.length < 3 && <b className="ml-1 text-amber-700">— 근거가 적습니다. AI 작성 전에 헤드라인 키워드를 바꿔 보세요</b>}
          </span>
        </p>
      )}
      {ev && (
        <div className="grid gap-3 md:grid-cols-3">
          <EvidenceBox title="같은 시기 트렌드" empty="키워드와 맞는 흐름이 없습니다">
            {[...ev.recentTrends.slice(0, 5), ...ev.seasonTrends.slice(0, 5)].map((t, i) => (
              <li key={i}>
                <span className="font-medium">{t.phrase}{t.signal ? ` ${t.signal}` : ""}</span> <span className="text-slate-400">{t.when} · {t.articles}건</span>
              </li>
            ))}
          </EvidenceBox>
          <EvidenceBox title="비슷한 패션 랭킹 기사" empty="같은 키워드로 랭킹에 오른 기사가 없습니다 — 새로운 소재입니다">
            {ev.articles.slice(0, 7).map((a, i) => (
              <li key={i}>
                {a.risk && <span title={`논란·사고 기사(${a.risk.join(", ")}) — 긍정 근거로 쓰지 마세요`} className="mr-1 rounded bg-rose-50 px-1 text-[10px] font-semibold text-rose-700">리스크</span>}
                <a href={a.url} target="_blank" rel="noreferrer" className="hover:underline">{a.title}</a> <span className="text-slate-400">{a.date.slice(2).replaceAll("-", ".")} {a.press} {a.rank}위</span>
              </li>
            ))}
          </EvidenceBox>
          <EvidenceBox title="글로벌 이슈 (최근 90일)" empty="관련 해외 이슈가 없습니다">
            {ev.global.map((g, i) => (
              <li key={i}>
                <span className="font-medium">{g.name}</span> <span className="text-slate-400">{g.date} · 해외 {g.sources}곳 · {g.gap}</span>
              </li>
            ))}
          </EvidenceBox>
          {ev.bridge && <p className="text-xs text-emerald-800 md:col-span-3">브랜드 연결고리: {ev.bridge}</p>}
          {!!ev.lastYear?.length && (
            <div className={`${box} p-3 md:col-span-3 ${needDiff ? "border-amber-300 bg-amber-50/40" : ""}`}>
              <p className="mb-1.5 text-sm font-semibold text-slate-700">
                작년 같은 달({releaseYear - 1}년 {draft.month}월) 비슷한 랭킹 기사 <span className="text-xs font-normal text-slate-500">— 같은 기획을 반복하지 않도록 차별점을 한 줄 적어 주세요 (AI 작성 전 필수)</span>
              </p>
              <ul className="mb-2 space-y-1 text-xs">
                {ev.lastYear.map((a, i) => (
                  <li key={i}>
                    <a href={a.url} target="_blank" rel="noreferrer" className="hover:underline">{a.title}</a> <span className="text-slate-400">{a.date.slice(2).replaceAll("-", ".")} {a.press} {a.rank}위</span>
                  </li>
                ))}
              </ul>
              <input value={inp.diff ?? ""} onChange={(e) => setInp({ diff: e.target.value })} placeholder="작년과 다른 점 (예: 작년은 가격 경쟁, 올해는 출근룩 수요와 소재 차별화)" className={input} />
            </div>
          )}
        </div>
      )}

      {/* 초안 */}
      {doc && (
        <div className={`${box} p-5`}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">기획자료 초안</h2>
            <span className="text-xs text-slate-400">{draft.at && new Date(draft.at).toLocaleString("ko-KR")} 작성 · 칸을 눌러 직접 고칠 수 있습니다(무료)</span>
            <label className={`ml-auto flex items-center gap-1 rounded px-2 py-1 text-xs ${reviewed ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
              <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> 수치·사실·표현을 사람이 검수함
            </label>
            <label className="flex items-center gap-1 text-xs text-slate-600">
              <input type="checkbox" checked={includeReporters} onChange={(e) => setIncludeReporters(e.target.checked)} /> 추천 기자 표 포함(내부용)
            </label>
            <button
              onClick={() => downloadPitchDocx({ input: inp, doc, evidence, reporters: recs, includeReporters })}
              disabled={!reviewed}
              title={reviewed ? "" : "검수 체크 후 저장할 수 있습니다"}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              워드로 저장
            </button>
            <button onClick={toOutcome} className="rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-slate-300 hover:bg-slate-50">
              성과 기록에 추가
            </button>
          </div>
          <input value={doc.headline} onChange={(e) => setDoc({ headline: e.target.value })} className="w-full border-b border-slate-200 pb-1 text-xl font-bold outline-none" />
          <textarea
            value={doc.subtitles.join("\n")}
            onChange={(e) => setDoc({ subtitles: e.target.value.split("\n") })}
            rows={Math.max(1, doc.subtitles.length)}
            className="mt-1 w-full resize-none text-sm text-slate-600 outline-none"
          />
          <div className="mt-3 space-y-4">
            {DOC_SECTIONS.map(({ key, label }) => (
              <section key={key}>
                <div className="mb-1 flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-800">{label}</h3>
                  <button onClick={() => rewrite(key, label)} disabled={!!busy} className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-40">
                    {busy === key ? "다시 쓰는 중…" : "이 항목만 다시 쓰기"}
                  </button>
                </div>
                <SectionEditor value={doc[key]} onChange={(v) => setDoc({ [key]: v } as Partial<PitchDoc>)} />
              </section>
            ))}
          </div>
        </div>
      )}

      {/* 기자 추천 */}
      {inp.headline.trim() && (
        <div className={`${box} p-4`}>
          <h2 className="text-base font-semibold">피칭 추천 기자</h2>
          <p className="mb-3 text-xs text-slate-500">
            출입기자 명단에 있고, 패션 랭킹 기사를 쓴 적이 있지만, &lsquo;{keywords.slice(0, 3).join("·") || "이 주제"}&rsquo; 주제로는 랭킹 기사를 쓴 적이 없는 기자입니다. 기자 정보는 AI에 보내지 않습니다.
          </p>
          {!beat.rows.length ? (
            <p className="text-sm text-amber-800">A급 기자 찾기 탭에서 출입기자 명단(공유판 엑셀)을 먼저 올려 주세요.</p>
          ) : recs.length ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {recs.map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded px-1.5 text-[11px] font-bold ${r.grade === "A" ? "bg-emerald-600 text-white" : r.grade === "B" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>{r.grade}</span>
                    <b>{r.name}</b>
                    <span className="text-slate-500">{r.pressName}</span>
                    <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-600">{r.category}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{r.reason}</p>
                  <p className="text-[11px] text-amber-800">NEW 담당 {r.beat || "미기재"}{r.dept ? ` · ${r.dept}` : ""}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">조건에 맞는 출입기자가 없습니다.</p>
          )}
        </div>
      )}
    </div>
  );
}

const emptyDoc = (): PitchDoc => ({ planSentence: "", headline: "", subtitles: [], background: "", direction: "", materials: [], outline: [], quote: "", checklist: [], pitchNote: "" });

function EvidenceBox({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const has = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <div className={`${box} p-3`}>
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      {has ? <ul className="space-y-1 text-xs leading-snug text-slate-700">{children}</ul> : <p className="text-xs text-slate-400">{empty}</p>}
    </div>
  );
}

/** 문자열 / 문자열 배열 / {title, body} 배열을 그대로 고칠 수 있는 칸 */
function SectionEditor({ value, onChange }: { value: PitchDoc[keyof PitchDoc]; onChange: (v: PitchDoc[keyof PitchDoc]) => void }) {
  const cls = "w-full resize-y rounded-lg border border-transparent bg-slate-50 px-3 py-2 text-sm leading-relaxed outline-none hover:border-slate-200 focus:border-emerald-400 focus:bg-white";
  if (typeof value === "string") return <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={Math.min(12, Math.max(2, Math.ceil(value.length / 70)))} className={cls} />;
  if (Array.isArray(value) && value.every((v) => typeof v === "string"))
    return <textarea value={(value as string[]).join("\n")} onChange={(e) => onChange(e.target.value.split("\n"))} rows={Math.max(2, value.length)} className={cls} />;
  const items = value as { title: string; body: string }[];
  return (
    <div className="space-y-2">
      {items.map((o, i) => (
        <div key={i}>
          <input
            value={o.title}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
            className="w-full bg-transparent text-sm font-medium outline-none"
          />
          <textarea
            value={o.body}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))}
            rows={2}
            className={cls}
          />
        </div>
      ))}
    </div>
  );
}

function FactRow({ label, children }: { label: string; children: React.ReactElement<{ value?: string }> }) {
  const empty = !String(children.props.value ?? "").trim();
  return (
    <>
      <label className="flex items-center gap-1.5 pt-2 text-sm text-slate-600">
        {label}
        {empty && <span className="rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800" title="비어 있으면 AI가 이 부분을 [공란]으로 남깁니다">확인필요</span>}
      </label>
      {children}
    </>
  );
}
