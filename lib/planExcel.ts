"use client";

// 마스터플랜 엑셀(.xlsx) 내보내기·불러오기 — 시트: 월별 계획 / 월별 요약 / 기자별 피칭 / 기획안 양식
import type { AddressEntry, PlanRow } from "./masterPlan";
import { bookingDate, findAddress, PLAN_BRANDS, PLAN_YEAR, STATUSES } from "./masterPlan";
import { weekRangeLabel, type Reporter } from "./insights";

const PLAN_HEAD = [
  "월", "주차", "기간", "브랜드", "기사 구분", "유형", "진행 상태", "키워드·이슈", "출처", "근거", "기획 문장", "가제", "부제",
  "기자", "매체", "랭킹 등급", "내부 중요도", "부킹일(D-7)", "메모",
];

export async function exportPlanXlsx(rows: PlanRow[], reporters: Reporter[], book: AddressEntry[]) {
  const XLSX = await import("xlsx");
  const sorted = [...rows].sort((a, b) => a.month - b.month || a.week - b.week || a.brand.localeCompare(b.brand, "ko"));
  const gradeOf = (r: PlanRow) => reporters.find((x) => x.id === r.reporter)?.grade ?? "";
  const internalOf = (r: PlanRow) => (r.reporterName ? findAddress(book, r.reporterName, r.press)?.grade ?? "" : "");

  // 1. 월별 계획
  const plan = [
    PLAN_HEAD,
    ...sorted.map((r) => [
      `${r.month}월`, `${r.week}주차`, weekRangeLabel(PLAN_YEAR, r.week), r.brand, r.kind, r.type, r.status, r.keyword, r.source, r.evidence,
      r.topic, r.title, r.subtitle, r.reporterName, r.press, gradeOf(r), internalOf(r), bookingDate(r), r.memo,
    ]),
  ];

  // 2. 월별 요약 (월 × 브랜드)
  const brands = PLAN_BRANDS.filter((b) => rows.some((r) => r.brand === b));
  const summary = [
    ["월", ...brands, "기획기사", "보도자료", "합계"],
    ...Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
      const mr = rows.filter((r) => r.month === m);
      return [
        `${m}월`,
        ...brands.map((b) => mr.filter((r) => r.brand === b).length || ""),
        mr.filter((r) => r.kind === "기획기사").length,
        mr.filter((r) => r.kind === "보도자료").length,
        mr.length,
      ];
    }),
  ];

  // 3. 기자별 피칭 목록
  const byRep = new Map<string, PlanRow[]>();
  for (const r of sorted) if (r.reporterName) byRep.set(`${r.reporterName}|${r.press}`, [...(byRep.get(`${r.reporterName}|${r.press}`) ?? []), r]);
  const pitch = [
    ["기자", "매체", "랭킹 등급", "내부 중요도", "건수", "피칭 계획 (월·브랜드·가제)"],
    ...[...byRep.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([, list]) => [
        list[0].reporterName, list[0].press, gradeOf(list[0]), internalOf(list[0]), list.length,
        list.map((r) => `${r.month}월 ${r.week}주 ${r.brand}: ${r.title}`).join("\n"),
      ]),
  ];

  // 4. 기획안 양식 (노션 '바로 복제해 쓰는 기획안' 항목)
  const form = [
    ["월·주차", "브랜드", "기획 주제", "독자가 지금 관심을 가질 이유", "회사 핵심 메시지", "대표 EBG 스토리 / 업무 변화", "공개 가능한 근거 (수치 2~3개)", "가제 / 부제", "본문 구성", "기자에게 확인할 것", "내부 보완 과제", "준비할 사진", "공개 범위·품의"],
    ...sorted
      .filter((r) => r.kind === "기획기사")
      .map((r) => [
        `${r.month}월 ${r.week}주차`, r.brand, r.topic, r.evidence, "[이랜드월드·브랜드의 어떤 경쟁력을 보여줄 것인가]", "[발견 → 실행 → 결과]",
        "[수치 · 기간 · 범위 · 출처]", `${r.title} / ${r.subtitle}`, "변화 / 발견 / 실행 / 성과 / 확장",
        `관심 지점·추가 취재·사진·일정${r.reporterName ? ` (${r.reporterName} ${r.press})` : ""}`, "[항목 / 담당자 / 확인 기한]", "[주장과 연결되는 사진·화면·캡션]", "[확인 상태와 최종 승인본]",
      ]),
  ];

  const wb = XLSX.utils.book_new();
  const add = (name: string, data: (string | number)[][], widths: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(data);
    ws["!cols"] = widths.map((w) => ({ wch: w }));
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, data.length - 1), c: data[0].length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add("월별 계획", plan, [5, 7, 12, 10, 9, 14, 10, 16, 10, 40, 60, 40, 45, 9, 12, 8, 9, 12, 30]);
  add("월별 요약", summary, [6, ...brands.map(() => 9), 9, 9, 7]);
  add("기자별 피칭", pitch, [9, 14, 9, 10, 6, 90]);
  add("기획안 양식", form, [12, 10, 60, 40, 30, 30, 30, 50, 28, 35, 25, 25, 20]);
  XLSX.writeFile(wb, `2027_월별_알리기_마스터플랜.xlsx`);
}

/** 내보낸 엑셀(월별 계획 시트)을 다시 불러오기 */
export async function importPlanXlsx(file: File, reporters: Reporter[]): Promise<PlanRow[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer());
  const ws = wb.Sheets["월별 계획"] ?? wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<Record<string, string | number>>(ws, { defval: "" });
  const s = (v: unknown) => String(v ?? "").trim();
  return data
    .filter((d) => s(d["월"]))
    .map((d, i) => {
      const name = s(d["기자"]);
      const press = s(d["매체"]);
      const rep = reporters.find((r) => r.name === name && r.pressName === press);
      const status = s(d["진행 상태"]) as PlanRow["status"];
      return {
        id: `x${Date.now().toString(36)}${i}`,
        month: parseInt(s(d["월"]), 10) || 1,
        week: parseInt(s(d["주차"]), 10) || 1,
        brand: s(d["브랜드"]),
        kind: s(d["기사 구분"]) === "보도자료" ? "보도자료" : "기획기사",
        type: s(d["유형"]),
        source: (s(d["출처"]) || "직접 입력") as PlanRow["source"],
        keyword: s(d["키워드·이슈"]),
        evidence: s(d["근거"]),
        topic: s(d["기획 문장"]),
        title: s(d["가제"]),
        subtitle: s(d["부제"]),
        reporter: rep?.id ?? "",
        reporterName: name,
        press,
        status: (STATUSES as readonly string[]).includes(status) ? status : "아이디어",
        memo: s(d["메모"]),
        auto: false,
      } satisfies PlanRow;
    });
}
