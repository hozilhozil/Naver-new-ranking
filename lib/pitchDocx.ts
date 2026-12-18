"use client";

// 기획 자료 → 워드(.docx). 양식 파일을 받으면 여기 구성만 바꾸면 됩니다.
import type { Evidence, PitchDoc, PitchInput, PitchReporter } from "./pitch";

export async function downloadPitchDocx(opts: { input: PitchInput; doc: PitchDoc; evidence: Evidence | null; reporters: PitchReporter[]; includeReporters: boolean }) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle } = await import("docx");
  const { input, doc, evidence, reporters, includeReporters } = opts;
  const FONT = "맑은 고딕";
  const run = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) => new TextRun({ text, font: FONT, size: o.size ?? 21, bold: o.bold, color: o.color });
  const para = (text: string, o: { bold?: boolean; size?: number; after?: number; color?: string } = {}) =>
    new Paragraph({ children: [run(text, o)], spacing: { after: o.after ?? 120, line: 300 } });
  const heading = (text: string) =>
    new Paragraph({
      children: [run(text, { bold: true, size: 24, color: "1F3864" })],
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 280, after: 120 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "BFBFBF", space: 2 } },
    });
  const bullets = (items: string[]) => items.map((t) => new Paragraph({ children: [run(t)], bullet: { level: 0 }, spacing: { after: 80, line: 300 } }));
  const paras = (text: string) => text.split(/\n{2,}|\n/).filter((s) => s.trim()).map((s) => para(s.trim()));

  const today = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
  const children = [
    new Paragraph({ children: [run(`${input.brand} 기획 자료`, { size: 20, color: "7F7F7F" })], spacing: { after: 60 } }),
    new Paragraph({ children: [run(doc.headline || input.headline, { bold: true, size: 32 })], spacing: { after: 120 } }),
    ...doc.subtitles.map((s) => new Paragraph({ children: [run(`- ${s}`, { size: 24, color: "404040" })], spacing: { after: 60 } })),
    new Paragraph({ children: [run(`이랜드월드 홍보팀 · ${today}`, { size: 18, color: "7F7F7F" })], alignment: AlignmentType.RIGHT, spacing: { before: 120, after: 200 } }),

    heading("기획 문장"),
    ...paras(doc.planSentence),
    heading("기획 배경"),
    ...paras(doc.background),
    heading("기획 방향 · 핵심 메시지"),
    ...paras(doc.direction),
    heading("넣으면 좋을 소재"),
    ...bullets(doc.materials),
    heading("기사 구성안"),
    ...doc.outline.flatMap((o, i) => [para(`${i + 1}. ${o.title}`, { bold: true, after: 60 }), ...paras(o.body)]),
    heading("관계자 멘트 방향"),
    ...paras(doc.quote),
    heading("기자 피칭 포인트"),
    ...paras(doc.pitchNote),
    heading("내부 확인 필요 항목"),
    ...bullets(doc.checklist),
  ];

  if (evidence) {
    children.push(heading("참고 근거 (네이버 랭킹·트렌드·글로벌 이슈)"));
    if (evidence.articles.length) {
      children.push(para("관련 랭킹 기사", { bold: true, after: 60 }));
      children.push(...bullets(evidence.articles.slice(0, 6).map((a) => `${a.date} ${a.press} ${a.rank}위 — ${a.title}`)));
    }
    const tr = [...evidence.recentTrends.slice(0, 5), ...evidence.seasonTrends.slice(0, 4)];
    if (tr.length) {
      children.push(para("트렌드 흐름", { bold: true, after: 60 }));
      children.push(...bullets(tr.map((t) => `${t.when} · '${t.phrase}${t.signal ? ` ${t.signal}` : ""}' 랭킹 기사 ${t.articles}건(매체 ${t.presses}곳)`)));
    }
    if (evidence.global.length) {
      children.push(para("해외 이슈", { bold: true, after: 60 }));
      children.push(...bullets(evidence.global.map((g) => `${g.date} ${g.name} — 해외 매체 ${g.sources}곳, ${g.gap}`)));
    }
  }

  if (includeReporters && reporters.length) {
    children.push(heading("피칭 추천 기자 (내부용)"));
    const cell = (t: string, bold = false) => new TableCell({ children: [new Paragraph({ children: [run(t, { bold, size: 19 })] })] });
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ children: ["등급", "기자", "매체(유형)", "NEW 담당", "추천 이유"].map((h) => cell(h, true)) }),
          ...reporters.map((r) => new TableRow({ children: [cell(r.grade), cell(r.name), cell(`${r.pressName}(${r.category})`), cell(r.beat || "—"), cell(r.reason)] })),
        ],
      }) as unknown as InstanceType<typeof Paragraph>
    );
  }

  const file = new Document({ sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children }] });
  const blob = await Packer.toBlob(file);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${input.brand}_기획자료_${new Date().toISOString().slice(0, 10)}.docx`.replace(/[\\/:*?"<>|]/g, "");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
