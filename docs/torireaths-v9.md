# 토리레쓰 v9 — 스레드 계정 1클릭 연결 & 자동 발행

작업일: 2026-12-06

## 왜
4단계 화면에 "발행하기 버튼이 없다"는 지적에서 시작해, Meta에 `ToriReaths` 앱을 만들고 Threads 테스터 3계정(`@pikaboo._.777`, `@sunchips.yummy`, `@heyheyhey___ho`)을 등록해 두었다. 그런데 원격 브라우저에서는 스레드 OAuth 로그인이 reCAPTCHA·보안 확인으로 계속 튕겼기 때문에, **아이폰 사파리에서 버튼 한 번 → 허용 → 돌아오면 끝**인 흐름으로 만든다.

## 구조 한눈에

```
아이폰 사파리 토리레쓰  ──[🔗 Threads 연결하기]──▶ threads.net/oauth/authorize
        │                                        (client_id 902729716232754, scope 3종, state=계정 id)
        │◀──────── redirect_uri ?code=…&state=… ─────────┘
        │  (URL은 history.replaceState로 즉시 정리)
        ▼
  중계 서버(Apps Script)  exchangeCode(code) → graph /oauth/access_token → /access_token(th_exchange_token) → /me
        │  → 60일 토큰 + user_id + username 을 스크립트 속성에 저장하고 앱에 돌려줌
        ▼
  토리레쓰 계정 카드: 연결됨 · @아이디 / 만료 2027-02-04

  보관함 카드 [⚡ 바로 올리기]  → 중계 서버 publishNow  → /threads(TEXT) → /threads_publish → (첫 댓글은 reply_to_id로)
  보관함 카드 [📤 서버 예약]    → 중계 서버 schedulePublish → 1분 트리거 pumpSchedule 이 시각에 발행
```

## 프론트엔드 (index.html)

- **설정 → 🔗 스레드 자동 발행 (v9) 카드** — 스레드 중계 주소·토큰, `저장하기` / `연결 확인`(ping) / `중계 지우기`. 주소를 비우면 쿠팡 **링크 중계 주소**를 그대로 쓰므로, 한 Apps Script 배포로 링크·스레드 둘 다 처리된다.
- **계정 관리 카드** — 계정마다 연결 블록. `미연결`이면 **🔗 Threads 연결하기**, 연결되면 `연결됨 · @아이디` 배지 + `만료 2027-02-04` + **🔄 토큰 갱신** · **🔗 다시 연결** · **연결 해제**. 연결된 스레드 아이디가 카드 핸들과 다르면 경고.
- **연결 주소**: `https://www.threads.net/oauth/authorize?client_id=902729716232754&redirect_uri=https%3A%2F%2Fsunchip77777-hash.github.io%2Ftorireaths%2F&scope=threads_basic%2Cthreads_content_publish%2Cthreads_manage_replies&response_type=code&state=<계정 id>`.
- **콜백 처리**: 페이지 로드 시 `?code=&state=`(또는 `?error=`)를 읽어 ① 주소창을 `history.replaceState`로 정리 ② 중계 서버가 있으면 `exchangeCode`로 코드 교환 → 해당 계정에 저장 + `연결 완료!` 토스트 ③ 중계 서버가 없으면 "코드는 받았지만 바꿔 줄 서버가 없다" 안내 모달 + 설정 화면 열기 ④ `access_denied`면 취소 안내. 코드의 `#_` 꼬리는 제거한다.
- **보관함 카드** — 연결된 계정 글에 **⚡ 바로 올리기**, 예약 대기 글이면 **📤 서버 예약**, 예약되면 `📤 서버 예약 20:00` 배지, 실패하면 `⚠️ 서버 발행 실패`, 발행되면 **스레드에서 보기 ↗** 링크. 상단에 **🔄 발행 상태**(queueStatus) 버튼.
- **안전장치**
  - 바로 올리기는 **사용자가 버튼을 누르고 확인창에서 한 번 더 확인**해야 나간다(공개 게시).
  - 500자 제한(이모지는 UTF-8 바이트) 사전 검사, 빈 본문 차단.
  - 사진은 자동 발행에 못 들어간다는 것을 확인창에 명시(스레드가 공개 URL에서 미디어를 받아야 함).
  - 글 삭제·시간 다시 잡기(`applySeqSheet`) 때 그 글의 **서버 예약을 자동 취소**한다.
- **토큰은 중계 서버가 원본** — 사파리와 홈화면 앱은 localStorage가 분리돼 있어, 계정 관리 화면을 열 때 `listTokens`로 서버 토큰을 카드에 반영한다. 앱에는 표시용 정보와(교환 시 받은) 사본만 남는다.
- **회귀 없음**: v6.1 쿠팡 중계(GET 3초 → POST text/plain), v7 순차 발행·오늘 큐, v8 보관함 선택·시간 잡기·.ics는 그대로. 보관함 카드 버튼 줄에 v9 버튼만 덧붙였다.

## 중계 서버 (Apps Script)

- 공개 사본: `docs/threads-relay/Code.gs` (시크릿 없음, 스크립트 속성에서 읽음) + `docs/threads-relay/README.md`(설치 안내, 앱의 '설치 안내' 링크 대상)
- 비공개 사본(앱 ID·시크릿 포함, 저장소 밖): `/workspace/docs/torireaths-apps-script-private.gs` — 공개 사본에서 `PRIVATE_DEFAULTS` 한 줄만 채운 것.
- 액션: `ping` / `exchangeCode` / `refreshToken` / `listTokens` / `forgetToken` / `publishNow` / `schedulePublish` / `cancelJob` / `queueStatus` / `pump` / `installTrigger` / `coupang` (+ action 없는 예전 쿠팡 호출).
- 토큰: `exchangeCode`는 `POST /oauth/access_token(client_id·client_secret·grant_type=authorization_code·redirect_uri·code)` → `GET /access_token?grant_type=th_exchange_token&client_secret=…` → `GET /v1.0/me?fields=id,username`. 60일(`expires_in` 5,183,944초) 토큰을 `tok:<username>` 속성에 저장. 만료 7일 전부터 `ensureToken_`이 `GET /refresh_access_token?grant_type=th_refresh_token`로 자동 연장.
- 발행: `POST /v1.0/{user-id}/threads?media_type=TEXT&text=…` → `POST /v1.0/{user-id}/threads_publish?creation_id=…`(실패 시 4초 간격 3회 재시도). 첫 댓글은 같은 컨테이너 API에 `reply_to_id=<본문 글 id>`로 만들어 발행.
- 예약: 잡 1건 = 속성 1개(`job:<id>`) + 인덱스 `jobs`. `schedulePublish`는 본문 잡과 (댓글 시각이 뒤면) 댓글 잡을 따로 만들고, `pumpSchedule`이 도래한 잡만 처리(최대 20건/회). 1분 트리거는 편집기에서 `setup()` 실행으로 설치.
- 보안: 모든 요청에 `PROXY_TOKEN` 검사. 응답에 시크릿·토큰 값은 `listTokens`에서 빼고 내보내지 않는다(교환 직후 1회만 돌려줌).

## 검증

| 시험 | 방법 | 결과 |
| --- | --- | --- |
| 기존 회귀 | `python3 test/run.py tests.js` (v5~v7) | 43개 ALL PASS |
| v8 회귀 | `python3 test/run.py tests-v8.js` | 91개 ALL PASS |
| v9 프론트 | `python3 test/run.py tests-v9.js` | 연결 주소·콜백 파싱(`#_`·`+`)·state→계정·글자 수(이모지 4바이트)·만료 배지·중계 주소 폴백·설정/계정/보관함 버튼·가드·오류 문구 등 **69개 ALL PASS** |
| 중계 서버 | `python3 test/relay_run.py` (quickjs + Apps Script 전역 스텁) | 토큰 검사, 코드 교환 POST 파라미터, 60일 교환, 토큰 속성 저장(시크릿 미저장), 500자·이모지, 본문+댓글 발행 URL, 3회 재시도, 예약 2잡→pump→done, 취소, 목록·해제, 트리거 중복, 쿠팡 레거시, doGet **50개 ALL PASS** |
| 비공개 사본 | `python3 test/relay_run.py /workspace/docs/torireaths-apps-script-private.gs` | 같은 50개 ALL PASS |
| 시크릿 유출 | `grep -rl 2453e4ff… /workspace/torireaths` | **0건** (index.html·Code.gs·README·docs 모두 없음) |
| 라이브 | `?code=…` 콜백을 httpbin 응답으로 흉내 내 실제 fetch·파싱·저장·발행 버튼 확인 | 아래 '라이브 확인' 참고 |

## 라이브 확인 (배포 후, 실제 페이지에서 누른 결과)

중계 서버를 아직 배포하지 않은 상태라, v6.1과 같은 방법으로 **중계 주소 자리에 `https://httpbin.org/base64/<가짜 JSON>`** 을 넣어 앱의 실제 fetch·파싱·저장·렌더링 경로를 돌렸다(응답 주입·fetch 가로채기 없음). 라이브 `https://sunchip77777-hash.github.io/torireaths/?v=9b`.

| 누른 것 | 결과 |
| --- | --- |
| 설정에 주소·토큰 저장 | `스레드 중계 설정을 저장했어요` 토스트, 배지 `중계 연결됨`, 토큰 `tk••••••` 마스킹 |
| `연결 확인` | 모달: 서비스 `torireaths-relay` · 버전 `9` · Threads 앱 ID `있음` · 앱 시크릿 `있음` · 보관 토큰 `1개` |
| `?code=TESTCODE&state=%40test_living_pick` 열기 | 주소창이 `/torireaths/`로 정리됨, `연결 완료! @test_living_pick 계정으로 자동 발행할 수 있어요`, 계정 카드 `연결됨 · @test_living_pick` + `만료 2027-02-04` + 토큰 갱신·다시 연결·연결 해제 버튼 |
| `⚡ 바로 올리기` | 확인창(`@test_living_pick 계정으로 지금 스레드에 올릴까요? … → 첫 댓글도 같이 올라가요 (90자)`) → `발행 완료` 배지 + `스레드에서 보기 ↗` 링크 |
| `📤 서버 예약`(지난 시각 글) | `이미 지난 시각이에요 · 시간을 다시 잡아 주세요` — 과거 예약 차단 |
| `⏱ 다시 잡기`로 20:20 → `📤 서버 예약` | `20:20 서버 예약 완료 · 앱을 닫아도 발행돼요`, 카드가 `📤 서버 예약 20:20` 배지로 바뀜 |
| `🔄 발행 상태` | 응답에 발행 잡이 없을 때 `새로 바뀐 발행이 없어요` (오류 없음) |
| 중계 응답에 필수 값이 빠진 경우 | `발행 응답이 비어 있어요` 모달 — 발행 성공으로 오인하지 않음 |

## 남은 것 / 히갱 님이 할 일

1. **Apps Script 배포** — `docs/threads-relay/README.md` 순서대로(토리에게 받은 비공개 사본을 쓰면 앱 ID·시크릿 입력 생략). `PROXY_TOKEN`은 꼭 넣기.
2. **토리레쓰 설정에 주소·토큰 저장 → 연결 확인(ping)**
3. **아이폰 사파리에서 계정 3개 각각 [🔗 Threads 연결하기] → 허용** (그 계정으로 로그인된 상태에서)
4. **예약 발행을 쓰려면 Apps Script에서 `setup()` 한 번 실행**(1분 트리거)

## 제약

- 사진·영상 자동 발행은 없음(공개 URL 필요). 텍스트 본문 + 첫 댓글까지.
- 앱이 개발 모드인 동안은 Threads 테스터로 등록·수락한 계정만 발행 가능.
- `threads_manage_replies` 권한은 답글 관리용으로 함께 요청하지만, 지금 코드는 본문·첫 댓글 발행에만 쓴다.
- 토큰은 사용자의 Apps Script 속성에 있으므로, 스크립트를 지우거나 속성을 지우면 다시 연결해야 한다.
