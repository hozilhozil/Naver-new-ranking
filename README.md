# 네이버 뉴스 언론사별 랭킹 대시보드

## 로컬 실행
npm install
npm run dev   # http://localhost:3000 , API: http://localhost:3000/api/ranking

## 무료 배포 (Vercel)
1. 이 폴더를 GitHub 저장소에 올립니다.
2. vercel.com → Add New → Project → 저장소 선택 → Deploy (설정 변경 불필요)
3. 발급된 https://프로젝트명.vercel.app 주소로 접속

## API
GET /api/ranking              5분 캐시된 최신 랭킹
GET /api/ranking?refresh=1    강제 재수집 (서버에서 1분에 1회로 제한)
GET /api/ranking?date=20261203 특정 날짜 랭킹

## 수정 포인트
- 언론사 카테고리: lib/pressCategories.ts
- 동시 요청 수·캐시 시간: lib/naver.ts 의 mapLimit(…, 6) / CACHE_TTL_MS
