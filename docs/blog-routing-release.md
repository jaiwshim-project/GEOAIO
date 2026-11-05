# 블로그 URL 오류 재발 방지

## 자동 검사

GitHub Actions의 **Blog routing checks**는 `main`·`master`의 push와 PR에서 실행합니다.

- `npm run test:blog`: 잘못된 퍼센트 인코딩, 두 번째 디코딩 오류, 정상 한글 URL, 미들웨어 매칭, 비밀번호·보고서 보호를 검사합니다.
- `npm run test:blog:production`: 현재 Next.js와 실제 middleware.ts를 사용한 격리된 프로덕션 서버를 빌드해 HTTP 응답을 검사합니다. `%25`처럼 개발 서버만으로 놓칠 수 있는 경로, HEAD/RSC 요청, 정상 글의 캐시와 보호 경로를 포함합니다.
- 변경 관련 린트와 전체 TypeScript 검사도 실행합니다.

프로덕션 회귀 테스트는 합성 페이지와 세션 처리만 사용합니다. 운영 DB·API 키·`.env` 파일을 사용하지 않고 기존 `.next` 빌드를 덮어쓰지 않습니다. 임시 디렉터리는 정상 종료와 테스트 실패 시 삭제합니다. 강제 종료로 남은 경우에도 Git·Vercel 업로드 대상에서 제외합니다. 프로덕션 비밀값을 CI에 등록할 필요가 없습니다.

이 검사는 실제 운영 데이터, 모든 앱 페이지 또는 배포 권한을 대신 검증하지는 않습니다.

## 운영 반영 전 확인

2026-11-05에 검증한 운영 기준:

- 저장소: https://github.com/jaiwshim-project/GEOAIO
- 운영 코드 브랜치: `main` (저장소 기본 브랜치 `master`와 다릅니다.)
- Vercel 프로젝트: `aio-geo-optimizer` / `prj_1Ssk1NTvRSM096akRLoZ7VkB3xHm`
- 도메인: https://www.geo-aio.com

다른 저장소 `41-4-AI_Optimized_Contents`의 구버전을 운영 사이트에 올리지 마세요. 배포 직전 최신 원격 커밋과 Vercel 프로젝트/도메인을 다시 확인하고, 실제 배포할 커밋에서 검사와 빌드를 실행합니다. 운영 소스가 별도 CLI 업로드로 변경됐다면 먼저 소스를 비교합니다.

배포 후에는 배포 상태 READY와 커밋을 확인하고, 정상 글·한글 카테고리·잘못된 URL의 실제 응답과 로그를 확인합니다. 잘못된 URL은 400/no-store, 정상 글은 200이어야 하며 `failed to decode param` 로그가 생기면 안 됩니다.

## 아직 필요한 서버 설정

워크플로 파일만 추가하면 검사 결과를 기록하지만 배포를 강제로 차단하지는 않습니다. GitHub의 `main` 보호 규칙에서 **Blog routing checks**를 필수 검사로 지정하고, 직접 배포도 통과한 동일 커밋만 허용하도록 배포 절차에 연결해야 합니다. 이러한 서버 설정은 이 변경에 포함하지 않았습니다.

게시하려면 `GEOAIO` 저장소의 Contents 쓰기 권한과 이 워크플로를 추가할 Workflows 쓰기 권한이 필요합니다. 연결이 403으로 쓰기를 거부하면 권한부터 확인하고, 승인되지 않은 경로로 우회하지 않습니다.
