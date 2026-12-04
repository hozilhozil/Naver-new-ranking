// 랭킹 아카이브 수집 스크립트 (GitHub Actions에서 실행)
//
//   npx tsx scripts/collect.ts daily                  어제(한국시간) 랭킹 저장
//   npx tsx scripts/collect.ts backfill --max 20      2024-01-01 이후 비어 있는 날짜를 최근 것부터 최대 20일 채움
//   npx tsx scripts/collect.ts date 2025-03-01        특정 날짜 저장(덮어쓰기)
//   npx tsx scripts/collect.ts reindex                topics.ts 키워드가 바뀌었을 때 주제 파일 전체 재생성
//
// 결과는 data/ 폴더에 쓰고, 커밋·푸시는 워크플로가 합니다.

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { collect } from "../lib/naver";
import { TOPICS, matchTopic } from "../lib/topics";
import {
  dailyPath,
  toDaily,
  topicPath,
  type DailyFile,
  type IndexFile,
  type PressesFile,
  type TopicRow,
} from "../lib/archiveFormat";

const DATA = join(process.cwd(), "data");
const START = "2024-01-01";

/* ---------- 파일 유틸 ---------- */
async function readJson<T>(rel: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(join(DATA, rel), "utf8")) as T;
  } catch {
    return fallback;
  }
}
async function writeJson(rel: string, value: unknown) {
  const file = join(DATA, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value) + "\n");
}

/* ---------- 날짜 유틸 (한국시간 기준) ---------- */
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const yesterday = () => addDays(kstToday(), -1);

/* ---------- 주제 파일 갱신 ---------- */
async function updateTopicsForDay(day: DailyFile) {
  const month = day.date.slice(0, 7);
  for (const t of TOPICS) {
    const rel = topicPath(t.id, month);
    const rows = (await readJson<TopicRow[]>(rel, [])).filter((r) => r[0] !== day.date);
    for (const p of day.p) {
      for (const [rank, title, aid] of p.a) {
        if (matchTopic(title, t.id)) rows.push([day.date, p.c, rank, title, aid]);
      }
    }
    rows.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) || a[2] - b[2] : a[0] < b[0] ? 1 : -1));
    await writeJson(rel, rows);
  }
}

/* ---------- 하루치 수집·저장 ---------- */
async function saveDate(date: string) {
  const r = await collect(date.replaceAll("-", ""), { budgetMs: 4 * 60_000, concurrency: 4, delayMs: 150 });
  const day = toDaily(date, r);
  await writeJson(dailyPath(date), day);

  const presses = await readJson<PressesFile>("presses.json", {});
  for (const p of r.presses) presses[p.pressCode] = { n: p.pressName, logo: p.logo ?? presses[p.pressCode]?.logo ?? null };
  await writeJson("presses.json", presses);

  await updateTopicsForDay(day);

  const idx = await readJson<IndexFile>("index.json", { updatedAt: "", dates: [], skipped: [] });
  idx.dates = [...new Set([...idx.dates, date])].sort();
  idx.skipped = idx.skipped.filter((d) => d !== date);
  idx.updatedAt = new Date().toISOString();
  await writeJson("index.json", idx);

  const full = day.p.filter((p) => p.s === "p").length;
  console.log(`✓ ${date}  언론사 ${day.p.length}곳 (10위까지 ${full}곳)  오류 ${r.errors.length}건`);
}

async function markSkipped(date: string) {
  const idx = await readJson<IndexFile>("index.json", { updatedAt: "", dates: [], skipped: [] });
  idx.skipped = [...new Set([...idx.skipped, date])].sort();
  await writeJson("index.json", idx);
}

/* ---------- 명령 ---------- */
async function backfill(max: number) {
  const idx = await readJson<IndexFile>("index.json", { updatedAt: "", dates: [], skipped: [] });
  const have = new Set([...idx.dates, ...idx.skipped]);
  const todo: string[] = [];
  for (let d = yesterday(); d >= START && todo.length < max; d = addDays(d, -1)) {
    if (!have.has(d)) todo.push(d);
  }
  if (todo.length === 0) {
    console.log("채울 날짜가 없습니다. (2024-01-01 이후 전부 수집됨)");
    return;
  }
  let failStreak = 0;
  for (const d of todo) {
    try {
      await saveDate(d);
      failStreak = 0;
    } catch (err) {
      const msg = (err as Error).message;
      console.warn(`✗ ${d}  ${msg}`);
      // 네이버에 해당 날짜 데이터가 없으면 건너뛴 날짜로 기록
      if (/언론사를 찾지 못했습니다|HTTP 404/.test(msg)) await markSkipped(d);
      if (++failStreak >= 3) {
        console.error("연속 3일 실패 — 차단 가능성이 있어 이번 실행을 멈춥니다.");
        process.exitCode = 1;
        return;
      }
    }
  }
}

async function reindex() {
  const years = await readdir(join(DATA, "daily")).catch(() => [] as string[]);
  const byMonth = new Map<string, DailyFile[]>();
  for (const y of years.sort()) {
    for (const f of (await readdir(join(DATA, "daily", y))).sort()) {
      const day = await readJson<DailyFile | null>(`daily/${y}/${f}`, null);
      if (!day) continue;
      const m = day.date.slice(0, 7);
      byMonth.set(m, [...(byMonth.get(m) ?? []), day]);
    }
  }
  let total = 0;
  for (const t of TOPICS) {
    for (const [month, days] of byMonth) {
      const rows: TopicRow[] = [];
      for (const day of days)
        for (const p of day.p)
          for (const [rank, title, aid] of p.a) if (matchTopic(title, t.id)) rows.push([day.date, p.c, rank, title, aid]);
      rows.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) || a[2] - b[2] : a[0] < b[0] ? 1 : -1));
      await writeJson(topicPath(t.id, month), rows);
      total += rows.length;
    }
  }
  console.log(`✓ 주제 파일 재생성: ${byMonth.size}개월, ${total}건`);
}

async function main() {
  const [cmd = "daily", ...args] = process.argv.slice(2);
  const opt = (name: string) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };

  if (cmd === "daily") await saveDate(yesterday());
  else if (cmd === "date") await saveDate(args[0]);
  else if (cmd === "backfill") await backfill(Number(opt("max") ?? 20));
  else if (cmd === "reindex") await reindex();
  else throw new Error(`알 수 없는 명령: ${cmd}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
