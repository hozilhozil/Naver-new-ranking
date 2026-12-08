// 기자명 자리에 들어오면 안 되는 매체명 판별 (화면·수집 공통)
import { isOver1M } from "./subscribers";

/** 언론사 이름·'네이버' 같은 매체명은 기자명이 아님 */
export function isOutletName(name: string): boolean {
  return (
    /네이버|뉴스|일보|신문|경제|방송|통신|미디어|저널|조선|동아|중앙|한겨레|경향|연합|뉴시스|매경|한경|머니|헤럴드|데일리|비즈|투데이|타임스|포스트|위클리|매거진|프레스|닷컴|TV|tv/.test(name) ||
    isOver1M(name)
  );
}
