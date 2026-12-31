// 글로벌 패션 이슈 갭 수집 (GitHub Actions에서 실행)
//
//   npx tsx scripts/global.ts daily              어제(한국시간) 해외 이슈 수집 + 최근 5일 국내 보도량 다시 확인
//   npx tsx scripts/global.ts backfill --max 30  2025-01-01 이후 비어 있는 날짜를 최근 것부터 최대 30일
//   npx tsx scripts/global.ts date 2025-03-01    특정 날짜 다시 수집
//
// 방식: Google News 영어판에서 그날 패션 기사를 모아 사전(lib/globalEntities.ts)의 브랜드·인물·행사·이슈별로 묶고,
//       해외 매체 2곳 이상이 다룬 이슈만 골라 한국판에서 같은 시기(-1일~+3일) 국내 기사 수를 셉니다.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { addDays, dayQuery, rangeQuery, searchNews, type NewsItem } from "../lib/googleNews";
import { entitiesIn, ENTITY_BY_ID, GLOBAL_ENTITIES, TREND_CAT, type GlobalEntity } from "../lib/globalEntities";
import {
  GLOBAL_START,
  globalMonthPath,
  type GlobalDay,
  type GlobalIndex,
  type GlobalIssue,
  type GlobalMonth,
  type Headline,
} from "../lib/globalFormat";
import { dailyPath, type DailyFile } from "../lib/archiveFormat";

const DATA = join(process.cwd(), "data");
const pause = (ms: number) => new Promise((r) => setTimeout(r, process.env.FAST ? 0 : ms + Math.random() * 1000));

// 해외 패션 기사를 넓게 모으는 검색어 (하루 3번 조회)
const GLOBAL_QUERIES = [
  "fashion OR apparel OR clothing brand",
  "luxury fashion OR LVMH OR Kering OR Hermès OR Chanel",
  'sneakers OR streetwear OR sportswear OR "fashion week"',
];
// 트렌드·셀럽 기사를 모으는 검색어 — 트렌드 매체 + 사전의 트렌드 표현을 묶어서 조회
const TREND_MEDIA_QUERIES = [
  "site:vogue.com OR site:whowhatwear.com OR site:harpersbazaar.com OR site:refinery29.com",
  "site:businessoffashion.com OR site:wwd.com OR site:elle.com OR site:glamour.com OR site:instyle.com",
  '"fashion trend" OR "trend alert" OR "TikTok trend" OR "viral" outfit',
];
function trendPhraseQueries(): string[] {
  const phrases = [...new Set(GLOBAL_ENTITIES.filter((e) => e.cat === TREND_CAT).flatMap((e) => e.en))];
  const out: string[] = [];
  for (let i = 0; i < phrases.length; i += 14) out.push(phrases.slice(i, i + 14).map((p) => `"${p}"`).join(" OR "));
  return out;
}
const TREND_QUERIES = () => [...TREND_MEDIA_QUERIES, ...trendPhraseQueries()];

/** 트렌드 수집 방식이 바뀌면 숫자를 올립니다 → 과거 날짜도 backfill 때 트렌드만 다시 채움 */
const TREND_VERSION = 1;

const MIN_SOURCES = 2; // 해외 매체 2곳 이상 다룬 것만 이슈로
const MIN_TREND_SOURCES = 1; // 트렌드 표현은 구체적이라 1곳이어도 표시 (매체 수로 순서)
const MAX_ISSUES = 15; // 하루 최대 브랜드·산업 이슈 수 (국내 확인 요청 수 제한)
const MAX_TRENDS = 10; // 하루 최대 트렌드 이슈 수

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
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const yesterday = () => addDays(kstToday(), -1);
const head = (i: NewsItem): Headline => [i.title, i.source, i.link];

/* ---------- 국내 보도량 ---------- */
function krQuery(e: GlobalEntity) {
  if (e.cat === "정책·이슈") return e.ko[0]; // 일반 주제는 따옴표 없이
  if (e.cat === TREND_CAT) return e.ko.map((k) => `"${k}"`).join(" OR "); // 트렌드는 국내에서 부르는 말로만
  const terms = [...e.ko.map((k) => `"${k}"`), ...(e.en[0].length >= 4 ? [`"${e.en[0]}"`] : [])];
  return terms.join(" OR ");
}

async function rankingTitles(date: string): Promise<string[]> {
  const out: string[] = [];
  for (let d = addDays(date, -1); d <= addDays(date, 3); d = addDays(d, 1)) {
    const day = await readJson<DailyFile | null>(dailyPath(d), null);
    if (day) for (const p of day.p) for (const a of p.a) out.push(a[1]);
  }
  return out;
}

async function checkKorea(issue: GlobalIssue, date: string, ranked: string[]) {
  const e = ENTITY_BY_ID.get(issue.id);
  if (!e) return;
  let items = await searchNews(rangeQuery(krQuery(e), addDays(date, -1), addDays(date, 3)), "korea");
  // 트렌드 키워드는 검색 결과가 넓게 섞이므로, 제목에 국내 표현이 실제로 들어간 기사만 셈 (띄어쓰기 무시)
  if (e.cat === TREND_CAT) {
    const terms = e.ko.map((k) => k.replace(/\s+/g, "").toLowerCase());
    items = items.filter((it) => terms.some((t) => it.title.replace(/\s+/g, "").toLowerCase().includes(t)));
  }
  issue.kr = items.length;
  issue.krHeads = items.slice(0, 3).map(head);
  const names = [...e.ko, ...e.en.filter((x) => x.length >= 4)].map((x) => x.toLowerCase());
  issue.rank = e.cat !== "정책·이슈" && ranked.some((t) => names.some((n) => t.toLowerCase().includes(n)));
}

/* ---------- 하루 수집 ---------- */
async function fetchAll(queries: string[], date: string): Promise<Map<string, NewsItem>> {
  const all = new Map<string, NewsItem>();
  let ok = 0;
  for (const q of queries) {
    try {
      for (const it of await searchNews(dayQuery(q, date), "global")) {
        // 주가 시세·종목 페이지는 기사가 아니므로 제외 (예: "LVMH ... (LVMUY) Stock Price")
        if (/stock price|stock quote|share price|\([A-Z]{3,6}\)\s*stock/i.test(it.title)) continue;
        all.set(it.title.toLowerCase(), it);
      }
      ok++;
    } catch (err) {
      console.warn(`  ✗ 해외 검색 실패 (${q.slice(0, 60)}): ${(err as Error).message}`);
    }
    await pause(2500);
  }
  if (!ok) throw new Error("해외 기사 검색이 모두 실패했습니다.");
  return all;
}

function groupIssues(items: Iterable<NewsItem>, onlyTrend: boolean): GlobalIssue[] {
  const groups = new Map<string, { e: GlobalEntity; items: NewsItem[] }>();
  for (const it of items) {
    for (const e of entitiesIn(it.title)) {
      if (onlyTrend && e.cat !== TREND_CAT) continue;
      const g = groups.get(e.id) ?? { e, items: [] };
      g.items.push(it);
      groups.set(e.id, g);
    }
  }
  const all = [...groups.values()].map(({ e, items }) => ({
    id: e.id,
    name: e.ko[0],
    en: e.en[0],
    cat: e.cat,
    n: items.length,
    sources: [...new Set(items.map((i) => i.source).filter(Boolean))],
    heads: items.slice(0, 6).map(head),
    kr: 0,
    krHeads: [],
    rank: false,
  }));
  const top = (list: GlobalIssue[], min: number, max: number) =>
    list.filter((i) => i.sources.length >= min).sort((a, b) => b.sources.length - a.sources.length || b.n - a.n).slice(0, max);
  const trends = top(all.filter((i) => i.cat === TREND_CAT), MIN_TREND_SOURCES, MAX_TRENDS);
  return onlyTrend ? trends : [...trends, ...top(all.filter((i) => i.cat !== TREND_CAT), MIN_SOURCES, MAX_ISSUES)];
}

async function checkAll(issues: GlobalIssue[], date: string) {
  const ranked = await rankingTitles(date);
  for (const issue of issues) {
    try {
      await checkKorea(issue, date, ranked);
    } catch (err) {
      issue.kr = -1; // 확인 실패 (다음 실행 때 다시 확인)
      console.warn(`  ✗ 국내 확인 실패 ${issue.name}: ${(err as Error).message}`);
    }
    await pause(2500);
  }
}

async function collectDay(date: string): Promise<GlobalDay> {
  const all = await fetchAll([...GLOBAL_QUERIES, ...TREND_QUERIES()], date);
  const issues = groupIssues(all.values(), false);
  await checkAll(issues, date);
  const now = new Date().toISOString();
  return { date, fetchedAt: now, krCheckedAt: now, total: all.size, issues, tv: TREND_VERSION };
}

/** 이미 수집된 날짜에 트렌드·소비 이슈만 새로 채움 (기존 브랜드 이슈는 그대로) */
async function addTrends(day: GlobalDay): Promise<GlobalDay> {
  const all = await fetchAll(TREND_QUERIES(), day.date);
  const trends = groupIssues(all.values(), true);
  await checkAll(trends, day.date);
  return { ...day, issues: [...trends, ...day.issues.filter((i) => i.cat !== TREND_CAT)], tv: TREND_VERSION };
}

async function saveDay(day: GlobalDay) {
  const rel = globalMonthPath(day.date.slice(0, 7));
  const month = await readJson<GlobalMonth>(rel, {});
  month[day.date] = day;
  await writeJson(rel, month);
  const idx = await readJson<GlobalIndex>("global/index.json", { updatedAt: "", dates: [], failed: [] });
  idx.dates = [...new Set([...idx.dates, day.date])].sort();
  idx.failed = idx.failed.filter((d) => d !== day.date);
  idx.updatedAt = new Date().toISOString();
  await writeJson("global/index.json", idx);
  const gaps = day.issues.filter((i) => i.kr === 0).length;
  const tr = day.issues.filter((i) => i.cat === TREND_CAT).map((i) => i.name);
  console.log(`✓ ${day.date}  해외 기사 ${day.total}건 · 이슈 ${day.issues.length}개 · 국내 미보도 ${gaps}개 · 트렌드 ${tr.length}개${tr.length ? ` (${tr.join(", ")})` : ""}`);
}

/** 국내 보도량만 다시 확인 (최근 날짜는 국내 기사가 뒤늦게 나올 수 있어서) */
async function recheck(date: string) {
  const rel = globalMonthPath(date.slice(0, 7));
  const month = await readJson<GlobalMonth>(rel, {});
  const day = month[date];
  if (!day) return;
  const ranked = await rankingTitles(date);
  for (const issue of day.issues) {
    try {
      await checkKorea(issue, date, ranked);
    } catch {
      /* 다음에 다시 */
    }
    await pause(2500);
  }
  day.krCheckedAt = new Date().toISOString();
  await writeJson(rel, month);
  console.log(`↻ ${date}  국내 보도량 재확인`);
}

async function backfill(max: number) {
  const idx = await readJson<GlobalIndex>("global/index.json", { updatedAt: "", dates: [], failed: [] });
  const have = new Set(idx.dates);
  const todo: string[] = [];
  for (let d = yesterday(); d >= GLOBAL_START && todo.length < max; d = addDays(d, -1)) if (!have.has(d)) todo.push(d);
  if (!todo.length) return trendBackfill(idx.dates, max);

  let streak = 0;
  for (const d of todo) {
    try {
      await saveDay(await collectDay(d));
      streak = 0;
    } catch (err) {
      console.warn(`✗ ${d}  ${(err as Error).message}`);
      const i = await readJson<GlobalIndex>("global/index.json", { updatedAt: "", dates: [], failed: [] });
      i.failed = [...new Set([...i.failed, d])];
      await writeJson("global/index.json", i);
      if (++streak >= 3) {
        console.error("연속 3일 실패 — 접속 제한 가능성이 있어 멈춥니다. 다음 실행 때 이어서 채웁니다.");
        process.exitCode = 1;
        return;
      }
      await pause(60_000);
    }
  }
}

/** 빈 날짜가 없으면: 트렌드 사전이 들어가기 전 날짜에 트렌드·소비 이슈를 최근 날짜부터 채움 */
async function trendBackfill(dates: string[], max: number) {
  const todo: string[] = [];
  const months = new Map<string, GlobalMonth>();
  for (const d of [...dates].sort().reverse()) {
    if (todo.length >= max) break;
    const m = d.slice(0, 7);
    if (!months.has(m)) months.set(m, await readJson<GlobalMonth>(globalMonthPath(m), {}));
    const day = months.get(m)![d];
    if (day && (day.tv ?? 0) < TREND_VERSION) todo.push(d);
  }
  if (!todo.length) return console.log("채울 날짜가 없습니다. (모든 날짜 수집·트렌드 반영 완료)");
  console.log(`트렌드·소비 이슈 채우기: ${todo[0]} → ${todo[todo.length - 1]} (${todo.length}일)`);
  let streak = 0;
  for (const d of todo) {
    try {
      await saveDay(await addTrends(months.get(d.slice(0, 7))![d]));
      streak = 0;
    } catch (err) {
      console.warn(`✗ ${d}  ${(err as Error).message}`);
      if (++streak >= 3) {
        console.error("연속 3일 실패 — 접속 제한 가능성이 있어 멈춥니다. 다음 실행 때 이어서 채웁니다.");
        process.exitCode = 1;
        return;
      }
      await pause(60_000);
    }
  }
}

async function main() {
  const [cmd = "daily", ...args] = process.argv.slice(2);
  const opt = (n: string) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (cmd === "daily") {
    await saveDay(await collectDay(yesterday()));
    for (let k = 2; k <= 5; k++) await recheck(addDays(kstToday(), -k));
  } else if (cmd === "backfill") await backfill(Number(opt("max") ?? 30));
  else if (cmd === "date") await saveDay(await collectDay(args[0]));
  else throw new Error(`알 수 없는 명령: ${cmd}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
