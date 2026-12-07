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

## 화면 구성 (상단 탭)
- 랭킹: 오늘 실시간 / 날짜별 / 기간별 + 주제(패션·코너기사)·논조·브랜드 필터
- 트렌드 리포트: 급상승 키워드, 다가오는 4주 배포 권장 소재, 이랜드 점유율, 기사 앵글 분석
- 2027 주차 플래너: 과거 같은 주차 키워드, 시즌 키워드(피크·미리 배포), 추천 기자, 우리 계획 입력(브라우저 저장·CSV)
- A급 기자 찾기: 기자 점수·등급, 프로필, 연락 기록(브라우저 저장·CSV)

## Actions '랭킹 아카이브' mode
- backfill: 과거 날짜 채우기 (+ 기자명 300건)
- daily: 어제 랭킹 저장
- reindex: 주제·브랜드 사전 변경 후 과거 데이터 재분류
- bylines: 기자명 채우기 (batches × 300건)
- date: 특정 날짜 다시 저장

## 사전 파일 (고치면 바로 반영, 과거 기간은 reindex 1회)
- lib/topics.ts 패션 키워드 / lib/brands.ts 브랜드 / lib/sentiment.ts 논조 단어 / lib/corner.ts 코너 / lib/events.ts 시즌 이벤트

## 글로벌 이슈 갭 탭
- Actions '글로벌 이슈 갭' 워크플로가 매일 01:13(한국시간) 어제 해외 패션 이슈를 수집하고, 2025-01-01까지 과거를 하루 30일씩 채웁니다.
- 빨리 채우려면 Run workflow → mode=backfill, batches=10 (1회 15일치).
- 사전: lib/globalEntities.ts (브랜드·디자이너·행사·이슈의 영어 이름과 국내 검색어)
