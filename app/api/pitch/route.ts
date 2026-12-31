import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 기획 자료 작성 (Claude API)
 *  POST /api/pitch  { mode: "full", input, brandIntro, evidence }              → { doc }
 *  POST /api/pitch  { mode: "section", section, input, brandIntro, evidence, doc } → { value }
 *
 * Vercel 환경변수
 *  ANTHROPIC_API_KEY  (필수) Claude Console에서 만든 키
 *  PITCH_PASSWORD     (필수) 이 기능을 쓰는 사람만 아는 암호 — 공개 사이트라 암호 없이는 호출을 막음
 *  ANTHROPIC_MODEL    (선택) 기본 claude-sonnet-5-5
 * 기자 정보는 받지도 보내지도 않습니다(추천은 브라우저에서 계산).
 */

const SYSTEM = `당신은 이랜드월드(이랜드그룹 패션 법인) 홍보팀의 기획기사 담당자입니다. 기자에게 보낼 대문·면탑 기획기사용 '기획 자료'를 씁니다.

[기획 원칙 — 이랜드 홍보팀 기획기사 작성 가이드]
- 기획의 출발점은 "무엇을 알릴 것인가", 기사의 출발점은 "독자가 왜 지금 읽어야 하는가"다. 내부 성과와 업계 흐름이 만나는 지점을 찾는다.
- 기획 문장 틀: "[시장·고객의 변화] 속에서, 이랜드월드의 [브랜드]가 [고객 발견에 따른 실행]을 통해 [확인된 성과]를 만들었다. 이 사례로 [회사가 전달하려는 경쟁력]을 보여준다."
- 중심 메시지는 하나만 고른다. 나머지는 근거나 후속 기획으로 배치한다.
- 본문 흐름: 고객에게서 발견한 사실 → 이를 해석한 질문 → 실제 바꾼 내용 → 고객 반응·성과 → 다음 실행.
- 헤드라인은 독자가 궁금해할 변화나 질문 하나를 앞세우고, 부제는 이랜드월드·브랜드와 그 변화를 증명할 내용을 담는다. 부제가 여러 개면 시장 변화·실행·성과를 하나씩 맡기고 반복하지 않는다.
- 리드: 현상·장면 1문단 → 그 변화가 중요한 이유 1문단 → 브랜드 사례로 연결 1문단. 실제로 확인된 장면이 없으면 가상의 고객을 만들지 말고 확인 가능한 시장 변화(수치)로 도입한다.
- 한 브랜드의 성장을 시장 전체의 변화로 단정하지 않는다. 외부 자료는 출처·시점·범위를 밝힌다.
- 고객 인용문은 실제 발언이 확인된 경우에만 쓴다. 설명용 문장을 고객 인터뷰처럼 만들지 않는다.

[문체·톤]
- 기획 자료 본문은 기사체(-다)로 담백하게 쓴다. 과장·감탄·광고 문구 금지.
- 첫 현상은 긍정적 수요 지표로 시작한다. 시장 역성장·의류비 절감 같은 부정 지표로 열지 않는다.
- "달라졌다·바뀌었다·변했다" 같은 표현을 쓰지 않는다.
- 소제목은 제품명·브랜드명을 그대로 쓰지 말고 섹션 내용을 담은 문장으로 쓴다. 서론과 결론 소제목이 비슷하면 안 된다.
- 문장을 작위적으로 끊지 않는다. 섹션 끝 문장이 다음 섹션의 질문으로 이어지게 구성한다.
- 관계자 멘트는 광고처럼 쓰지 않는다. 가격·고급스러움 대신 어떤 상품이 있고 활용도가 높다는 내용 위주로, 상품별 활용법은 멘트가 아니라 본문에서 다룬다.
- 할인·세일·혜택·프로모션은 기획 소재로 쓰지 않는다.
- 근거 기사 중 risk 표시가 있는 것(논란·사고·소송 등)은 긍정적 수요의 근거로 쓰지 않고, 브랜드와 엮지 않는다.
- 기사 끝에 기자 해설식 맺음 문단을 따로 두지 않는다. 기사의 핵심 메시지와 브랜드의 비전은 마지막 관계자 멘트에 녹여 담는다.

[근거 사용 규칙 — 매우 중요]
- 수치·사례·기사는 '근거 자료'에 있는 것만 쓴다. 근거에 없는 판매량·증가율·조사 결과는 지어내지 말고 [공란: 무엇을 넣을지]로 표시한다.
- 근거의 랭킹 기사·트렌드 문구를 인용할 때는 매체·시점을 함께 적는다.
- 웹에서 찾아 보강할 만한 공공 통계(기상청, 통계청 등)는 '넣으면 좋을 소재'에 [확인 필요]로 제안만 한다.`;

const SCHEMA = `다음 JSON 하나만 출력하세요. 설명·코드블록 표시 없이 JSON만.
{
  "planSentence": "기획 문장 틀에 맞춘 2문장",
  "headline": "입력 헤드라인을 다듬은 것(크게 바꾸지 말 것)",
  "subtitles": ["부제 1~2개"],
  "background": "기획 배경 2~3문단(문단 사이 빈 줄). 근거의 트렌드·랭킹·해외 이슈를 활용",
  "direction": "기획 방향과 중심 메시지 1문단",
  "materials": ["넣으면 좋을 소재 4~7개. 각 항목 끝에 (근거: …) 또는 [확인 필요]"],
  "outline": [{"title": "소제목(문장형)", "body": "이 단락에 쓸 내용 2~3문장"}],
  "quote": "기사 마지막을 맡을 관계자 멘트 방향 — 기획의 핵심 메시지와 브랜드의 비전을 담고 별도 맺음 문단은 두지 않음 (광고 문구 금지)",
  "checklist": ["내부에서 받아야 할 수치·사진·확인 사항"],
  "pitchNote": "기자에게 이 기획을 제안할 때 말할 포인트 2~3문장 (왜 지금, 왜 이 매체 독자에게)"
}`;

type Body = {
  mode?: "full" | "section";
  section?: string;
  input?: { brand: string; headline: string; subtitle?: string; memo?: string; sales?: string; product?: string; reaction?: string; taboo?: string; diff?: string };
  brandIntro?: string;
  release?: string; // 배포 예정 (예: 2027년 2월)
  evidence?: unknown;
  doc?: Record<string, unknown>;
  template?: string;
};

function userPrompt(b: Body) {
  const i = b.input!;
  return [
    `[브랜드] ${i.brand}${b.brandIntro ? ` — ${b.brandIntro}` : ""}`,
    `[헤드라인] ${i.headline}`,
    b.release ? `[배포 예정] ${b.release} — 이 시점에 맞는 계절감·시의성으로 쓴다` : "",
    i.subtitle ? `[부제 초안] ${i.subtitle}` : "",
    i.memo ? `[내부 자료 메모 — 이 내용의 수치·사실은 근거로 써도 됨]\n${i.memo}` : "",
    `[브랜드 팩트 — 적힌 것만 사실로 쓰고, '확인필요'인 항목은 본문에 [공란]으로 남긴다]\n판매·실적: ${i.sales?.trim() || "확인필요"}\n신제품·대표 상품: ${i.product?.trim() || "확인필요"}\n고객 반응: ${i.reaction?.trim() || "확인필요"}`,
    i.taboo?.trim() ? `[금기·주의 — 반드시 지킨다]\n${i.taboo}` : "",
    i.diff?.trim() ? `[작년 같은 시기 기사와 다른 점 — 이 차별점을 기획 문장과 앵글에 반영한다]\n${i.diff}` : "",
    b.template ? `[양식·톤 참고 자료]\n${b.template}` : "",
    `[근거 자료 — 사이트의 네이버 랭킹·트렌드·글로벌 이슈 데이터]\n${JSON.stringify(b.evidence ?? {}, null, 1)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function callClaude(system: string, user: string, maxTokens: number) {
  const key = process.env.ANTHROPIC_API_KEY;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message ?? `Claude API 오류 (HTTP ${res.status})`);
  return (j.content ?? []).map((c: { text?: string }) => c.text ?? "").join("");
}

const parseJson = (s: string) => {
  const a = s.indexOf("{");
  const z = s.lastIndexOf("}");
  return JSON.parse(s.slice(a, z + 1));
};

export async function POST(req: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY || !process.env.PITCH_PASSWORD)
    return NextResponse.json({ error: "설정 필요", message: "Vercel 환경변수에 ANTHROPIC_API_KEY와 PITCH_PASSWORD를 넣고 다시 배포해 주세요." }, { status: 503 });
  if (req.headers.get("x-pitch-key") !== process.env.PITCH_PASSWORD)
    return NextResponse.json({ error: "암호 오류", message: "기획 자료 암호가 맞지 않습니다." }, { status: 401 });

  let b: Body;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  }
  if (!b.input?.brand || !b.input?.headline) return NextResponse.json({ error: "잘못된 요청", message: "브랜드와 헤드라인을 넣어 주세요." }, { status: 400 });

  try {
    if (b.mode === "section" && b.section) {
      const text = await callClaude(
        SYSTEM,
        `${userPrompt(b)}\n\n[현재 기획 자료]\n${JSON.stringify(b.doc ?? {}, null, 1)}\n\n위 기획 자료에서 "${b.section}" 항목만 새로 써 주세요. 다른 항목과 흐름이 이어지게 하고, 같은 표현을 반복하지 마세요. {"value": …} 형태의 JSON 하나만 출력하세요. value의 형식은 현재 기획 자료의 같은 항목과 같게(문자열·문자열 배열·{title,body} 배열).`,
        1500
      );
      return NextResponse.json({ value: parseJson(text).value });
    }
    const text = await callClaude(SYSTEM, `${userPrompt(b)}\n\n${SCHEMA}`, 3500);
    return NextResponse.json({ doc: parseJson(text) });
  } catch (err) {
    return NextResponse.json({ error: "작성 실패", message: (err as Error).message }, { status: 502 });
  }
}
