# Plan: TickTick 기능을 chiu-dashboard에 병합

> 대상: `~/Desktop/Chiwoo/chiu-dashboard` (배포: chiu-dashboard.vercel.app)
> 이식 원본: Task-manager 계획 + [목업](../../Task-manager/docs/mockups/ticktick-mockup.html)
> 작성일: 2026-07-19 · 상태: 착수 전 승인 대기

## 0. 두 프로젝트는 아키텍처가 완전히 다르다 (병합의 전제)

| | Task-manager (목업 원본) | **chiu-dashboard (병합 대상)** |
|---|---|---|
| 프런트 | Next.js 16 + React 19 컴포넌트 | **정적 index.html + vanilla JS** (`switchTab`) |
| 데이터 | 로컬 JSON 파일 | **Notion DB** (Vercel 서버리스 API 경유) |
| 쓰기 | 파일 write | **현재 거의 읽기 전용** (GET만) |
| 디자인 | teal | **navy oklch + Pretendard + JetBrains Mono + 다크모드** |
| 탭 | 없음(단일) | Overview·Agents·Calendar·Tasks·Projects·Papers·Planner |

**결론: Task-manager의 React 코드는 그대로 이식 불가.** chiu-dashboard를 base로 두고, 목업에서 본 **기능·UX·데이터 흐름만** vanilla JS + Notion으로 재구현한다. 목업의 teal은 기존 navy 토큰으로 리스킨한다.

## 1. 이 병합의 진짜 관문 = "읽기 전용 → 읽기/쓰기"

TickTick 기능(Quick Add, 드래그 배치, 완료 체크, 습관 체크, 반복)은 전부 **Notion에 되쓰기**가 필요하다. 현재 `api/notion/*.js`는 전부 `notionQuery`(GET)만 한다. 그래서 가장 먼저 만들 것은 UI가 아니라 **쓰기 레이어**다.

- 신규 `api/_utils.js`에 `notionCreate(dbId, props)`, `notionUpdate(pageId, props)` 추가
- 신규 엔드포인트: `api/notion/task-create.js`, `task-update.js`, `habit-check.js`
- **보안**: NOTION_TOKEN이 지금은 클라이언트에서 안 보이지만, 쓰기 API는 남용 방지를 위해 간단한 공유키(`X-Edit-Key`, env) 검증을 붙인다. (현재 대시보드는 인증이 없음 → 쓰기엔 최소 장벽 필요)
- Notion Integration에 **쓰기 권한**이 공유돼 있는지 먼저 확인 (안 돼 있으면 claude-in-chrome으로 설정)

## 2. Notion 스키마 확장 (기존 DB에 필드 추가 + 습관 DB 신설)

기존 **Tasks DB**(`394653ed…9214`) 속성: Name / Status / Priority / Category / Assignee / DueDate.
TickTick 기능을 위해 아래를 추가한다. Notion 네이티브 타입을 최대한 활용:

| 신규 속성 | Notion 타입 | 용도 |
|---|---|---|
| `List` | select | 폴더>리스트의 리스트 (기존 Projects DB를 리스트로 재사용할지 검토) |
| `Tags` | **multi_select** | 태그+색상 (Notion이 색을 네이티브 지원 → 칸반 컬럼) |
| `StartTime` / `EndTime` | rich_text 또는 date | 시간 블록 (기존 daily-plan의 `HH:MM-HH:MM` 규칙 재사용) |
| `Recurrence` | select | `매일`/`매주 화`/`매월` 등 반복 규칙 |
| `Done` | checkbox | 완료 (Status와 별도로 빠른 체크) |

**Habits DB 신설**: Name / Icon / Color / Freq(매일·주N회) / ReminderTime / CheckLog(각 날짜 완료 여부는 별도 자식 DB 또는 날짜 multi_select). 목업의 습관 트래커 대응.

> 이미 존재하는 자산 재사용: `daily-plan`의 TimeBlocks 파서(`07:20-08:00 아침유산소` 형식)는 주간 캘린더 블록 렌더에 그대로 쓴다. Google Calendar API(read)도 주간 뷰에 이벤트로 겹쳐 표시.

## 3. 기존 탭에 녹이기 (새 탭 최소화)

목업의 4개 뷰를 통째로 새 탭으로 넣지 않고, **이미 있는 탭을 강화**한다:

| 목업 뷰 | chiu-dashboard 반영 위치 |
|---|---|
| Quick Add 바 | 전역 상단(nav 아래) 고정 — 모든 탭에서 입력 |
| 리스트 뷰 (폴더>리스트>태그) | **기존 Tasks 탭** 개편 (좌측 리스트 사이드바 + 지연/오늘/이번주 그룹) |
| 칸반 뷰 | Tasks 탭 안에 **뷰 토글**(리스트/칸반) 추가 |
| 주간 캘린더 + 드래그 타임블로킹 | **기존 Calendar 탭** 확장 (주간 그리드 + 드래그) — Planner의 TimeBlocks와 연동 |
| 습관 트래커 | **신규 탭 "Habits"** 1개만 추가 (nav + mobile-tabs) |

## 4. 기능별 구현 방식 (vanilla JS, 외부 라이브러리 없이)

- **Quick Add 파서**: `@리스트 #태그 !우선순위 내일 15시 매주 화` → 정규식 파싱 (신규 `public/js/quick-parse.js` 또는 index.html 인라인). Enter → `task-create` POST → Notion.
- **칸반/드래그**: HTML5 Drag&Drop. 캘린더는 30분 스냅. 드롭 시 `task-update`로 StartTime/EndTime 갱신.
- **반복**: 완료 체크 시 Recurrence 있으면 다음 회차 `task-create`. 프런트에서 다음 날짜 계산.
- **습관 체크**: 체크박스 클릭 → `habit-check` POST. 연속일(streak)은 CheckLog로 계산.
- **낙관적 업데이트**: Notion 왕복이 느리므로 UI 먼저 반영 → 실패 시 롤백 + 토스트.

## 5. 단계 (Phase)

| Phase | 내용 | 검증 |
|---|---|---|
| **P0** | Notion 쓰기 권한 확인 + 스키마 확장(Tasks 필드 추가, Habits DB 생성) — claude-in-chrome/Notion MCP | Notion에서 속성 존재 확인 |
| **P1** | 쓰기 레이어: `notionCreate/Update` + `task-create/update`, `habit-check` 엔드포인트 + Edit-Key | curl로 실제 Notion 페이지 생성 확인 |
| **P2** | Quick Add 바 + 태그(multi_select) 렌더 + Tasks 탭 리스트/칸반 토글 | 실제 추가→Notion 반영→새로고침 유지 |
| **P3** | Calendar 탭 주간 그리드 + 드래그 타임블로킹 (Google 이벤트 겹침) | 드래그→StartTime 갱신 확인 |
| **P4** | Habits 탭 + 반복 일정 | 습관 체크·반복 재생성 확인 |
| **P5** | 배포(vercel) + 실사이트 콘솔 오류 0 + 다크모드/모바일 확인 | chiu-dashboard.vercel.app 실접속 |

각 Phase는 배포 가능한 단위로 커밋. 기존 index.html(1849줄)이 커서, 신규 뷰 JS는 `public/js/*.js`로 분할해 부분 수정 비용을 낮춘다.

## 6. 결정 사항 (2026-07-19 확정)

1. **데이터 모델**: 기존 Notion DB를 확장하지 않고 **모두 폐기하고 새 스키마로 처음부터 재구성**한다. → 아래 §8, §9 참고.
2. **쓰기 보안**: **Edit-Key 검증** 채택. env `EDIT_KEY` + 쓰기 요청 `X-Edit-Key` 헤더, 브라우저는 localStorage 1회 저장.
3. **습관 저장**: **자식 CheckLog DB로 정규화** (Habits ← HabitCheckLog 관계). 통계·스트릭에 유리.

## 7. ⚠️ "기존 DB 모두 폐기"의 실제 영향 — 착수 전 반드시 확인

기존 Notion DB 4개는 지금 대시보드 탭을 실제로 구동 중이다. 폐기하면 아래 탭이 **데이터 소스를 잃는다**:

| 폐기 대상 DB | 구동 중인 탭 | 폐기 시 |
|---|---|---|
| `tasks` | Tasks, Overview | 새 Tasks 스키마로 대체 (계획 핵심) |
| `projects` | Projects, Overview | **재구축 필요** or 탭 제거 |
| `papers` | Papers | **재구축 필요** or 탭 제거 (논문 관리 데이터) |
| `daily_plan` | Planner, Overview | 새 Tasks의 시간 블록으로 흡수 |

**확정 (2026-07-19): 옵션 (B) — 4개 전부 새 스키마로, Projects·Papers 탭도 재구축.**

안전장치: 기존 Notion 페이지의 **실제 데이터(논문·프로젝트 기록)는 내가 삭제하지 않는다.** "새로 시작"은 **새 데이터베이스를 만들어 대시보드가 그쪽을 바라보게** 하는 방식. 기존 Papers/Projects 데이터는 P0에서 새 DB로 **옮길지(수기/복제) 여부**를 확인 후 진행하고, 옛 DB 물리 삭제는 사용자가 Notion에서 직접.

## 8. 새 Notion 스키마 (처음부터, 6개 DB)

- **Lists** DB: Name / Folder(select) / Color(select) / SortOrder(number) — 폴더>리스트 계층
- **Tasks** DB: Name / List(relation→Lists) / Tags(multi_select, 색상) / Priority(select) / Done(checkbox) / DueDate(date) / StartTime·EndTime(rich_text `HH:MM`) / Recurrence(select) / Note(rich_text)
- **Habits** DB: Name / Icon / Color / Freq(select 매일·주N회) / Goal(number) / ReminderTime(rich_text)
- **HabitCheckLog** DB: Habit(relation→Habits) / Date(date) / Done(checkbox)
- **Projects** DB (재구축): Name / Category / Status / Progress(number) / Priority / Tags(multi_select) / Start·EndDate / Description
- **Papers** DB (재구축): Title / Stage(select) / Authors / Venue / Deadline(date) / Link(url) / Note — 기존 Papers 탭 유지용

## 9. 갱신된 단계

| Phase | 내용 | 검증 |
|---|---|---|
| **P0** | (§7 범위 확정 후) 새 Notion DB 4개 생성 + Integration 쓰기 공유 + `_utils`에 DB_IDS 교체 | Notion에서 DB·속성 존재 확인 |
| **P1** | 쓰기 레이어: `notionCreate/Update` + `task-create/update`·`habit-check` + Edit-Key | curl로 실제 페이지 생성 |
| **P2** | Quick Add + Tasks 탭(리스트/칸반 토글) + 태그 | 추가→Notion 반영→새로고침 유지 |
| **P3** | Calendar 탭 주간 그리드 + 드래그 타임블로킹 (Google 이벤트 겹침) | 드래그→StartTime 갱신 |
| **P4** | Habits 탭 + CheckLog + 반복 | 습관 체크·반복 재생성 |
| **P5** | vercel 배포 + 실사이트 콘솔 0 + 다크·모바일 | chiu-dashboard.vercel.app 실접속 |

## 7. 범위 제외

- Task-manager의 Gmail/보안메일 수집·AI 분류 파이프라인 이식 (chiu-dashboard엔 이미 Gmail read 위젯 존재 → 별도 사이클)
- Notion 양방향 실시간 동기(웹훅) — 폴링/새로고침으로 충분

---

## 구현 로그

### P0 완료 (2026-07-19) — 새 Notion DB 6개 + 예시 1행씩
부모 페이지: **Chiu-Dashboard** (`394653ed-f64e-8009-8ba8-ff7ed32e0294`). 기존 DB는 삭제하지 않음(사용자가 Notion에서 직접 정리).

| DB | database_id | data_source_id | 예시 행 |
|---|---|---|---|
| Lists | 2d234d40-e575-4a08-b26a-37777bb2daf3 | f646f9d3-8055-42bb-8be5-02bba9bcf2d2 | 세종TP(업무/blue) |
| Tasks | 63d27f76-2a8d-4eae-b45f-44376e021279 | 90b659a5-ffcd-4801-acd8-d25d069c0840 | 중간보고서 초안 검토 |
| Habits | 720ce4ea-03a1-454f-9685-607fe5112bd9 | 052c0685-b3f3-4855-92e5-e07abe5022c4 | 아침 운동 |
| HabitCheckLog | 3f3da609-aa2e-4595-8b85-e11e05e45ee5 | 9fd2975e-e972-471a-a3cb-78945bb76373 | 아침 운동 2026-01-27 |
| Projects | de8c6bbc-cd92-4e86-89d5-8afe491c5f0a | e08d441d-e019-4bdb-9a68-124ac34b1365 | 세종 자율주행 테스트베드 |
| Papers | 05566a08-2514-4ddd-9a7b-6b07cf20ff94 | 1ec2b1f6-5fed-464b-b1fe-d4825008f1f3 | Scenario-to-Zone… |

`api/_utils.js`의 DB_IDS 교체 완료. Vercel NOTION_TOKEN이 6개 DB 전부 읽기 확인(200, 각 1행).

### P1 완료 (2026-07-19) — 읽기/쓰기 레이어 + Edit-Key
- `_utils.js`: `notionCreate/notionUpdate`, 속성 빌더 `P`/`buildProps`, `requireEditKey`, `readBody`, `nCheck`/`nRel` 추가.
- 쓰기 엔드포인트: `task-create.js`, `task-update.js`, `habit-check.js` (X-Edit-Key 검증).
- 읽기 엔드포인트 새 스키마로 교체/신설: `tasks.js`, `lists.js`, `habits.js`, `habit-log.js`, `projects.js`, `papers.js`.
- `EDIT_KEY`는 `.env.local`에 저장(커밋 금지). **Vercel 환경변수에도 EDIT_KEY 추가 필요(P5).**
- 검증: 실제 Notion에 생성→수정(Done/우선순위/태그)→조회 확인→archived 정리까지 통과. 읽기 6종 예시행 정상 반환.

### 남은 작업
- **P2** 프런트: Quick Add 바 + Tasks 탭(리스트/칸반) + 태그. index.html(1849줄) 통합, 기존 Tasks 탭 렌더가 구 스키마라 교체 필요.
- **P3** Calendar 탭 주간 그리드 + 드래그 타임블로킹(StartTime/EndTime 갱신).
- **P4** Habits 탭 + CheckLog + 반복.
- **P5** vercel 배포 + EDIT_KEY 환경변수 + 실사이트 검증. (참고: Overview·Projects·Papers·Planner 탭 렌더도 새 스키마로 맞춰야 함 — daily_plan 제거됨.)

### P2 완료 (2026-07-19) — Quick Add + Tasks 탭(리스트/칸반) + 태그
- index.html: nav 아래 전역 **Quick Add 바** + TickTick 스타일(`#tt-style`). Tasks 탭을 리스트/칸반 토글 + 리스트 칩 구조로 교체.
- JS: `loadTasks/renderTaskList/taskFilter` 오버라이드 + 신규 `ttParseQuickAdd`(자연어 `@리스트 #태그 !우선순위 내일 15시 매주`), `ttSubmitQuickAdd`, `ttRenderKanban`(태그별 컬럼·드래그로 태그 이동), `ttToggleDone`(+반복 재생성 `ttSpawnRecurrence`), `ttWrite`(X-Edit-Key, 401 시 프롬프트).
- **검증(로컬 devserver + 인앱 브라우저)**: 예시 태스크 리스트/칸반 렌더 OK → Quick Add로 "@세종TP #회의 !높음 내일 10시" 파싱·생성→Notion 반영·재조회 OK → 완료 토글 done=true 영속 OK → 콘솔 오류 0. 테스트 태스크는 archive 정리.

### 남은 작업 (P3~P5)
- **P3** Calendar 탭 주간 그리드 + 드래그 타임블로킹 (StartTime/EndTime 갱신).
- **P4** Habits 탭 + CheckLog + 반복 UI.
- **P5** vercel 배포 + **Vercel 환경변수 EDIT_KEY 추가** + 실사이트 검증.
- ⚠️ **Projects·Papers 탭 렌더 갱신 필요**: 엔드포인트는 새 스키마로 교체했으나 index.html의 `renderProjects`(lead/members/blockers)·`renderPapers`(구 논문 필드)가 옛 필드 참조 → 배포 전 정리 필요. Planner 탭은 daily_plan 제거로 빈 상태(P3에서 흡수).

### P3~P5 완료 (2026-07-19)
- **P3 Calendar**: Calendar 탭을 주간 타임그리드로 교체. `/api/notion/read?kind=tasks`(시간블록) + `/api/google/calendar-range`(구글 이벤트)를 함께 렌더. 우측 "할 일 정렬" 패널 → 드래그로 30분 스냅 배치(task-update로 DueDate/StartTime/EndTime). 검증: 태스크 블록 표시·드롭→Notion 반영 확인.
- **P4 Habits**: nav+mobile에 Habits 탭 추가. 주간 체크 그리드, 체크→`habit-check`(CheckLog upsert), 연속(streak) 계산. 태스크 반복은 P2 `ttSpawnRecurrence`가 완료 시 다음 회차 생성. 검증: 체크→CheckLog done=true·streak 1 확인.
- **Projects·Papers 렌더 재작성**: 새 스키마용 `renderProjects`(진행률 0-100 그대로)·`renderPapers`(stage 그룹 준비/심사/게재/리젝) 오버라이드. 검증 완료.
- **엔드포인트 통합(Hobby 12함수 제한)**: notion 10개 → `read.js`(?kind=)·`write.js`(action=) 2개. 총 함수 7개. 프런트 fetch 경로 전부 갱신.
- **P5 배포**: Vercel 프로덕션 배포 완료. env `EDIT_KEY` 추가(Sensitive). 라이브 검증: read 정상, write는 Edit-Key 없이 401, 구글 연동 source:google, 콘솔 오류 0.

### 사용 메모
- 라이브: https://chiu-dashboard.vercel.app — Quick Add/체크/드래그 등 **쓰기 최초 1회 EDIT_KEY 입력**(프롬프트). 값은 `.env.local`의 `EDIT_KEY`.
- 데이터는 전부 Notion 6개 DB(각 예시 1행). 편집은 Notion에서.
- 알려진 선행 이슈(이번 작업 무관): Overview·Agents·Planner 탭은 옛 파이썬 백엔드(`/api/tasks`·`/api/agents`·`/api/logs`)를 호출해 비어 있음. 필요 시 별도 정리.

### 추가 수정 (2026-07-19)
- **Agents 탭 제거**: nav·모바일탭·마크업(`#tab-agents`)·라우팅 허용목록·loadTabData case 삭제. (loadAgents 등 함수는 미사용 dead code로 잔존, 무해)
- **캘린더 종료시간 드래그**: 시간블록 하단에 리사이즈 핸들(`.cal-resize`) 추가. 드래그로 EndTime 30분 스냅 조절 → `write?action=task-update`로 Notion 반영. 검증: 10:00–10:30 블록을 12:00까지 드래그→Notion end=12:00 확인. 재배포 완료(라이브 반영).

### Overview 전면 연동 (2026-07-19)
- Overview 탭을 옛 파이썬 백엔드(`/api/tasks`·`/api/agents`·`/api/logs`) 대신 **새 Notion + 구글 데이터**로 재작성(loadOverview/loadCommonData/updateStats/updateStatusPills 오버라이드).
- 헤더 통계: 오늘 할 일 / 이번 주 / 완료 / 습관 오늘(n/총), 펜던트 pill: 미완료·오늘·습관.
- 6개 위젯: ①Today's Schedule = 구글 이벤트 + 시간블록 Notion 태스크 병합 ②Upcoming Deadlines = 태스크(≤7일)+논문 마감 ③Gmail 미읽음 ④Recent Completions = 완료 태스크 ⑤Tomorrow Preview ⑥Today's Routine = 오늘 습관 체크상태.
- 검증: 로컬 테스트 데이터로 6위젯·통계 채워짐 확인 → 라이브 배포 후 사용자 실데이터("카페 어디갈지?" 태스크·논문·습관) 정상 표시, 콘솔 오류 0.

### Planner 탭 재구성 (2026-07-19)
- Planner(daily) 탭을 폐기된 daily_plan 대신 **Notion 태스크 + 구글 이벤트**로 재구성(loadDaily 오버라이드, 기존 timeline-grid 재사용).
- Today's Focus = 해당 날짜 미완료 태스크(우선순위순), 타임라인 = 시간블록 태스크 + 구글 이벤트(📅), Yesterday/Tomorrow = 전일/익일 태스크, Memo = localStorage 유지. Yesterday/Today/Tomorrow 네비 동작.
- 검증: 라이브에서 사용자 실태스크 "카페 어디갈지? 13:00-13:30" 타임블록·Focus 표시, 콘솔 오류 0.

**최종 상태: 모든 탭(Overview·Calendar·Tasks·Projects·Papers·Habits·Planner)이 새 Notion 6개 DB + 구글과 연동됨. Agents 탭 제거. 라이브 배포 완료.**

### 전면 읽기/쓰기 + Planner 드래그 (2026-07-19)
- **범용 편집**: `write.js`에 스키마 기반 `create`/`update`/`archive` 액션 추가(tasks·projects·papers·habits·lists 공용), `_utils.notionArchive`.
- **편집 모달(프런트)**: 엔티티별 필드 설정(EDIT_CFG) + 공용 모달. 진입점 — 할 일 행/칸반 카드 클릭, 프로젝트·논문 카드 클릭, 습관 이름 클릭, 리스트 칩 더블클릭. 각 탭 "+ 추가" 버튼(프로젝트·논문·습관·리스트). 저장→create/update, 삭제→archive, 저장 후 현재 탭 리로드.
- **Planner 드래그/리사이즈**: renderPlannerTimeline을 절대배치 오버레이로 재작성, 태스크 블록 드래그로 시작시간 이동 + 하단 핸들로 종료시간 조절(30분 스냅)→task-update.
- 검증: 프로젝트 편집(진행률·상태) 저장→Notion, 논문 생성→삭제(archive), Planner "카페 어디갈지?" 블록 드래그 이동 15:00→Notion 확인(원복). 라이브 배포 후 편집 모달·추가버튼 동작, 쓰기 401 게이트, 콘솔 0.

**최종: 대시보드의 모든 엔티티(할 일·프로젝트·논문·습관·리스트)가 UI에서 추가·수정·삭제 가능. 시간블록은 Calendar·Planner 양쪽에서 드래그/리사이즈. 전부 Notion에 실시간 반영.**
