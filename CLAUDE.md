# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 개요

단일 파일(`index.html`, 약 7,000줄) 상식 퀴즈 게임 웹앱. 외부 라이브러리 없이 Vanilla HTML/CSS/JS만 사용.

백업 파일 명명 규칙: `index.backup.YYYYMMDD.html` (예: `index.backup.20260704.html`)
선생님 모드 출력 파일: `teacher-report-YYYYMMDD.html` (프로젝트 루트에 생성)

## 개발 및 실행

빌드 도구 없음. 브라우저에서 직접 열거나 로컬 서버로 실행.

```bash
# MCP 브라우저 도구 사용 시 (file:// 접근 불가) — 로컬 서버 필요
# .claude/settings.local.json에 사전 허가된 포트: 8765
python -m http.server 8765
# → http://localhost:8765 에서 확인

# 8080도 사용 가능하나 권한 승인 필요
# python -m http.server 8080
```

## 테스트 (Playwright)

```bash
npm install                 # @playwright/test 설치 (최초 1회)
npx playwright test         # 전체 스위트 실행
npx playwright test tests/ai-generated/04-quiz-standard.spec.ts   # 단일 파일 실행
npx playwright test -g "TC-12"                                    # 이름/TC 번호로 필터
npm run test:headed         # 헤드풀 모드
npm run test:ui             # Playwright UI 모드
```

- `playwright.config.ts`: `webServer`가 `python -m http.server 8765`를 자동 기동(`reuseExistingServer: true`) — 별도 서버 실행 불필요. `baseURL`은 `http://localhost:8765`, 뷰포트는 모바일 크기(390×844) 고정.
- 테스트 스위트 2벌 공존:
  - `tests/quiz.spec.ts` — 초기 작성된 단일 파일 스위트(10 TC)
  - `tests/ai-generated/`(`01-home-screen.spec.ts` ~ `12-preschool-play.spec.ts`, 총 108 TC) — `specs/quiz-app-test-plan.md` 테스트 계획서를 기반으로 화면별로 분리 생성된 스위트. 신규 테스트는 이쪽에 추가. 계획서 10번 섹션(데이터 지속성)은 별도 파일 없이 `09-dashboard-and-storage.spec.ts`에 합쳐져 있어 `10-*` 파일이 없음. 테스트 이름은 `TC-NN: ...` 형식.
- `tests/seed.spec.ts`: 테스트 계획서의 각 섹션이 `**Seed:**`로 참조하는 시드 테스트(홈 화면 로드 + localStorage 3종 키 삭제). 다른 spec 실행 전에 자동 실행되는 것이 아니므로, 격리는 각 spec의 `test.beforeEach`에서 `localStorage.removeItem('quiz_game_history' | 'quiz_player_stats' | 'quiz_leaderboard')` 3종을 반복해 확보함 — 새 spec도 동일 패턴 적용. `testDir: './tests'`라 전체 실행 시 seed도 1개 테스트로 함께 실행됨.
- `.mcp.json`이 `playwright-test` MCP 서버(`npx playwright run-test-mcp-server`)를 등록 — `.claude/agents/`에 정의된 `playwright-test-planner`/`playwright-test-generator`/`playwright-test-healer` 에이전트가 이 서버를 통해 계획 수립·테스트 생성·실패 테스트 수정을 수행.
- `playwright-report/`, `test-results/`, `test-report-*.html`, `teacher-report-*.html`, `index.backup.*.html`은 생성물로 `.gitignore` 대상.
- TTS 테스트는 실제 음성 대신 `page.addInitScript`로 `window.speechSynthesis`를 모킹해 발화 텍스트를 기록하고 `onend`를 테스트가 직접 발생시킴 (`06-quiz-preschool.spec.ts`의 'TTS 음성 안내' describe 참고). `gameState`는 최상위 `const`라 `window`에 없으므로 `page.evaluate` 안에서 `eval('gameState...')`로 접근.
- `specs/quiz-app-test-plan.md`: 화면별 TC 목록과 각 TC의 seed·steps·expect가 정의된 원본 테스트 계획서. 새 TC 추가 시 이 문서를 먼저 갱신.

## 아키텍처

### 화면 전환 방식
- 12개의 `<section class="screen">` 존재. `.visible` 클래스 유무로 표시/숨김 처리
- `showScreen(screenId)` → `clearInterval(timerInterval)` + `clearTimeout(playTimer)` + `stopSpeech()` → `.visible` 교체 → `init*()` 호출
- **timerInterval은 화면 전환·답안 제출 시 반드시 `clearInterval` 호출**

### 화면 목록 & 초기화 함수

| 화면 ID | 초기화 함수 | 역할 |
|---|---|---|
| `#home-screen` | `initHome()` | 정적 (퀴즈 시작 버튼) |
| `#profile-screen` | `initProfile()` | 연령 프로필 선택 (2×2 카드 그리드) |
| `#category-screen` | `initCategory()` | 모드·카테고리 선택 |
| `#quiz-screen` | `initQuiz()` | 문제 풀 선택 후 `renderQuestion(0)` |
| `#result-screen` | `initResult()` | 점수·등급·문항 분석 |
| `#ranking-screen` | `initRanking()` | 리더보드 (기간·모드 탭 필터) |
| `#dashboard-screen` | `initDashboard()` | 개인 통계 (게임 이력 기반) |
| `#memory-screen` | `initMemory()` | 놀이: 그림 짝 맞추기 (미취학·PC 전용) |
| `#whoami-screen` | `initWhoami()` | 놀이: 나는 누구일까요? (미취학·PC 전용) |
| `#listen-screen` | `initListen()` | 놀이: 듣고 찾기 (미취학·PC 전용) |
| `#sort-screen` | `initSort()` | 놀이: 끼리끼리 모으기 (미취학·PC 전용) |
| `#play-result-screen` | `showPlayResult()`가 직접 채움 | 놀이 결과 (별·최고 기록) |

### 전역 상태 (`gameState` 객체)

```js
{
  currentScreen,  // 현재 화면 id
  profile,        // 'preschool' | 'elementary' | 'middle' | 'general' | null
  category,       // 선택된 카테고리 id ('all' | 'history' | 'science' | 'geo' | 'general' | 'taekwondo' | 'totoro' | 'living' | 'dessert' | 'dinosaur' | 'vehicle' | 'body' | 'safety' | 'job' | 'weather' | 'pororo' | 'sea' | 'peterpan' | 'mermaid' | null)
  questions,      // 현재 게임 문제 배열 (셔플된 풀의 부분집합)
  currentIndex,   // 현재 문제 인덱스
  score,          // 누적 점수 (calculateScore() 합산)
  answers,        // [{ questionId, chosen, correct, breakdown }]
  playerName,     // 플레이어 이름
  mode,           // 'all' | 'category' | 'speed' | 'memory' | 'whoami' | 'listen' | 'sort' (뒤 4개는 놀이)
  combo,          // 현재 연속 정답 수
  maxCombo,       // 최대 콤보
  hintUsed,       // 현재 문제 힌트 사용 여부
  startTime,      // 현재 문제 시작 시각 (Date.now()) — 문제별 타이머용
  gameStartTime,  // 게임 전체 시작 시각 (Date.now()) — duration 계산용, initQuiz()에서 1회 설정
}
```

### 프로필 시스템

| 프로필 id | 대상 | 문제 풀 | 특이사항 |
|---|---|---|---|
| `preschool` | 미취학아동 (7세 이하) | PS-001~640 (640문제: 일반 상식 PS-001~020 all easy + 이웃집 토토로 PS-021~050·391~400 + 생물 PS-051~070·디저트 PS-071~090·공룡 PS-091~110·탈것 PS-111~130·우리 몸 PS-131~150·안전 PS-151~170·직업 PS-171~190·계절과 날씨 PS-191~210·뽀로로 PS-211~230·바다 생물 PS-231~250 각 easy 15·medium 5 + 과학 PS-251~262·지리 PS-263~280·일반상식 PS-281~290 — 기본 문제와 합쳐 카테고리별 20문제, easy 15·medium 5 + 피터팬 PS-291~310·인어공주 PS-311~330 각 easy 15·medium 5 + 확대분(easy 5·medium 15): 과학 PS-331~350·지리 PS-351~370·일반상식 PS-371~390·생물 PS-401~420·디저트 PS-421~440·공룡 PS-441~460·탈것 PS-461~480·우리 몸 PS-481~500·안전 PS-501~520·직업 PS-521~540·계절과 날씨 PS-541~560·뽀로로 PS-561~580·바다 생물 PS-581~600·피터팬 PS-601~620·인어공주 PS-621~640) | TTS 자동 재생, 보기 하이라이트, 보기 이미지, 문제 골라 내기·보기 섞기 |
| `elementary` | 초등학생 (8~13세) | EL-001~040 (40문제, 태권도 포함) | — |
| `middle` | 중학생 (13~15세) | MS-001~020 (20문제) | — |
| `general` | 일반/성인 | WH/SC/GE/GN (44문제, profile 필드 없음) | — |

`getQuestionPool()`: `gameState.profile` 읽어 필터 — `!q.profile` → general, `q.profile === p` → 해당 프로필

### 게임 모드

| 모드 id | 문제 수 | 문제 풀 |
|---|---|---|
| `all` | 전체 | 전체 문제 순서 셔플 |
| `category` | 카테고리 전체 | 선택한 카테고리의 basePool 필터 결과 (slice 없음) |
| `speed` | 20문제 | 전체 랜덤 셔플 + 15초 타이머 |

**미취학아동 출제 방식** (`initQuiz()`에서 preschool만 적용):
- 한 판 문제 수는 `PRESCHOOL_ROUND`(전체 도전 40 / 카테고리별 20 / 스피드 20). 풀이 더 크면 카드에 '40문제 중 20', '40문제 랜덤'으로 표시.
- `pickQuestions(pool, count)`: 안 푼 문제 → 푼 지 오래된 문제 순으로 고르고, 모두 푼 뒤에는 최근 문제를 1/4 섞음. 푼 시각은 `handleAnswer()`의 `markSeen()`이 기록.
- `shuffleOptions(q)`: 보기·보기 이미지·정답 번호를 함께 섞은 **사본**을 반환 (`QUESTIONS` 원본은 그대로). 따라서 해설·힌트에 '1번 보기'처럼 위치를 적으면 안 됨.
- 16개 카테고리 모두 40문제. 새 카테고리는 20문제 이하면 전부 출제되고, 그보다 많으면 20문제씩 골라 냄.

### 미취학 놀이 (PC 전용)

- `PLAY_MODES`(짝 맞추기 `memory`, 나는 누구일까요? `whoami`, 듣고 찾기 `listen`, 끼리끼리 모으기 `sort`)는 미취학 프로필의 모드 카드에만 추가됨. `.play-card`·`#play-section`은 `min-width: 1024px`에서만 보이고(첫 줄 퀴즈 3개, 둘째 줄 놀이 4개. 세로 800px 이하는 아이콘 옆에 글자를 놓아 높이를 줄임), `startGame()`도 `isPcScreen()`으로 한 번 더 막음.
- 설정은 `playSetup`(theme·size·players·topic·level·sort)에 유지, `renderPlaySetup()`이 모드 선택 화면에 표시.
- 퀴즈 이력·통계·순위에 저장하지 않음. 최고 기록만 `savePlayBest()`로 `STORAGE_PLAY`에 저장(둘이 하는 짝 맞추기는 저장 안 함).
- 짝 맞추기: `memoryState`, `MEMORY_THEMES`(주제 4개 × 그림 8종), `MEMORY_SIZES`(8·12·16·24·32장). 24장·32장은 고른 주제의 8종을 모두 넣고 나머지는 다른 주제에서 채움. 뒷면 카드에는 그림을 DOM에 넣지 않음. 별: 시도 횟수가 짝 수의 2배 이하 3개, 3배 이하 2개, 그 외 1개.
- 짝을 맞히면 말 대신 `playMatchChime()`('딩동댕' 효과음, Web Audio로 생성·음원 파일 없음)만 재생. 시작·결과 안내 말에는 '짝'을 쓰지 않고 '같은 그림'으로 읽음 (Windows 음성 Heami에서 '작'처럼 들림). 화면 글자는 '짝' 그대로.
- 나는 누구일까요?: `whoState`, `WHO_TOPICS`(`[이름, 이미지, 힌트 4개]`, 어려운 힌트 → 쉬운 힌트). 보기 8개는 같은 주제에서 뽑음. 틀리면 다음 힌트가 자동으로 열리고, 힌트 1개 3별·2개 2별·3개 이상 1별. 마지막 힌트로는 반드시 하나로 정해져야 하고 힌트에 이름이 들어가면 안 됨. 첫 힌트는 '알에서 태어나요'처럼 여럿에 해당하는 말 대신, 후보가 2~3개로 좁혀지는 **한 문장**으로 쓰고 주제 안에서 겹치지 않게 함(사용자가 86개 전체를 검토해 확정).
- 듣고 찾기: `listenState`, `LISTEN_LEVELS`(찾을 수 1·2·3개, 어려움은 들은 차례대로, 문제별 그림 수 `rounds`). 그림은 `WHO_TOPICS`를 함께 쓰므로 **WHO_TOPICS에 새 대상을 넣을 때는 비슷한 그림이 있는지 보고 `LISTEN_CLASH`에 추가**(한 화면에 함께 안 나옴). 정답은 고른 주제에서만, 모자란 그림은 다른 주제로 채움. 찾기 전에는 이름을 DOM에 넣지 않고 '글자 보기' 버튼으로만 문장 표시. 시간제한 없음, 다시 듣기 무제한. 별: 틀린 횟수 1번 이하 3개, 5번 이하 2개, 그 외 1개.
- 끼리끼리 모으기: `sortState`, `SORT_LEVELS`(바구니 2·3·4개), `SORT_THEMES`(난이도별 주제 3개, 사용자가 표로 검토해 확정). 한 판에 바구니마다 4개(`SORT_PER_BASKET`). 틀리면 그 바구니를 잠그고 정답 바구니의 `tip`을 '{이름}은/는 {tip}'으로 들려줌 — `tip`은 그 바구니의 모든 그림에 맞아야 하고 바구니 이름을 넣지 않음. **두 바구니에 어울릴 수 있는 그림(거북·토마토 등)은 넣지 않음**. 기록 키 `sort-{주제 id}`. 별: 틀린 횟수가 그림 수의 1/8 이하 3개, 40% 이하 2개, 그 외 1개.
- **카드 그림은 저작권 때문에 모두 새로 그린 SVG**: 토토로·뽀로로는 캐릭터를 그리지 않고 소재(도토리·눈사람 등)만, 피터팬·인어공주는 원작 동화를 바탕으로 디즈니와 다른 모습(나뭇잎 옷, 금발·청록 꼬리)으로 그림. 새 그림도 이 원칙을 지키고, 사용자에게 먼저 보여 확인받을 것.

### 점수 계산 (`calculateScore`)

시그니처: `calculateScore(isCorrect, difficulty, timeSpent, hintUsed, currentCombo)`

- 기본 10점 + 난이도 배수(easy×1 / medium×1.5 / hard×2)
- 보너스: 빠른 응답(10초 미만 +3), 힌트 미사용(+2), 콤보(3번째→+2, 5번째→+5, 10번째→+20)
- `calcGrade(score, total)`: 40문제 기준 환산(`score × 40/total`) 후 S/A/B/C/D 등급 판정

### 주요 전역 상수

파일 내 선언 순서: `SCORE_CONFIG` → `QUESTIONS` → `PROFILES`/`MODES`/`CATEGORIES` → `PREFIXES` → `GRADE_TABLE` → `STORAGE_*`

| 상수 | 설명 |
|---|---|
| `QUESTIONS` | 문제 배열 총 744개 (일반 44 + preschool 640 + elementary 40 + middle 20) |
| `PREFIXES` | 선택지 접두어 배열 `['①','②','③','④']` |
| `PROFILES` | 프로필 메타데이터 (4개) |
| `CATEGORIES` | 카테고리 메타데이터 (18개: history·science·geo·general·taekwondo·totoro·living·dessert·dinosaur·vehicle·body·safety·job·weather·pororo·sea·peterpan·mermaid) |
| `MODES` | 게임 모드 메타데이터 (3개) |
| `SCORE_CONFIG` | 점수 계산 파라미터 |
| `GRADE_TABLE` | 등급 기준표 (40문제 환산 기준: S≥600, A≥400, B≥250, C≥100, D<100) |
| `timerInterval` | 스피드 모드 타이머 핸들 (전역 `let`) |

### localStorage 구조

5개의 키로 분리 관리. **`quizRanking`(구 키)는 마이그레이션 IIFE로 자동 변환 후 삭제됨.**

| 상수 | 키 | 내용 | 상한 |
|---|---|---|---|
| `STORAGE_HISTORY` | `quiz_game_history` | 게임 이력 전체 | 100건 |
| `STORAGE_STATS` | `quiz_player_stats` | 플레이어 누적 통계 | 1개 객체 |
| `STORAGE_LEADERBOARD` | `quiz_leaderboard` | 점수 순위표 | 50건 |
| `STORAGE_SEEN` | `quiz_seen_questions` | 미취학 문제별 마지막으로 푼 시각 `{ id: ms }` | 문제 수만큼 |
| `STORAGE_PLAY` | `quiz_play_best` | 놀이 최고 기록 `{ 'memory-easy': { stars, value }, 'whoami-sea': … }` | 놀이 설정 수만큼 |

**저장 진입점** (2단계):
- 결과 화면 진입 시 `initResult()` → `buildGameData()` → `saveGameResult(gameData, '')`로 **이력·통계 자동 저장** (닉네임 등록과 무관). `lastSavedGameStart`(= `gameState.gameStartTime`)로 같은 판 중복 저장 방지.
- '등록' 버튼 → `registerScore()`는 저장해 둔 `currentGameData`로 `saveToLeaderboard()`만 호출하고 `gameState.playerName`을 설정(순위 화면 '내 최고기록' 카드에 사용). 닉네임이 비면 버튼 비활성.
`quiz_player_stats.categoryStats`는 기본값에 4개(history·science·geo·general)만 있고, 그 외 카테고리는 처음 플레이할 때 `??=`로 생성됨. 대시보드 '카테고리별 정답률'은 `CATEGORIES` 순서로 `games > 0`인 항목만 표시 — 새 카테고리는 `CATEGORIES` 등록만으로 반영됨.

**날짜**: 기록의 `date`(`YYYY-MM-DD`)와 '오늘' 필터는 `localDateStr()`(로컬 시간대 기준)로 생성. `toISOString()`은 UTC라 KST 00~09시에 전날로 기록되므로 날짜 문자열 생성에 쓰지 말 것.

**리더보드 조회**: `getLeaderboard({ period, mode })` — period: `'all'|'week'|'day'`, mode: `'all'|'speed'|'category'|null`. 저장은 최대 50건(`RANKING_MAX`)이지만 조회 결과는 항상 상위 10건으로 잘려 반환됨(`slice(0, 10)`).

**데이터 초기화**:
- `clearRanking()` — 리더보드만 삭제 (`STORAGE_LEADERBOARD`)
- `clearAllData()` — 이력·통계·리더보드·푼 문제·놀이 기록 전체 삭제 후 홈 화면 전환 (대시보드 화면에서만 노출)

### TTS (미취학아동 전용)

- Web Speech API (`SpeechSynthesisUtterance`) 사용. `_ttsVoice`는 IIFE 클로저 `let` 변수 (window에 노출 안 됨).
- `renderQuestion()` 끝에서 preschool이면 `stopSpeech()`로 이전 해설 읽기를 끊은 뒤 `setTimeout(readQuestionAloud, 450)` 예약.
- `readQuestionAloud()`: 문제 읽기 → 보기를 '일번, {보기}.' ~ '사번, {보기}.'로(`TTS_OPTION_NUMS` — '1번'으로 넘기면 TTS가 '한 번'으로 읽으므로 한글 표기) **onend 체이닝** 방식 순차 재생 (Chrome 큐 방식 onstart 불안정 이슈 회피).
- `showHint()`: 진행 중인 읽기를 끊고 '힌트예요. {힌트}'를 읽음 (`speakText()`가 내부에서 `stopSpeech()` 호출).
- `handleAnswer()` 끝: 300ms 후 정답이면 '정답이에요! {해설}', 오답이면 '아쉬워요. 정답은 {일번~사번}, {정답}이에요/예요. {해설}'을 읽음. 조사는 `copulaFor()`가 받침 유무로 결정. 이 예약도 `ttsStartTimer`를 공유해 다음 문제로 넘어가면 취소됨.
- 현재 읽는 보기에 `.tts-reading` 클래스 추가 → `.quiz-options .opt-btn.tts-reading` 선택자로 하이라이트 (특이성 확보 필수).
- `stopSpeech()`가 음성 취소 + 하이라이트 제거 + 자동 읽기 예약(`ttsStartTimer`, 450ms `setTimeout`) 취소를 담당. `showScreen()`과 `handleAnswer()`가 항상 호출 → 답 선택 후에는 남은 보기를 읽지 않음.

### 핵심 함수 목록 (퀴즈 흐름)

| 함수 | 역할 |
|---|---|
| `getQuestionPool()` | `gameState.profile`로 문제 풀 필터링 반환 |
| `renderQuestion(index)` | 문제 렌더링 — `clearInterval` 후 보기 버튼 생성, preschool이면 TTS 예약 |
| `handleAnswer(selectedIndex)` | 답안 처리 — 정오 판정·점수 계산·`gameState.answers` push |
| `calculateScore(...)` | 점수 산출 (정오·난이도·시간·힌트·콤보) |
| `calcGrade(score, total)` | 40문제 환산 후 S/A/B/C/D 등급 반환 |
| `registerScore()` | 결과 화면 '등록' → 리더보드에만 추가 (이력·통계는 `initResult()`에서 자동 저장) |
| `escHtml(str)` | XSS 방지용 HTML 이스케이프 — 동적 렌더링 시 반드시 사용 |

### CSS 규칙

- 모든 색상은 `:root`의 CSS Variables 사용 (`--color-primary`, `--color-accent` 등)
- 반응형 기준점: `max-width: 480px`
- PC 배치(`min-width: 1024px`, 모든 프로필): 카테고리 화면은 최대 두 줄, 14개까지는 한 줄에 7개(`--cat-cols`, `initCategory()`가 카드 수로 설정), 퀴즈 화면은 왼쪽 문제·힌트·해설 / 오른쪽 보기 2단 grid로 스크롤 없이 한 화면에 표시 (TC-91·TC-92). 세로 700px 이하는 여백만 추가로 줄임
- 미취학 카테고리는 16개(8개씩 2줄). 15개 이상이면 열 수가 자동으로 늘어 두 줄을 유지하는데, 17개 이상이면 9열이 되어 폭 1024px에서 카테고리 이름이 잘릴 수 있으므로 다시 확인. `#quiz-screen`의 `display: grid`는 반드시 `.visible`에 지정 (아니면 숨겨진 화면이 노출됨)
- 폰트: `Noto Sans KR` (Google Fonts CDN)
- 애니메이션 바차트: `data-target` 속성 + double `requestAnimationFrame` 패턴 사용

## 커스텀 슬래시 명령어 (`.claude/commands/`)

| 명령어 | 기능 | 주요 인수 |
|---|---|---|
| `/quiz-add` | QUESTIONS에 문제 1개 추가 (5단계 자동화) | `[카테고리] [난이도]` |
| `/quiz-range` | 순번 범위별 문제 검토 (난이도·정답 분포) | `[start] [end]` |
| `/quiz-validate` | 최상급·절대 표현 포함 문제 기준 검증 | `[카테고리]` |
| `/quiz-check` | 전체 정답 사실 검증 (확신도 HIGH/MEDIUM/LOW) | `[카테고리]` |
| `/quiz-stats` | 전체 통계 분석 (난이도·정답 분포·ID 체계) | `[카테고리]` |
| `/quiz-leaderboard` | localStorage 리더보드 출력 | `[기간] [모드]` |
| `/quiz-daily` | 일일 유지보수 루틴 (7단계, 백업 자동 생성) | `[난이도]` |
| `/teacher-mode` | 학급 전체 현황·순위·분석 종합 보고서 (MCP 브라우저 필요) | `[학생명]` |
| `/teacher-overview` | localStorage에서 학급 전체 플레이 현황 요약 | — |
| `/teacher-ranking` | 학생별 성적 순위표 출력 | `[모드]` |
| `/teacher-analysis` | 카테고리·모드별 성취 분석 | — |
| `/teacher-student` | 특정 학생 상세 성적 조회 | `학생명` (필수) |

## 퀴즈 문제 작성 가이드라인

문제 추가·수정 시 확인 사항(4항목 검증 체크리스트)은 `.claude/commands/quiz-add.md`의 "Step 3 — 검증" 참고.

문제 객체 형식:

```js
{
  id: 'XX-NNN',          // 일반: WH/SC/GE/GN + 3자리 번호 / 프로필: PS/EL/MS + 3자리 번호
  profile: '...',        // 프로필 문제만 명시 ('preschool'|'elementary'|'middle'). 일반 문제는 생략.
  category: '...',       // 'history' | 'science' | 'geo' | 'general' | 'taekwondo' | 'totoro' | 'living' | 'dessert' | 'dinosaur' | 'vehicle' | 'body' | 'safety' | 'job' | 'weather' | 'pororo' | 'sea' | 'peterpan' | 'mermaid'
  difficulty: '...',     // 'easy' | 'medium' | 'hard'
  question: '...',
  options: ['...', '...', '...', '...'],  // 반드시 4개
  optionImages: ['...', '...', '...', '...'],  // preschool 문제만, 반드시 4개 (아래 '보기 이미지' 참고)
  answer: N,             // 0-based index (0~3)
  hint: '...',           // 정답을 직접 노출하지 않는 1~2문장
  explanation: '...',    // 정답 근거 + 오답 이유 포함 2~3문장
}
```

**보기 이미지 (preschool 전용)**: `optionImages[i]`가 `options[i]` 오른쪽에 표시됨 (`optionImageHtml()`, `aria-hidden`).
- `'#rrggbb'` → 색 동그라미(색깔 보기), 숫자 문자열(`'5'`) → 점 개수 그림(최대 12), `'svg:키'` → `OPTION_SVGS`의 SVG 그림, 그 외 → 이모지 (`'🐱🚌'`처럼 여러 개 가능)
- 보기 글자 내용만 그림으로 옮기고, 문제의 정답 대상을 그리지 않음 (예: '강아지는 어떻게 짖을까요?'의 소리 보기는 동물 대신 모두 🔊)
- **만화 친구들 16종**은 원작의 생김새를 쓰지 않은 자체 디자인 SVG를 퀴즈와 '나는 누구일까요?'에서 함께 사용 (`'svg:키'`): 토토로 `totoro` · 고양이버스 `catbus` · 메이 `mei` · 뽀로로 `pororo` · 크롱 `crong` · 루피 `loopy` · 에디 `eddy` · 포비 `poby` · 통통이 `tongtong` · 피터팬 `peter` · 팅커벨 `tink` · 후크 선장 `hook` · 에리얼 `ariel` · 세바스찬 `sebastian` · 우르술라 `ursula` · 플라운더 `flounder`. viewBox 240×240 정사각형이고 `<defs>`로 시작하며, `optionImageHtml()`이 그릴 때마다 그라데이션 id에 번호를 붙임(숨겨진 화면의 같은 id를 참조하면 색이 사라짐). 그림을 바꿀 때도 원작의 얼굴·옷차림을 따라 하지 않을 것
- **퀴즈에만 나오는 만화 친구 13명**도 같은 그림체의 자체 디자인 SVG 사용: 사츠키 `satsuki` · 칸타 `kanta` · 할머니 `granny` · 패티 `petty` · 해리 `harry` · 로디 `rody` · 웬디 `wendy` · 존 `john` · 마이클 `michael` · 스미 `smee` · 스커틀 `scuttle` · 에릭 왕자 `eric` · 트라이튼 왕 `triton`. 특징 소품(마이클의 곰 인형, 존의 모자 등)이 답의 단서가 되는 것은 사용자가 알고 승인함
- 그림이 없는 뽀로로 캐릭터는 일반 이모지로만 표시: 뽀뽀와 삐삐 👽. 캐릭터 설정은 출처로 확인된 것만 출제(확인에 쓴 공식 소개: EBS `home.ebs.co.kr/pororo/etc/1/cast`, 뽀로로파크. 포비 낚시 등 미확인 설정은 제외)
- 피터팬은 1953년, 인어공주는 1989년 디즈니 애니메이션 기준으로 출제. 실사판 설정은 섞지 않고, 출처로 확인된 내용만 출제
- 공룡 이름 보기는 이모지 대신 직접 그린 SVG 그림 15종(`OPTION_SVGS`: trex·triceratops·stegosaurus·brachiosaurus·ankylosaurus·velociraptor·pteranodon·mosasaurus·spinosaurus·parasaurolophus·pachycephalosaurus·compsognathus·maiasaura·iguanodon·diplodocus)을 `'svg:trex'` 형식으로 사용. 새 공룡을 보기에 넣으려면 `OPTION_SVGS`에 같은 스타일(viewBox 0 0 120 80, 오른쪽을 보는 옆모습, 외곽선 #3b3b3b 2px)로 그림을 먼저 추가
- 알맞은 이모지가 없는 11종은 직접 그린 SVG를 퀴즈와 '나는 누구일까요?'에서 함께 사용: 불가사리 `starfish` · 조개 `clam` · 해파리 `jellyfish` · 소라게 `hermitcrab` · 잠수함 `submarine` · 열기구 `hotairballoon` · 미용사 `hairdresser` · 집배원 `mailcarrier` · 어부 `fisherman` · 치과 의사 `dentist` · 수의사 `veterinarian`. 새 문제 보기에 이 이름이 나오면 이모지 대신 `'svg:키'`로 적을 것
- 전화번호 보기(119 등)는 숫자 문자열이 점 그림으로 그려지므로 키캡 이모지(`'1️⃣1️⃣9️⃣'`)로 적음
- 행동을 고르는 문제(안전)는 정답 보기만 길어 보이지 않게 보기 글자 길이를 비슷하게 맞춤
- 국기 이모지는 Windows에서 글자(KR 등)로 보이므로 사용하지 않음. 지리 문제의 나라·지역은 정해 둔 이모지로 통일: 대한민국 🐯 · 일본 🗾 · 미국 🗽 · 중국 🥟 · 프랑스 🥐 · 이집트 🐫 · 호주 🏄 · 서울 🏯 · 부산 🌉 · 대전 🚄 · 제주도 🌴 · 독도 🪨 · 이탈리아 🛵 · 네덜란드 🚲 · 몽골 🐎 · 영국 💂 · 아프리카 🥁
- Unicode 15 이모지(🩶 🩷 🪽 🪈 등)는 구형 기기에서 깨지므로 사용하지 않음

권장 난이도 비율: easy 30% / medium 50% / hard 20%  
권장 정답 번호 분포: 각 번호(1~4번) 40% 미만, 0% 없도록 유지  
현재 달성 현황: elementary(태권도 포함)·middle 각 번호 정확히 25%, preschool(640문제) 각 번호 25%

### 카테고리별 문제 현황

| 카테고리 | id | 프로필 | 문제 수 |
|---|---|---|---|
| 세계사 | `history` | general + elementary + middle | — |
| 과학 | `science` | general + elementary + middle | — |
| 지리 | `geo` | general + elementary + middle | — |
| 일반상식 | `general` | general + elementary + middle | — |
| 과학·지리·일반상식 (미취학) | `science`·`geo`·`general` | preschool (기본 PS-001~020 + 추가 PS-251~290·331~390) | 각 40문제 |
| 태권도 | `taekwondo` | **elementary 전용** (EL-021~040) | 20문제 |
| 이웃집 토토로 | `totoro` | **preschool 전용** (PS-021~050·391~400) | 40문제 |
| 생물 | `living` | **preschool 전용** (PS-051~070·401~420, 동물·곤충·식물) | 40문제 |
| 디저트 | `dessert` | **preschool 전용** (PS-071~090·421~440, 서양 디저트 + 한국 간식·떡·음료·재료, 상품명 미사용) | 40문제 |
| 공룡 | `dinosaur` | **preschool 전용** (PS-091~110·441~460, 확대분은 공룡 상식 10 + 공룡 이름 10, 익룡 프테라노돈·해양 파충류 모사사우루스 각 1 포함 — 해설에 '공룡은 아니에요' 안내) | 40문제 |
| 탈것 | `vehicle` | **preschool 전용** (PS-111~130·461~480, 일하는 차·기차·하늘·물·바퀴 두 개 탈것, 자동차 부품·길) | 40문제 |
| 우리 몸 | `body` | **preschool 전용** (PS-131~150·481~500, 감각·몸의 부분·눈물·땀·피 / medium: 심장·폐·뼈·뇌·근육) | 40문제 |
| 안전 | `safety` | **preschool 전용** (PS-151~170·501~520, 상황 → 올바른 행동 고르기: 교통·119/112·화재·지진·낯선 사람·물놀이·전기·약·응급처치. 행동 요령은 출처 확인 후 출제) | 40문제 |
| 직업 | `job` | **preschool 전용** (PS-171~190·521~540, 하는 일·도구·옷·장소로 직업 맞히기 — 이모지는 🧑‍⚕️ 같은 ZWJ 조합) | 40문제 |
| 계절과 날씨 | `weather` | **preschool 전용** (PS-191~210·541~560, 사계절·날씨 현상·계절 생활. 기본 문제의 무지개(PS-004)·눈(PS-008)과 겹치지 않게 출제) | 40문제 |
| 뽀로로 | `pororo` | **preschool 전용** (PS-211~230·561~580, 캐릭터 특징·동물·색·설정. 캐릭터 이미지는 자체 디자인 SVG) | 40문제 |
| 바다 생물 | `sea` | **preschool 전용** (PS-231~250·581~600, 생물 카테고리의 고래·문어 정답과 겹치지 않게 출제) | 40문제 |
| 피터팬 | `peterpan` | **preschool 전용** (PS-291~310·601~620, 1953년 디즈니 애니메이션) | 40문제 |
| 인어공주 | `mermaid` | **preschool 전용** (PS-311~330·621~640, 1989년 디즈니 애니메이션) | 40문제 |

`CATEGORIES`에 없는 카테고리 카드는 `initCategory()`에서 자동 숨김 (`count === 0` 조건). 새 카테고리 추가 시 반드시 `CATEGORIES`에 등록해야 결과 분석 화면(`renderAnalysis`)에서 표시됨.
