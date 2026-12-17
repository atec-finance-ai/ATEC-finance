# ATEC 월 결산 체크리스트

자금/재무/인사 월 결산 체크리스트 웹앱 (Vite + React + Firebase Firestore + Auth)

## 1. 로컬 실행

```bash
npm install
npm run dev
```

`npm run build` 로 배포용 빌드 생성.

## 2. Firebase 콘솔 설정 (최초 1회)

1. **Authentication** 탭 → Sign-in method 에서 **이메일/비밀번호** 제공업체 활성화
2. **Authentication > Users** 에서 관리자(선생님) 계정 수동 생성
   - 이메일: `이름@atec.local` (예: 정근택 팀장 → `정근택@atec.local`)
   - 비밀번호: 6자리 PIN (Firebase 최소 6자 요건과 정확히 일치)
   - 관리 화면 로그인 시 "이름"칸에는 `정근택`만 입력하면 됩니다.
3. **Firestore Database** 생성 (프로덕션 모드)
4. **Firestore > 규칙** 탭에 이 프로젝트의 `firestore.rules` 내용을 그대로 붙여넣고 게시

## 3. 데이터 구조

```
periods/{YYYY-MM}                 - 담당자, 검토자, 검토요청/완료일자 등 메타
periods/{YYYY-MM}/items/{itemId}  - category(자금/재무/인사), item, content, status(O/△/X), assignee, note
```

관리 화면에서 로그인 후 "체크리스트 생성" 버튼을 누르면 **직전 월의 항목 구성**(추가·수정·삭제 반영, 상태·담당자는 초기화)이 복사됩니다.
직전 월이 없을 때만 `src/data/checklistTemplate.js`에 있는
기본 36개 항목을 사용합니다. 이미 만든 달은 "전월 항목 가져오기" 버튼으로 전월에만 있는 항목을 추가할 수 있습니다.

## 4. 폰 홈 화면에 추가 (PWA)

- **iOS(Safari)**: 공유 버튼 → "홈 화면에 추가"
- **Android(Chrome)**: 메뉴(⋮) → "홈 화면에 추가" / "앱 설치"

배포된 주소(https)로 접속했을 때만 정상 동작합니다.

## 5. GitHub / 배포

- 저장소: https://github.com/atec-finance-ai/ATEC-finance
- 배포 주소: https://atec-finance.vercel.app (Vercel 팀 `ATEC Finance`)
- `main` 브랜치에 push하면 Vercel이 자동으로 빌드해서 배포합니다.
- 기본 조회 기간은 오늘이 속한 달의 **전월**입니다. (결산은 다음 달 초에 전월 것을 진행하기 때문)

## 6. 고정자산 검수 및 등록 보고서 (`/fixed-asset`)

- 주소: https://atec-finance.vercel.app/fixed-asset (상단 메뉴 "고정자산")
- 소스: `public/fixed-asset/index.html` 한 파일 (빌드 없이 그대로 배포됨)
- 같은 Firebase 프로젝트를 쓰고, 데이터는 `fa_` 로 시작하는 컬렉션에만 저장합니다.
  - `fa_accounts` 계정(사번), `fa_types` 자산유형, `fa_closings` 등록 보고서, `fa_drafts` 임시저장(본인만),
    `fa_settings` 자동 마감 기준, `fa_monthlocks` 월 마감, `fa_acctmap` 분개장 계정 연결, `fa_meta/bootstrap` 첫 관리자 표시
- 로그인: 사번으로 회원가입 → Firebase Authentication에 `사번@fa.atec.local` 계정으로 만들어집니다.
  - **처음 가입한 사람이 관리자**가 됩니다. 이후 가입자는 사용자로 시작하고, 관리자가 "계정 관리"에서 권한을 줍니다.
  - 비밀번호를 잊은 경우: 관리자가 "계정 관리"에서 그 계정을 삭제하고, Firebase 콘솔 → Authentication에서
    `사번@fa.atec.local` 사용자를 지우면 같은 사번으로 다시 가입할 수 있습니다.
- 처음 한 번: 관리자로 로그인 → "자산유형 관리" → **회사 기본 자산유형 넣기** (회사코드 5000, V1.2, 94개)
- 보안 규칙: `firestore.rules` 를 Firebase 콘솔 → Firestore Database → 규칙 에 붙여넣고 **게시**해야 동작합니다.
  (사번 계정은 체크리스트를 수정할 수 없도록 체크리스트 규칙도 함께 들어 있습니다.)
