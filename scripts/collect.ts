// 랭킹 아카이브 수집 스크립트 (GitHub Actions에서 실행)
//
//   npx tsx scripts/collect.ts daily                  어제(한국시간) 랭킹 저장
//   npx tsx scripts/collect.ts backfill --max 20      2024-01-01 이후 비어 있는 날짜를 최근 것부터 최대 20일 채움
//   npx tsx scripts/collect.ts date 2025-03-01        특정 날짜 저장(덮어쓰기)
//   npx tsx scripts/collect.ts reindex                topics.ts 키워드가 바뀌었을 때 주제 파일 전체 재생성
//   npx tsx scripts/collect.ts bylines --max 300      저장된 패션 기사 중 기자명이 없는 기사 최대 300건 수집
//   npx tsx scripts/collect.ts trends                 전체 분야 주차별 이슈 문구(data/trends/) 전체 재생성 — reindex 때도 함께 실행
//
// 결과는 data/ 폴더에 쓰고, 커밋·푸시는 워크플로가 합니다.

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { collect, fetchHtml } from "../lib/naver";
import { bylineDebug, journalistIds, originUrl, parseBylines, parseJournalistPage, parsePublisherPage } from "../lib/byline";

// 기자명 판별 방식 버전 — 판별 로직을 고치면 올려서, 예전에 못 찾은 기사를 다시 시도
const BYLINE_PARSER_VERSION = 6;
const BYLINE_TRIED = "debug/byline-tried.json";
const JOURNALISTS = "journalists.json";
import { TOPICS, matchTopic } from "../lib/topics";
import { isoWeek, weekMonday } from "../lib/insights";
import { setNounizer, summarizeWeek, trendPath, weekKey, type TrendSample } from "../lib/trendPhrases";
import { loadNounizer } from "./kiwiNouns";
import {
  bylinePath,
  type BylineFile,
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

/* ---------- 전체 분야 주차별 트렌드 ---------- */
// 한 주(월~일)의 모든 언론사 랭킹 기사를 모아 이슈 문구를 세어 data/trends/YYYY-Www.json에 저장
let nounsReady: Promise<void> | null = null;
/** 트렌드 문구를 명사로만 만들도록 형태소 분석기를 한 번 연결 (실패하면 예전 방식으로 계속) */
const ensureNouns = () =>
  (nounsReady ??= loadNounizer()
    .then((fn) => setNounizer(fn))
    .catch((e) => console.warn(`::warning::형태소 분석기를 못 불러와 예전 방식으로 트렌드를 만듭니다 — ${(e as Error).message}`)));

async function buildTrendWeek(year: number, week: number) {
  await ensureNouns();
  const from = weekMonday(year, week);
  const to = addDays(from, 6);
  const arts: TrendSample[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const day = await readJson<DailyFile | null>(dailyPath(d), null);
    if (!day) continue;
    for (const p of day.p) for (const [rank, title, aid] of p.a) arts.push([title, p.c, aid, rank]);
  }
  if (!arts.length) return 0;
  const key = weekKey(year, week);
  const summary = summarizeWeek(key, from, to, arts);
  await writeJson(trendPath(key), summary);
  return summary.phrases.length;
}

async function buildAllTrends() {
  const idx = await readJson<IndexFile>("index.json", { updatedAt: "", dates: [], skipped: [] });
  const weeks = new Map<string, { year: number; week: number }>();
  for (const d of idx.dates) {
    const w = isoWeek(d);
    weeks.set(weekKey(w.year, w.week), w);
  }
  let n = 0;
  for (const w of weeks.values()) {
    await buildTrendWeek(w.year, w.week);
    n++;
  }
  await writeJson("trends/index.json", { updatedAt: new Date().toISOString(), weeks: [...weeks.keys()].sort() });
  console.log(`✓ 전체 분야 트렌드: ${n}주 재생성`);
}

async function updateTrendIndex(key: string) {
  const ti = await readJson<{ updatedAt: string; weeks: string[] }>("trends/index.json", { updatedAt: "", weeks: [] });
  ti.weeks = [...new Set([...ti.weeks, key])].sort();
  ti.updatedAt = new Date().toISOString();
  await writeJson("trends/index.json", ti);
}

/* ---------- 기자명 수집 (패션 주제 기사만) ---------- */
// 이미 수집한 기사는 건너뜀. 기자명을 못 찾은 기사도 빈 배열로 기록해 다시 요청하지 않음.
async function collectBylines(rows: TopicRow[], max = Infinity): Promise<number> {
  const byMonth = new Map<string, TopicRow[]>();
  for (const r of rows) byMonth.set(r[0].slice(0, 7), [...(byMonth.get(r[0].slice(0, 7)) ?? []), r]);
  let done = 0;
  let failStreak = 0;
  let found = 0;
  let byId = 0;
  let byOrigin = 0;
  // 이름을 못 찾은 기사는 판별 방식 버전과 함께 기록 → 판별 방식이 바뀌면 다시 시도
  const tried = await readJson<Record<string, number>>(BYLINE_TRIED, {});
  const people = await readJson<Record<string, string>>(JOURNALISTS, {}); // '언론사/기자ID' → 이름 (공개 기자 페이지 기준)
  const misses: unknown[] = []; // 기자명을 못 찾은 기사의 페이지 구조 (원인 파악용, 최대 8건)
  const samples: unknown[] = []; // 판별 결과와 상관없이 앞의 몇 건은 구조를 남김 (검증용)
  const saveMeta = async () => {
    await writeJson(BYLINE_TRIED, tried);
    await writeJson(JOURNALISTS, people);
  };
  for (const [month, list] of byMonth) {
    const file = await readJson<BylineFile>(bylinePath(month), {});
    let changed = false;
    for (const [, code, , , aid] of list) {
      const key = `${code}/${aid}`;
      if (file[key]?.length || (tried[key] ?? 0) >= BYLINE_PARSER_VERSION) continue;
      if (done >= max) break;
      try {
        const html = await fetchHtml(`https://n.news.naver.com/article/${code}/${aid}`, { timeoutMs: 8000, retries: 1 });
        let names = parseBylines(html);
        // 못 찾으면 페이지에 있는 기자 ID로 네이버 기자 페이지에서 이름 확인
        if (!names.length) {
          for (const id of journalistIds(html, code)) {
            if (!(id in people)) {
              try {
                const [o, j] = id.split("/");
                people[id] = parseJournalistPage(await fetchHtml(`https://media.naver.com/journalist/${o}/${j}`, { timeoutMs: 8000, retries: 0 })) ?? "";
                await pause(300);
              } catch {
                people[id] = "";
              }
            }
            if (people[id]) names.push(people[id]);
          }
          names = [...new Set(names)];
          if (names.length) byId++;
        }
        // 그래도 못 찾으면 '기사원문'(언론사 페이지)에서 확인
        let originNote = "";
        if (!names.length) {
          const url = originUrl(html);
          if (url) {
            try {
              names = parsePublisherPage(await fetchHtml(url, { timeoutMs: 8000, retries: 0 }));
              if (names.length) byOrigin++;
              originNote = names.length ? "found" : "none";
            } catch (e) {
              originNote = `error: ${(e as Error).message.slice(0, 60)}`;
            }
          } else originNote = "no-link";
        }
        file[key] = names;
        if (names.length) delete tried[key];
        else tried[key] = BYLINE_PARSER_VERSION;
        if (samples.length < 4) samples.push({ key, names, ...bylineDebug(html) });
        if (names.length) found++;
        else if (misses.length < 8) misses.push({ key, originNote, ...bylineDebug(html) });
        changed = true;
        done++;
        failStreak = 0;
      } catch (err) {
        console.warn(`  ✗ 기자명 ${key}  ${(err as Error).message}`);
        if (++failStreak >= 5) {
          console.error("기자명 수집 연속 실패 — 이번 실행은 여기서 멈춥니다.");
          if (changed) await writeJson(bylinePath(month), file);
          await saveMeta();
          return done;
        }
      }
      await pause(400 + Math.random() * 400);
    }
    if (changed) await writeJson(bylinePath(month), file);
    if (done >= max) break;
  }
  if (done) {
    await saveMeta();
    console.log(`  기자명 확인 ${found}/${done}건 (${Math.round((found / done) * 100)}%) · 기자 ID로 찾은 ${byId}건 · 언론사 원문에서 찾은 ${byOrigin}건`);
    await writeJson("debug/byline-misses.json", { at: new Date().toISOString(), found, done, byId, byOrigin, misses, samples });
  }
  return done;
}

async function bylinesBackfill(max: number) {
  const dir = join(DATA, "topics", "fashion");
  const files = (await readdir(dir).catch(() => [] as string[])).sort().reverse(); // 최근 달부터
  const rows: TopicRow[] = [];
  for (const f of files) rows.push(...(await readJson<TopicRow[]>(`topics/fashion/${f}`, [])));
  const n = await collectBylines(rows, max);
  console.log(`✓ 기자명 ${n}건 수집`);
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

  // 그 날짜가 속한 주의 전체 분야 트렌드 갱신
  const wk = isoWeek(date);
  await buildTrendWeek(wk.year, wk.week);
  await updateTrendIndex(weekKey(wk.year, wk.week));

  // 그날 패션 기사의 기자명 수집
  const fashionRows = (await readJson<TopicRow[]>(topicPath("fashion", date.slice(0, 7)), [])).filter((r) => r[0] === date);
  const nBy = await collectBylines(fashionRows);

  const idx = await readJson<IndexFile>("index.json", { updatedAt: "", dates: [], skipped: [] });
  idx.dates = [...new Set([...idx.dates, date])].sort();
  idx.skipped = idx.skipped.filter((d) => d !== date);
  idx.updatedAt = new Date().toISOString();
  await writeJson("index.json", idx);

  const full = day.p.filter((p) => p.s === "p").length;
  console.log(`✓ ${date}  언론사 ${day.p.length}곳 (10위까지 ${full}곳)  오류 ${r.errors.length}건  기자명 ${nBy}건`);
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 네이버에 그 날짜 페이지 자체가 없는 경우(HTTP 404)만 기록해 다시 시도하지 않음
async function markNotFound(date: string) {
  const idx = await readJson<IndexFile>("index.json", { updatedAt: "", dates: [], skipped: [] });
  idx.notFound = [...new Set([...(idx.notFound ?? []), date])].sort();
  await writeJson("index.json", idx);
}

/* ---------- 명령 ---------- */
async function backfill(max: number) {
  const idx = await readJson<IndexFile>("index.json", { updatedAt: "", dates: [], skipped: [] });
  // 예전 버전이 'skipped'로 기록한 날짜는 일시 차단이었을 수 있으므로 다시 시도
  const have = new Set([...idx.dates, ...(idx.notFound ?? [])]);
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
    let ok = false;
    // 실패하면 30초·90초 쉬었다가 같은 날짜를 다시 시도 (일시적 차단 대비)
    for (const wait of [0, 30_000, 90_000]) {
      if (wait) {
        console.warn(`  … ${wait / 1000}초 쉬고 ${d} 다시 시도`);
        await pause(wait);
      }
      try {
        await saveDate(d);
        ok = true;
        break;
      } catch (err) {
        const msg = (err as Error).message;
        console.warn(`✗ ${d}  ${msg}`);
        if (/HTTP 404/.test(msg)) {
          await markNotFound(d);
          ok = true; // 없는 날짜는 실패로 치지 않음
          break;
        }
      }
    }
    if (ok) {
      failStreak = 0;
    } else if (++failStreak >= 3) {
      console.error("연속 3일 실패 — 차단 가능성이 있어 이번 실행을 멈춥니다. 다음 실행 때 이어서 채웁니다.");
      process.exitCode = 1;
      return;
    }
    await pause(1500); // 날짜 사이 간격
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
  await buildAllTrends();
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
  else if (cmd === "bylines") await bylinesBackfill(Number(opt("max") ?? 300));
  else if (cmd === "trends") await buildAllTrends();
  else throw new Error(`알 수 없는 명령: ${cmd}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
