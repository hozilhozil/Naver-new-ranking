"use client";

/**
 * 출입기자 명단 (구글 시트 → Apps Script 웹 앱 → 각자 브라우저)
 *
 * - 명단은 공개 저장소·서버에 저장하지 않습니다. 웹 앱 주소(키 포함)와 마지막으로 불러온 명단은
 *   이 브라우저(localStorage)에만 남습니다.
 * - Apps Script가 이름·매체·부서·직함·NEW 담당만 내보내므로 전화번호·이메일·비고는 여기까지 오지 않습니다.
 */
import { useCallback, useEffect, useMemo } from "react";
import { useLocalStore } from "./useFashionArchive";

export type BeatEntry = {
  group: string; // 구분 (경제지·종합지·온라인…)
  press: string; // 매체명
  dept: string; // 부서명
  name: string; // 이름 (직함 제외)
  title: string; // 직함 (기자·부장…)
  beat: string; // NEW 담당 원문
};
export type BeatTags = { tags: string[]; focus: string[]; exclude: string[] };
export type BeatState = {
  url: string;
  updated: string;
  fetchedAt: string; // 명단을 마지막으로 반영한 시각
  rows: BeatEntry[];
  error?: string;
  source?: "excel" | "sheet";
  fileName?: string;
  lastDiff?: BeatDiff; // 직전 업로드 대비 변동
};
export type BeatDiff = { added: string[]; removed: string[]; beatChanged: string[] };

export const BEAT_KEY = "naver-ranking:beat-list";
const EMPTY: BeatState = { url: "", updated: "", fetchedAt: "", rows: [] };
/** 명단 최신화 권장 주기 (일) */
export const BEAT_STALE_DAYS = 30;
export const daysSince = (iso: string) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : Infinity);

/* ---------- NEW 담당 → 카테고리 태그 ---------- */
// 붙여 쓴 값('패션유통재단', '외식식품')도 나뉘도록 사전 단어로 찾음
const TERMS = ["전체", "패션", "뷰티", "유통", "채널", "플랫폼", "식음료", "식품", "외식", "호텔", "레저", "여행", "건설", "재단", "나눔", "문화", "미술", "연예", "반려동물"];
const TERM_RE = new RegExp(TERMS.join("|"), "g");

export function beatTags(beat: string): BeatTags {
  const out: BeatTags = { tags: [], focus: [], exclude: [] };
  const outside = beat.replace(/\(.*?\)/g, " ");
  for (const t of outside.match(TERM_RE) ?? []) if (!out.tags.includes(t)) out.tags.push(t);
  // 괄호 안: '호텔X' → 제외, '유통 심화' → 중점, 그 외 단어 → 중점
  for (const inner of beat.match(/\((.*?)\)/g) ?? []) {
    for (const part of inner.slice(1, -1).split(/[,/·]/)) {
      const terms = part.match(TERM_RE) ?? [];
      const excluded = /[xX×]\s*$/.test(part.trim()) || /제외/.test(part);
      for (const t of terms) {
        const list = excluded ? out.exclude : out.focus;
        if (!list.includes(t)) list.push(t);
      }
    }
  }
  return out;
}

/** 필터용 카테고리 묶음 */
export const BEAT_FILTERS: { id: string; label: string; test: (t: BeatTags) => boolean }[] = [
  { id: "fashion", label: "패션 담당", test: (t) => t.tags.includes("패션") || t.focus.includes("패션") },
  { id: "all", label: "전체 담당", test: (t) => t.tags.includes("전체") },
  { id: "retail", label: "유통·채널·플랫폼", test: (t) => ["유통", "채널", "플랫폼"].some((x) => t.tags.includes(x) || t.focus.includes(x)) },
  { id: "food", label: "식음료·외식·식품", test: (t) => ["식음료", "외식", "식품"].some((x) => t.tags.includes(x) || t.focus.includes(x)) },
  { id: "hotel", label: "호텔·레저·여행", test: (t) => ["호텔", "레저", "여행"].some((x) => t.tags.includes(x) || t.focus.includes(x)) },
  { id: "beauty", label: "뷰티", test: (t) => t.tags.includes("뷰티") },
  { id: "etc", label: "건설·재단·문화", test: (t) => ["건설", "재단", "나눔", "문화", "미술", "연예", "반려동물"].some((x) => t.tags.includes(x) || t.focus.includes(x)) },
];

/* ---------- 이름·매체 맞추기 ---------- */
const TITLE_RE = /(인턴\s*기자|선임기자|전문기자|기자|편집국장|부국장|국장|부장|차장|팀장|데스크|부사장|사장|PD|에디터|논설위원|위원|대표|실장|본부장)$/;
/** '홍길동 기자' → ['홍길동', '기자'] (Apps Script가 나눠 보내지만 원문이 섞여 와도 처리) */
export function splitName(raw: string): [string, string] | null {
  const s = raw.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
  const m = s.match(/^([가-힣]{2,4})\s+(.+)$/);
  if (m) return [m[1], m[2]];
  const y = s.replace(/\s/g, "");
  const t = y.match(TITLE_RE)?.[0] ?? "";
  const n = t ? y.slice(0, -t.length) : y;
  return /^[가-힣]{2,4}$/.test(n) ? [n, t] : null;
}

// 시트와 네이버의 매체 표기가 다른 경우
const PRESS_ALIAS: Record<string, string> = { 한경: "한국경제", 매경: "매일경제", 동아: "동아일보", cbs: "노컷뉴스", mbn뉴스: "mbn", 머니투데이방송: "mtn", zdnetkorea: "지디넷코리아" };
const normPress = (s: string) => {
  const x = s.toLowerCase().replace(/\s|\(주\)|㈜/g, "").replace(/(신문|닷컴)$/, "");
  return PRESS_ALIAS[x] ?? x;
};
/** '머니S\n동행미디어시대', '아주일보(아주경제/아주데일리)' 같은 칸을 여러 이름으로 */
const pressAliases = (p: string) => [...new Set(p.split(/[\n()/]+/).map((x) => x.trim()).filter(Boolean).map(normPress))];

// 같은 계열 매체 (계열사 간 이동·겸직이 흔해 '이동 가능성 높음'으로 봄)
const FAMILY = [
  ["한국경제", "한경"], ["매일경제", "매경"], ["중앙", "이코노미스트", "월간중앙", "코리아중앙데일리"], ["머니투데이", "머니s", "mtn"],
  ["조선", "tv조선", "디지틀조선"], ["동아", "채널a", "어린이동아"], ["연합"], ["이데일리"], ["서울경제"], ["헤럴드", "코리아헤럴드"],
  ["아시아경제"], ["파이낸셜"], ["경향", "레이디경향", "주간경향"], ["한국일보", "주간한국", "코리아타임스"], ["sbs"], ["mbc"], ["kbs"], ["mbn"], ["뉴스토마토", "ib토마토"],
];
export function pressFamily(p: string): number | null {
  const x = normPress(p);
  const i = FAMILY.findIndex((f) => f.some((k) => x.startsWith(k)));
  return i < 0 ? null : i;
}
export const sameFamily = (a: string, bPress: string) => {
  const f = pressFamily(a);
  return f != null && pressAliases(bPress).some((x) => pressFamily(x) === f);
};

/* ---------- 네이버 CP(콘텐츠 제휴) 여부 ---------- */
/** 네이버 언론사별 랭킹에 잡히는 언론사 = CP. { code: name } → 정규화 이름 → code */
export function buildCpIndex(presses: Record<string, string>) {
  const m = new Map<string, string>();
  for (const [code, name] of Object.entries(presses)) for (const a of pressAliases(name)) m.set(a, code);
  return m;
}
/** 공유판 매체명 칸('머니S\n동행미디어시대' 등) 중 하나라도 CP면 그 코드 */
export function cpCodeOf(cp: Map<string, string>, pressCell: string): string | null {
  for (const a of pressAliases(pressCell)) {
    const c = cp.get(a);
    if (c) return c;
  }
  return null;
}

export type BeatIndex = Map<string, { e: BeatEntry; presses: string[]; t: BeatTags }[]>;
export function indexBeat(rows: BeatEntry[]): BeatIndex {
  const m: BeatIndex = new Map();
  for (const e of rows) {
    if (!e.name) continue;
    const arr = m.get(e.name) ?? [];
    arr.push({ e, presses: pressAliases(e.press), t: beatTags(e.beat) });
    m.set(e.name, arr);
  }
  return m;
}
/** 이름과 매체가 모두 같아야 출입기자로 봄 (동명이인·다른 매체 오연결 방지 — 주간경향 ≠ 경향신문) */
export function matchBeat(idx: BeatIndex, name: string, pressName: string) {
  const p = normPress(pressName);
  return idx.get(name)?.find((x) => x.presses.includes(p));
}

/* ---------- 엑셀 업로드 ---------- */
const COLS: Record<keyof Omit<BeatEntry, "title">, RegExp> = {
  group: /^구분$/,
  press: /^매체명?$|언론사/,
  dept: /^부서명?$/,
  name: /^(이름|기자명|성명)$/,
  beat: /^NEW\s*담당$/i,
};
// 연락처·메모 열은 읽자마자 버림 (브라우저 저장소에도 남기지 않음)
const BLOCK = /(전화|휴대|연락처|핸드폰|HP|이메일|메일|e-?mail|메모|비고|주소)/i;

/** 공유판 엑셀(전체 탭 다운로드도 가능)에서 'NEW 담당' 머리글이 있는 탭을 찾아 명단으로 */
export async function parseBeatFile(file: File): Promise<BeatEntry[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  for (const sn of wb.SheetNames) {
    const v = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sn], { header: 1, defval: "", raw: false }) as unknown[][];
    const hr = v.slice(0, 30).findIndex((r) => r.some((c) => COLS.beat.test(String(c).trim())));
    if (hr < 0) continue;
    const head = v[hr].map((h) => String(h).trim());
    const idx: Partial<Record<keyof typeof COLS, number>> = {};
    head.forEach((h, i) => {
      if (!h || BLOCK.test(h)) return;
      for (const k of Object.keys(COLS) as (keyof typeof COLS)[]) if (idx[k] == null && COLS[k].test(h)) idx[k] = i;
    });
    if (idx.name == null) throw new Error(`'${sn}' 탭에서 '이름' 열을 찾을 수 없습니다.`);
    // 매체명·부서명·구분은 병합된 칸이라 위 칸 값을 아래로 채움
    let group = "", press = "", dept = "";
    const rows: BeatEntry[] = [];
    for (const r of v.slice(hr + 1)) {
      const get = (k: keyof typeof COLS) => (idx[k] == null ? "" : String(r[idx[k]!] ?? "").trim());
      if (get("group")) group = get("group");
      if (get("press")) {
        press = get("press");
        dept = "";
      }
      if (get("dept")) dept = get("dept");
      const sp = splitName(get("name"));
      if (!sp) continue;
      rows.push({ group, press, dept, name: sp[0], title: sp[1], beat: get("beat") });
    }
    if (rows.length) return rows;
  }
  throw new Error("'NEW 담당' 머리글이 있는 탭을 찾지 못했습니다. 출입기자 탭이 들어 있는 엑셀인지 확인해 주십시오.");
}

const keyOf = (e: BeatEntry) => `${e.name}|${pressAliases(e.press)[0] ?? ""}`;
const labelOf = (e: BeatEntry) => `${e.name}(${e.press.split("\n")[0]})`;
export function diffBeat(prev: BeatEntry[], next: BeatEntry[]): BeatDiff {
  const a = new Map(prev.map((e) => [keyOf(e), e]));
  const b = new Map(next.map((e) => [keyOf(e), e]));
  return {
    added: [...b].filter(([k]) => !a.has(k)).map(([, e]) => labelOf(e)),
    removed: [...a].filter(([k]) => !b.has(k)).map(([, e]) => labelOf(e)),
    beatChanged: [...b].filter(([k, e]) => a.has(k) && a.get(k)!.beat !== e.beat).map(([k, e]) => `${labelOf(e)} ${a.get(k)!.beat || "없음"} → ${e.beat || "없음"}`),
  };
}

/* ---------- 불러오기 (Apps Script 웹 앱) ---------- */
export async function fetchBeatList(url: string): Promise<{ updated: string; rows: BeatEntry[] }> {
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) throw new Error("Apps Script 웹 앱 주소(https://script.google.com/…/exec?key=…)를 붙여넣어 주십시오.");
  const res = await fetch(url, { redirect: "follow" });
  const text = await res.text();
  let data: { updated?: string; rows?: Partial<BeatEntry>[]; error?: string };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("명단 대신 다른 화면이 돌아왔습니다. 웹 앱 배포의 '액세스 권한'이 '모든 사용자'인지 확인해 주십시오.");
  }
  if (data.error) throw new Error(data.error);
  const rows = (data.rows ?? [])
    .map((r) => {
      let name = (r.name ?? "").trim();
      let title = (r.title ?? "").trim();
      if (!title || /\s/.test(name)) {
        const sp = splitName(name);
        if (sp) [name, title] = [sp[0], title || sp[1]];
      }
      return { group: r.group ?? "", press: r.press ?? "", dept: r.dept ?? "", name, title, beat: (r.beat ?? "").trim() };
    })
    .filter((r) => /^[가-힣]{2,4}$/.test(r.name));
  return { updated: data.updated ?? new Date().toISOString(), rows };
}

/** 화면을 열 때마다 시트에서 새로 불러오고, 불러오는 동안·실패 시에는 마지막 명단을 보여 줌 */
export function useBeatList() {
  const [state, setState] = useLocalStore<BeatState>(BEAT_KEY, EMPTY);
  const refresh = useCallback(
    async (url?: string) => {
      const u = (url ?? state.url).trim();
      if (!u) return;
      try {
        const { updated, rows } = await fetchBeatList(u);
        setState({ url: u, updated, fetchedAt: new Date().toISOString(), rows });
      } catch (e) {
        setState((cur) => ({ ...cur, url: u, error: e instanceof Error ? e.message : String(e) }));
      }
    },
    [state.url, setState]
  );
  // 처음 화면을 열 때 한 번 최신 명단으로 갱신
  useEffect(() => {
    if (state.url) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.url]);
  const index = useMemo(() => indexBeat(state.rows), [state.rows]);
  const disconnect = () => setState(EMPTY);
  const importFile = async (file: File) => {
    const rows = await parseBeatFile(file);
    setState((cur) => ({
      url: "",
      updated: new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      rows,
      source: "excel",
      fileName: file.name,
      lastDiff: cur.rows.length ? diffBeat(cur.rows, rows) : undefined,
    }));
    return rows.length;
  };
  return { ...state, index, refresh, disconnect, importFile };
}
