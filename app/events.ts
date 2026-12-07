// 주차 비교용 시즌 이벤트 — 해마다 날짜가 바뀌는 날(설·추석·수능·블랙프라이데이)과 고정 기념일.
// 날짜 출처: 수능(교육부 발표), 설·추석(한국천문연구원 음력 기준). 필요한 행사는 여기에 추가하세요.

export type SeasonEvent = { date: string; name: string };

const MOVING: Record<number, SeasonEvent[]> = {
  2024: [
    { date: "2024-02-10", name: "설날" },
    { date: "2024-09-17", name: "추석" },
    { date: "2024-11-14", name: "수능" },
    { date: "2024-11-29", name: "블랙프라이데이" },
  ],
  2025: [
    { date: "2025-01-29", name: "설날" },
    { date: "2025-10-06", name: "추석" },
    { date: "2025-11-13", name: "수능" },
    { date: "2025-11-28", name: "블랙프라이데이" },
  ],
  2026: [
    { date: "2026-02-17", name: "설날" },
    { date: "2026-09-25", name: "추석" },
    { date: "2026-11-19", name: "수능" },
    { date: "2026-11-27", name: "블랙프라이데이" },
  ],
  2027: [
    { date: "2027-02-07", name: "설날" },
    { date: "2027-09-15", name: "추석" },
    { date: "2027-11-18", name: "수능" },
    { date: "2027-11-26", name: "블랙프라이데이" },
  ],
};

const FIXED: [string, string][] = [
  ["03-02", "개학"],
  ["05-05", "어린이날"],
  ["05-08", "어버이날"],
  ["11-11", "빼빼로데이"],
  ["12-25", "크리스마스"],
];

export function eventsOfYear(year: number): SeasonEvent[] {
  return [...(MOVING[year] ?? []), ...FIXED.map(([md, name]) => ({ date: `${year}-${md}`, name }))].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}
