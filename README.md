<div align="center">

<img src="public/favicon.svg" width="72" alt="행정 구조대 로고" />

# 행정 구조대

**진주시 사업 참여자 인건비 정산을 위한 행정 업무 웹: 부서 제출부터 승인, 검증, 급여 계산, 4대보험 귀속, 양식 출력까지**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-7-CA4245?logo=reactrouter&logoColor=white)

[역할별 메뉴](#역할별-메뉴) · [주요 화면](#주요-화면) · [실행 방법](#실행-방법) · [Vercel 배포](#vercel-배포) · [알려진 한계](#알려진-한계)

</div>

> **이 저장소는 팀원의 원본 저장소 [Junseung0526/haengjeong-rescue-web](https://github.com/Junseung0526/haengjeong-rescue-web)를 포크한 것입니다.** 원본 프론트엔드를 바탕으로 이 포크에서 화면을 고쳤으며, 원본 저장소나 원본의 배포 사이트에는 이 변경이 반영되어 있지 않을 수 있습니다.
> 백엔드(FastAPI)는 별도 저장소 [YC-CapstoneDesign-5/Back](https://github.com/YC-CapstoneDesign-5/Back)에 있고, 이 프론트는 그 API를 사용합니다.
> 이 문서의 화면은 모두 실서버 없이 **지어낸 예시 데이터**로 찍었습니다. 이름은 허구이고 주민번호·계좌번호는 가렸습니다.

## 역할별 메뉴

역할 정의는 `src/roles.js` 한 곳에 있습니다. 권한은 서버가 최종 판단하고, 화면에서는 쓸 수 없는 메뉴·버튼·⌘K 검색 항목을 감춥니다. 메뉴에 없는 화면 주소로 직접 들어오면 안내를 띄우고 처음 화면으로 보냅니다. 서버가 403을 돌려주면 원문 대신 권한 안내 문구를 보여 줍니다.

| 역할 | 처음 화면 | 메뉴 (개수) | 할 수 없는 일 (화면에서 숨김) |
|---|---|---|---|
| 부서 담당자 `department_staff` | 부서 자료 제출 | 부서 자료 제출, 변경·감사 이력 (2) | 승인·반려, 다른 부서 자료, 제출 현황판, 마감·독촉, 대시보드·참여자·인건비 등 |
| 부서장 `department_head` | 부서장 승인함 | 부서 자료 제출(읽기 전용), 부서장 승인함, 변경·감사 이력 (3) | 자료 입력·업로드·제출, 다른 부서 승인, 제출 현황판, 마감·독촉 |
| 인건비 담당자 `payroll_officer` | 현황 대시보드 | 현황 대시보드, 참여자 관리, 부서 제출 포털(조회), 엑셀 취합, 검증 오류, 전월 대비 변경, 인건비 계산, 중도 입·퇴사 정산, 4대보험 귀속, 제출 현황판, 제출 양식 출력, 마감·독촉 (12) | 관리 메뉴, 부서장 승인함, 부서 자료 입력·제출 |
| 시스템 관리자 `system_admin` | 현황 대시보드 | 위 업무 메뉴 전체 + 부서장 승인함 + 관리(계정·권한, 부서 관리, 변경·감사 이력, 감사 로그, 오류 이력, 개인정보 파기) (19) | 없음. 서버 시연 설정 `ADMIN_ALL_ROLES`로 제출·승인도 할 수 있습니다 |
| 조회 전용 `viewer` | 제출 현황판 | 참여자 관리, 부서 제출 포털, 전월 대비 변경, 인건비 계산, 중도 입·퇴사 정산, 제출 현황판 (6) — 모두 읽기 전용 | 등록·수정·계산·정산·확인 처리·제출·승인 등 모든 변경, 엑셀 취합·검증·4대보험·양식 출력·마감·관리 메뉴, 주민번호 원문 보기 |
| 그 밖의 역할 | 알림 | 알림 (1) | 모든 업무 화면 (가장 좁은 권한으로 시작) |

- 부서 담당자·부서장은 상단 조회 범위의 부서가 계정에 지정된 자기 부서로 고정되고, 다른 부서는 목록에 나오지 않습니다.
- 부서장은 '부서 자료 제출'에서 입력칸·업로드·임시저장·제출 버튼이 보이지 않고, 승인·반려는 '부서장 승인함'에서만 합니다.
- 변경 버튼·입력 창은 인건비 담당자·시스템 관리자(`canEdit`)와 각 업무의 담당 역할에게만 보입니다.

현재 상태에서 알아 둘 점:

- **OCR(스캔 출석부 대조)과 전자출석 화면은 없습니다.** 전자출석(FN-12)은 별도 앱으로 옮겼고, 스캔 출석부 대조(FN-06) 화면은 삭제했습니다. 예전 주소(`/attendance`, `/ocr`)로 들어오면 처음 화면으로 갑니다.
- **제출 현황판**(`/board`)은 인건비 담당자·시스템 관리자·조회자에게 보입니다.
- **부서장 승인함**(`/approvals`)은 부서장·시스템 관리자에게 보이고, 승인할 때 공문 번호를 함께 남길 수 있습니다.
- **자리 비움**은 모든 역할에서 상단 눈 버튼으로 켜며, 5분 동안 작업이 없어도 켜집니다.
- **중복 차단**: 부서 제출 포털로 제출·승인된 사업·부서·업무월은 '엑셀 취합'에서 저장할 수 없습니다.

## 주요 화면

### 로그인

<img src="docs/screenshots/login.png" alt="로그인 화면" width="100%" />

<sub>참진주 로고와 슬로건, 월 마감 단계 미리보기, 촉석루와 남강 선화. 비밀번호 칸은 Caps Lock이 켜져 있으면 알려 줍니다. (예시 데이터)</sub>

### 현황 대시보드

<img src="docs/screenshots/dashboard.png" alt="현황 대시보드" width="100%" />

<sub>월 마감 5단계를 API 수치로 판정해 막힌 단계와 이유를 보여 줍니다. 30초마다 다시 확인합니다. (예시 데이터)</sub>

<img src="docs/screenshots/briefing.png" alt="오늘의 브리핑 근거 펼침" width="100%" />

<sub>오늘의 브리핑은 문장마다 사용한 수치·판단 규칙·출처를 펼쳐 볼 수 있습니다. 규칙 기반 요약이며 외부 언어 모델을 부르지 않습니다. (예시 데이터)</sub>

<img src="docs/screenshots/palette.png" alt="명령 창" width="100%" />

<sub>`Ctrl+K`(macOS `⌘K`)로 메뉴와 추천 할 일을 검색합니다. (예시 데이터)</sub>

### 제출 현황판

<img src="docs/screenshots/board.png" alt="제출 현황판" width="100%" />

<sub>부서 제출 진행과 제출 일정, 확인할 항목, 최근 제출, 상태별 숫자 카드, 조치가 필요한 순서의 부서 카드입니다. 부서 이름 검색과 조밀하게 보기를 지원합니다. (예시 데이터)</sub>

<img src="docs/screenshots/board-drawer.png" alt="부서 상세 창" width="100%" />

<sub>부서 카드를 누르면 최신 차수, 제출 시각, 제출 이력을 보고 제출 상세로 이동합니다. (예시 데이터)</sub>

### 부서 담당자: 부서 자료 제출

<img src="docs/screenshots/staff-submissions.png" alt="부서 자료 제출" width="100%" />

<sub>우리 부서의 월별 자료를 웹 입력이나 표준 양식 업로드로 올리고, 반려되면 고쳐서 다시 제출합니다. (예시 데이터)</sub>

<img src="docs/screenshots/staff-webform.png" alt="웹으로 입력" width="100%" />

<sub>이전 차수를 불러와 고칩니다. 주민번호와 계좌번호 원문은 불러오지 않습니다. (예시 데이터)</sub>

<img src="docs/screenshots/history.png" alt="변경 이력" width="100%" />

<sub>부서 역할의 변경·감사 이력은 우리 부서의 전월 대비 변경만 보여 줍니다. (예시 데이터)</sub>

### 부서장: 승인함

<img src="docs/screenshots/approvals.png" alt="부서장 승인함" width="100%" />

<sub>우리 부서 제출본 중 승인 대기 건을 확인합니다. (예시 데이터)</sub>

<img src="docs/screenshots/approval-docno.png" alt="승인 공문 번호 창" width="100%" />

<sub>승인할 때 공문 번호를 적으면 승인 기록에 함께 남습니다. (예시 데이터)</sub>

### 엑셀 취합과 중복 차단

<img src="docs/screenshots/ingest.png" alt="엑셀 취합 미리보기" width="100%" />

<sub>부서의 자체 엑셀을 읽어 미리 본 뒤 저장합니다. (예시 데이터)</sub>

<img src="docs/screenshots/ingest-blocked.png" alt="포털 제출로 차단된 상태" width="100%" />

<sub>같은 사업·부서·업무월이 포털에서 제출된 경우 파일 선택·미리보기·저장을 막습니다. (예시 데이터)</sub>

### 자리 비움

<img src="docs/screenshots/privacy.png" alt="자리 비움 화면" width="100%" />

<sub>화면을 흐리게 덮고 키보드·스크린리더 접근을 막습니다. 업무로 돌아가면 보던 화면이 그대로 남아 있습니다. (예시 데이터)</sub>

### 그 밖의 대표 화면

<img src="docs/screenshots/participants.png" alt="참여자 관리" width="100%" />

<sub>참여자와 부서 배치를 관리합니다. (예시 데이터)</sub>

<img src="docs/screenshots/validation.png" alt="검증 오류" width="100%" />

<sub>반드시 수정할 오류와 확인 후 진행할 오류를 나눠 보여 줍니다. (예시 데이터)</sub>

<img src="docs/screenshots/changes.png" alt="전월 대비 변경" width="100%" />

<sub>계좌 변경은 확인하기 전까지 지급이 차단됩니다. (예시 데이터)</sub>

<img src="docs/screenshots/payroll.png" alt="인건비 계산 월별 집계" width="100%" />

<sub>지급 상태별·부서별 합계입니다. (예시 데이터)</sub>

<img src="docs/screenshots/payroll-breakdown.png" alt="인건비 계산 근거" width="100%" />

<sub>기본급에서 실지급액까지의 과정을 보여 주고, 화면에서 시간 × 시급을 다시 검산합니다. (예시 데이터)</sub>

<img src="docs/screenshots/insurance.png" alt="4대보험 귀속" width="100%" />

<sub>공단 고지가 어느 사업·어느 달 보험료인지 정합니다. (예시 데이터)</sub>

<img src="docs/screenshots/exports.png" alt="제출 양식 출력" width="100%" />

<sub>공단·일모아·인사랑 제출 파일을 만듭니다. (예시 데이터)</sub>

## 그 밖의 기능

- **화면 안내 투어**: 처음 여는 화면에서 단계별 안내가 뜨고, 상단 `?` 버튼으로 다시 볼 수 있습니다.
- **코드 대신 이름으로**: 표·폼·제목에서 사업·부서·기관을 이름으로 보고 고릅니다. 부서 이름을 찾지 못하면 표와 현황판에는 '부서 정보 없음'을 보여 줍니다.
- **빠른 이동과 검색**: `/`로 표 검색창에 들어가고, 탭·필터는 주소에 남아 새로고침해도 유지됩니다.
- **메뉴와 반응형**: 묶음별로 접고 펼치며 로고를 눌러 아이콘만 남길 수 있습니다. 작은 화면에서는 자동으로 접힙니다.
- KRDS(범정부 디자인 시스템) 색·타이포 기준, Pretendard 글꼴. 움직임 줄이기 설정을 따릅니다.

> 참진주 로고(`public/jinju-logo.png`)와 슬로건(`public/jinju-slogan.png`)은 진주시 협약에 따라 진주시청 누리집의 이미지를 그대로 사용합니다.

## 화면 목록

| 경로 | 화면 | 기능 코드 |
|---|---|---|
| `/` | 현황 대시보드 (월 마감 진행, 오늘의 브리핑, 에이전트 활동) | FN-08 |
| `/participants` | 참여자 관리 | FN-01 |
| `/submissions` | 부서 제출 포털 (부서 역할에는 '부서 자료 제출': 웹 입력·표준 양식 업로드·임시저장·제출·반려 후 재제출) | FN-09 |
| `/approvals` | 부서장 승인함 (승인 대기 목록 → 내용 보기 → 승인·반려) | FN-10 |
| `/ingest` | 엑셀 취합 (미리보기 → 확정 반영 → 취소) | FN-02 |
| `/validation` | 검증 오류 | FN-05 |
| `/changes` | 전월 대비 변경 (계좌 변경 확인 등) | FN-11 |
| `/history` | 변경·감사 이력 (부서 역할은 우리 부서 전월 대비 변경만, 관리자는 감사 로그 탭 포함) | FN-11 |
| `/payroll` | 인건비 계산 (월별 집계·개인별 계산·계산 규칙, 계산 근거 보기) | FN-03 |
| `/settlements` | 중도 입·퇴사 정산 | FN-14 |
| `/insurance` | 4대보험 귀속 | FN-04 |
| `/board` | 제출 현황판 (현황 대시보드와 같은 디자인: 부서 제출 진행 패널과 제출 일정 4단계, 확인할 항목, 최근 제출, 상태별 카드 필터, 조치 필요 순 부서 카드(검색·조밀하게 보기)와 이력 창) | FN-15 |
| `/exports` | 제출 양식 출력 | FN-07·16 |
| `/deadlines` | 마감·독촉 | FN-15 |
| `/notifications` | 알림 | FN-15 |
| `/admin/*` | 계정·권한, 부서, 감사 로그, 오류 이력, 개인정보 파기 | NFR-08·09·10·18 |

## 자리 비움 동작

상단 눈 버튼을 누르거나 5분 동안 작업이 없으면 화면 전체를 반투명 덮개와 흐림으로 가립니다. 뒤 업무 화면은 그대로 두므로 입력 중이던 내용이 남고, 가린 동안에는 클릭·키보드·스크린리더가 닿지 않습니다. 새로고침해도 가림은 풀리지 않으며(새로고침하면 저장 전 입력은 사라집니다), '업무로 돌아가기'를 눌러야 풀립니다.

## 구조

```mermaid
flowchart LR
  U["담당자 브라우저"] --> V["Vercel<br/>정적 화면 (React SPA)"]
  V -- "/api · /health 프록시" --> B["백엔드 API<br/>(FastAPI)"]
  B --> D[("DB")]
  V -. "그 밖의 경로는 index.html" .-> U
```

월 마감은 아래 순서로 흘러가고, 대시보드가 지금 어느 단계인지 보여 줍니다.

```mermaid
flowchart LR
  A["부서 제출<br/>엑셀 취합"] --> B["검증<br/>오류 해소"] --> C["인건비 계산"] --> D["4대보험 귀속"] --> E["지급·제출<br/>양식 출력"]
```

## 기술 스택

- React 19, React Router 7, Vite 8
- lucide-react (아이콘), Oxlint (린트)
- 상태 관리 라이브러리 없이 React Context + `useApi` 훅

## 실행 방법

Node.js 20 이상이 필요합니다 (CI는 22를 사용합니다).

```bash
npm install
```

백엔드 주소를 환경변수 `API_URL`에 지정합니다. `.env.local`(커밋하지 않는 파일)에 적거나 셸에서 지정합니다.

```bash
# .env.local
API_URL=https://your-backend.example.com
```

```bash
npm run dev
```

개발 서버가 `/api`, `/health` 요청을 `API_URL`로 넘깁니다. `API_URL`이 없으면 `http://localhost:8000`(로컬 FastAPI)을 사용합니다. 로그인 계정은 백엔드에서 발급합니다.

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | `dist`에 배포용 빌드 |
| `npm run preview` | 빌드 결과 미리보기 (API 프록시 없음) |
| `npm run lint` | Oxlint 검사 |

## Vercel 배포

`vercel.json`이 `/api/*`와 `/health`를 백엔드로 넘기고, 나머지 경로는 `index.html`로 돌려줍니다. **배포하기 전에 두 `destination`을 자신의 백엔드 주소로 바꾸세요.** 저장소에 적혀 있는 주소는 임시 주소라서 동작을 보장하지 않습니다. `API_URL`은 개발 서버용이며 `vercel.json`에는 적용되지 않습니다.

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://your-backend.example.com/api/:path*" },
    { "source": "/health", "destination": "https://your-backend.example.com/health" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

- GitHub Actions(`.github/workflows/ci.yml`)는 PR과 `main` push에서 린트·빌드를 검사합니다.
- Vercel의 GitHub 연동을 켜면 배포는 Actions와 따로 돕니다. 검사가 실패해도 배포가 진행될 수 있으니, 필요하면 `main`에 상태 검사 필수 규칙을 거세요.

### 다른 환경에 배포할 때

- 프론트는 API를 상대 경로(`/api`)로 호출하고, 백엔드에는 CORS 설정이 없습니다. 그래서 **정적 호스팅만으로는 동작하지 않습니다.**
  화면 파일과 `/api`를 같은 주소에서 제공해야 합니다. 예: nginx가 `dist`를 내보내고 `/api`를 백엔드로 넘기는 구성, 또는 Vercel/Netlify의 경로 프록시.
- 주소 기반 라우팅(`BrowserRouter`)이라, 서버가 모르는 경로는 `index.html`을 돌려주도록 설정해야 새로고침해도 404가 나지 않습니다.
- 개인정보·급여를 다루므로 실제 운영은 내부망 배포를 전제로 합니다 (NFR-05).

## 알려진 한계

- **포털 제출과 엑셀 취합의 중복 차단은 화면 수준입니다.** 같은 사업·부서·업무월이 포털에서 제출·승인 상태면 '엑셀 취합'의 파일 선택·미리보기·저장을 막고, 저장 직전에 상태를 다시 확인합니다. 백엔드는 막지 않으므로 API를 직접 호출하거나, 상태 확인과 저장 사이에 동시에 작업하면 중복 반영될 수 있습니다.
- 반대 방향(엑셀 취합으로 저장한 뒤 포털 제출)은 제출 전에 확인창으로 알리기만 합니다. 계정에 `/api/ingest/files` 조회 권한이 없으면(403) 확인창 없이 제출합니다.
- `/api/ingest/files` 응답에는 취소 여부 칸이 없습니다. 저장을 취소하면 목록에서 빠지는 서버 동작을 전제로, 목록에 있는 파일을 모두 저장된 것으로 봅니다.
- 화면의 역할별 숨김은 편의 기능이며, 권한은 서버가 최종 판단합니다.
- 상단 조회 범위, 제출 상세·웹 입력 창 제목, 마감·독촉의 부서 조정 창 제목은 부서 이름을 찾지 못하면 부서 코드를 그대로 보여 줍니다.
- 이 문서의 화면은 가상 응답으로 찍었습니다. 실제 서버와의 동작을 보여 주는 자료가 아닙니다.

## 폴더 구조

```
.
├─ index.html
├─ vite.config.js        # 개발 서버 프록시 (/api → API_URL)
├─ public/               # 파비콘, 참진주 로고·슬로건
├─ docs/screenshots/     # README 화면 (예시 데이터)
└─ src/
   ├─ main.jsx
   ├─ App.jsx            # 로그인, 레이아웃(사이드바·상단 바), 라우팅, ⌘K 명령 창
   ├─ api.js             # fetch 래퍼, 토큰, 오류 메시지 정리
   ├─ roles.js           # 역할별 메뉴·권한
   ├─ ui.jsx             # 공통 컴포넌트(표·탭·모달·카드 등), useApi, useUrlState, 상태 라벨
   ├─ agents.jsx         # 에이전트 정의, 화면 안내 투어, 로그인 인트로
   ├─ scape.jsx          # 로그인 배경 촉석루·남강 선화
   ├─ index.css          # 전체 스타일
   └─ pages/             # 화면별 컴포넌트
```
