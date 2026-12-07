// 코너기사 판별 — 제목의 [ ] 안에 들어간 말은 모두 코너명으로 봅니다.
// 예: [MZ템 연구소], [누구템], [단독], [속보], [포토] 모두 포함

/** 제목에 들어간 [ ] 안의 말 전부 (등장 순서대로, 중복 제외) */
export function extractCorners(title: string): string[] {
  const out: string[] = [];
  const re = /\[([^\[\]]{1,40})\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(title))) {
    const tag = m[1].replace(/\s+/g, " ").trim();
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out;
}

/** 첫 번째 [ ] 안의 말 (없으면 null) — 코너별 묶기에 사용 */
export const extractCorner = (title: string): string | null => extractCorners(title)[0] ?? null;

export const isCornerArticle = (title: string) => extractCorners(title).length > 0;

/** 코너명별 기사 수 [코너명, 건수] — 한 제목에 [ ]가 여러 개면 각각 1건씩 셈 */
export function topCorners(titles: string[], limit = 30): [string, number][] {
  const count = new Map<string, number>();
  for (const t of titles) for (const c of extractCorners(t)) count.set(c, (count.get(c) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko")).slice(0, limit);
}
