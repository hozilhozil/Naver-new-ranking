import { NextRequest, NextResponse } from "next/server";

/**
 * 사이트 전체 접근 제한 (Vercel 무료 요금제에서도 동작)
 * - Vercel 환경변수 SITE_PASSWORD 에 정한 암호를 알아야 페이지·API를 볼 수 있습니다.
 * - 브라우저가 띄우는 로그인 창에서 사용자 이름은 아무거나(예: eland), 비밀번호에 SITE_PASSWORD를 넣습니다.
 * - SITE_PASSWORD가 없으면 사이트를 열지 않습니다(설정을 빠뜨려 기자 등급이 공개되는 일을 막기 위해).
 */
export function middleware(req: NextRequest) {
  const pass = process.env.SITE_PASSWORD;
  if (!pass) {
    return new NextResponse("사이트 암호(SITE_PASSWORD)가 설정되지 않아 열 수 없습니다. Vercel 환경변수에 추가한 뒤 다시 배포해 주세요.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex, nofollow" },
    });
  }
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Basic ")) {
    try {
      const decoded = atob(auth.slice(6));
      const given = decoded.slice(decoded.indexOf(":") + 1);
      if (given === pass) {
        const res = NextResponse.next();
        res.headers.set("x-robots-tag", "noindex, nofollow");
        return res;
      }
    } catch {
      /* 잘못된 헤더 → 아래에서 다시 로그인 요청 */
    }
  }
  return new NextResponse("이랜드 패션 홍보 내부용 사이트입니다. 암호가 필요합니다.", {
    status: 401,
    headers: {
      "www-authenticate": 'Basic realm="eland-fashion-pr", charset="UTF-8"',
      "content-type": "text/plain; charset=utf-8",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

// 정적 파일(빌드된 JS·CSS·이미지)만 빼고 모든 페이지·API에 적용
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
