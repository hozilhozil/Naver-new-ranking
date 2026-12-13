// 저장소 data/ 폴더(아카이브)를 읽는 서버 전용 모듈.
// GitHub Actions가 매일 data/에 커밋하므로, 사이트를 다시 배포하지 않아도 최신 데이터가 보이도록
// 배포 파일이 아니라 GitHub 저장소 원본(raw)에서 직접 읽습니다.
//
// 저장소 위치: 환경변수 DATA_REPO("소유자/저장소") → 없으면 Vercel이 자동으로 넣어 주는 Git 정보 사용.
// 비공개 저장소라면 Vercel 환경변수에 GITHUB_TOKEN(읽기 권한)을 넣으면 됩니다.

import type { BylineFile, DailyFile, IndexFile, PressesFile, TopicRow } from "./archiveFormat";
import { bylinePath, dailyPath, topicPath } from "./archiveFormat";

function repo() {
  const fromEnv = process.env.DATA_REPO;
  if (fromEnv) return fromEnv;
  const owner = process.env.VERCEL_GIT_REPO_OWNER;
  const slug = process.env.VERCEL_GIT_REPO_SLUG;
  if (owner && slug) return `${owner}/${slug}`;
  throw new Error("데이터 저장소를 알 수 없습니다. Vercel 환경변수 DATA_REPO에 '소유자/저장소'를 넣어 주세요.");
}
const branch = () => process.env.DATA_BRANCH ?? "main";

/**
 * v: 캐시 버전. 같은 파일이라도 v가 바뀌면 새로 읽습니다.
 * 월별 파일(주제 기사·기자명)은 매일 덧붙여지는데, 서버 캐시가 오래된 파일을 계속 내주는 일이 있어
 * '저장된 마지막 날짜'를 버전으로 넘겨 새 날짜가 쌓이면 바로 새 파일을 읽게 합니다.
 */
async function readData<T>(path: string, revalidate = 600, v?: string): Promise<T | null> {
  const token = process.env.GITHUB_TOKEN;
  const base = process.env.DATA_BASE_URL; // 테스트·다른 저장소용 (예: http://localhost:4000)
  const url = base
    ? `${base}/${path}`
    : token
    ? `https://api.github.com/repos/${repo()}/contents/data/${path}?ref=${branch()}`
    : `https://raw.githubusercontent.com/${repo()}/${branch()}/data/${path}`;
  const res = await fetch(v ? `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(v)}` : url, {
    headers: token ? { Authorization: `Bearer ${token}`, Accept: "application/vnd.github.raw+json" } : {},
    next: { revalidate },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`아카이브 읽기 실패 (HTTP ${res.status}) — ${path}`);
  return (await res.json()) as T;
}

export const readIndex = () => readData<IndexFile>("index.json", 300);
export const readPresses = async () => (await readData<PressesFile>("presses.json", 3600)) ?? {};
// 지난 날짜 파일은 바뀌지 않으므로 길게 캐시
export const readDay = (date: string) => readData<DailyFile>(dailyPath(date), 86400);
export const readTopicMonth = async (topic: string, month: string, v?: string) =>
  (await readData<TopicRow[]>(topicPath(topic, month), 3600, v)) ?? [];

export const readGlobalIndex = () => readData<import("./globalFormat").GlobalIndex>("global/index.json", 300);
export const readGlobalMonth = async (month: string) =>
  (await readData<import("./globalFormat").GlobalMonth>(`global/${month}.json`, 1800)) ?? {};

export const readBylineMonth = async (month: string, v?: string) => (await readData<BylineFile>(bylinePath(month), 3600, v)) ?? {};

/** 아카이브 갱신 시각 + 시(時) — 월별 파일 캐시 버전으로 씀 (기자명 수집처럼 날짜가 안 바뀌는 갱신도 1시간 안에 반영) */
export async function dataVersion() {
  const idx = await readIndex().catch(() => null);
  return `${idx?.updatedAt ?? idx?.dates.slice(-1)[0] ?? ""}-${new Date().toISOString().slice(0, 13)}`;
}

/** from~to(YYYY-MM-DD) 사이의 월 목록 */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = +from.slice(0, 4);
  let m = +from.slice(5, 7);
  const endY = +to.slice(0, 4);
  const endM = +to.slice(5, 7);
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/* ---------- 전체 분야 주차별 트렌드 ---------- */
export const readTrendIndex = () => readData<{ updatedAt: string; weeks: string[] }>("trends/index.json", 600);
export const readTrendWeek = (week: string) => readData<import("./trendPhrases").TrendWeek>(`trends/${week}.json`, 3600);
