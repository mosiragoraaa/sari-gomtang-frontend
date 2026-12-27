# 하루곰 서버 모드 + Gemini 통합 QA 안내

## 상태
- 브랜치: `feat/server-ai-qa-integration` (기존 공개 데모 `feat/vercel-demo-deploy`에서 분기)
- 프론트 서버 모드: 회원 인증, 일기 CRUD, 먹이 및 성장 API를 그대로 사용합니다.
- Gemini 카테고리 분석: 서버 모드에서 `POST /api/ai/classify` 호출. 응답의 햇살/달빛/지혜/용기/사랑을 백엔드의 `SUNLIGHT/MOONLIGHT/WISDOM/COURAGE/LOVE` enum으로 변환합니다.
- 경험 선택 시 기본값은 없습니다. AI 추천 또는 직접 선택 이후에만 저장 가능합니다.
- 로그아웃 시 이메일/비밀번호 입력값 초기화.
- 서버 QA 도구는 가상 진화 화면만 제공합니다. DB/성장 데이터를 변경하지 않습니다.
- 별도 AI 기억 회상: 이미 인간이 된 캐릭터가 있고, 사용자가 원본 일기를 명시적으로 선택한 경우에만 `POST /api/ai/memory` 호출합니다. **서버의 캐릭터-일기 세대 관계/동의 저장/메모리 저장 API는 아직 미연동**이므로 데모와 동일한 완전한 기억 기능이 아닙니다. AI 회상 결과는 화면 상태로만 유지합니다.

## 로컬 연결
프로젝트 루트의 `.env.local`:
```env
VITE_API_MODE=server
VITE_API_BASE_URL=/api/v1
VITE_API_PROXY_TARGET=https://54.180.148.47
```
기존 Gemini 키가 든 `.env.ai`가 로컬에 준비돼 있어야 합니다. 비밀키를 Git에 커밋하지 않습니다.

별도 터미널에서:
```bash
npm ci
npm run ai:dev
npm run dev
```
두 명령(`npm run ai:dev`, `npm run dev`)은 각기 별도 터미널에서 실행합니다. Vite는 로컬 개발 모드에서 `/api/v1`을 백엔드로, `/api/ai`를 로컬 AI 서버로 프록시합니다. 백엔드가 인증/인증서/네트워크 오류를 반환하면 담당자와 연결을 확인해야 합니다.

브라우저에서 `http://localhost:5173/?demoTools=1`로 접근하면 서버 데이터에 손대지 않는 진화 **시각적** 시연 도구가 보입니다.

## 확인할 QA
1. 회원가입 → 로그인 → 로그아웃 → 로그인에서 이메일 초기화 확인
2. 서로 다른 테스트용 일기로 AI 분석(용기/달빛/사랑/햇살/지혜) 확인. 결과는 수동 변경 가능해야 합니다.
3. 직접 선택 경로는 기본값이 없어야 하며, 선택 전 저장이 비활성화되어야 합니다.
4. 일기 저장 → 서버 계정 재접속 후 일기 조회/수정/삭제
5. 서버 먹이 보상 → 실제 성장. 서버 진화 실제 검증은 성장 20/21 테스트 데이터가 별도 필요.
6. 인간 캐릭터가 있는 계정의 일기 상세 → 사용자가 회상 버튼을 명시적으로 누른 경우에만 AI 호출.

## 배포 전 중요
현재 공개 `harugom.vercel.app`은 `VITE_API_MODE=demo`입니다. 이 신규 브랜치를 연결해도 자동으로 서버 모드가 되는 것은 아닙니다. Vercel 빌드 환경 변수 `VITE_API_MODE=server` 설정과 **운영환경 `/api/v1` → 백엔드 API 라우팅**을 별도 구성해야 합니다. Vite의 `server.proxy`는 로컬 개발 서버 전용이므로 Vercel 프로덕션에 적용되지 않습니다. HTTPS 인증서/도메인, CORS, 실제 계정 데이터 보안 점검을 완료한 후 통합 배포하세요.

Gemini 배포 API는 별도로 `/api/ai`에 있는 Vercel Functions이며 `GEMINI_API_KEY`와 `GEMINI_MODEL` 서버 환경 변수가 필요합니다. 공개 AI 호출에는 인증/레이트 리밋/쿼터 보호가 아직 필요합니다.
