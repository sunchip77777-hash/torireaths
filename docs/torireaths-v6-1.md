# 토리레쓰 v6.1 — 쿠팡 링크 중계 서버(Apps Script) 연동

작업일: 2026-12-05
배포 커밋: `e739353` → `9d4c33e` → `bba0599` (main·gh-pages), 태그 `torireaths-v61`

## 왜 만들었나
v6에서 벤치마킹 원문 첫 답글의 쿠팡 상품 링크를 찾아 상품번호·상품명·썸네일까지는 자동으로 가져왔지만, **쿠팡 파트너스 Open API가 브라우저 요청을 CORS로 막아** 앱이 직접 내 단축 링크를 만들 수 없었다. 그래서 매번 사람이 파트너스에 들어가 링크를 발급해 붙여넣어야 했다.

이번 버전은 히갱 님 구글 계정에 **Apps Script 중계 서버**(`docs/coupang-link-proxy/Code.gs`)를 한 번 배포해 두면, 앱이 그 주소로 상품번호를 보내 **내 제휴 단축 링크**를 받아 오게 한다. 쿠팡 API 키(Access·Secret)는 Apps Script 속성에만 저장되고 토리레쓰 페이지·깃허브에는 들어가지 않는다.

## 무엇이 바뀌었나

### 1. 설정 화면 — '링크 중계 서버' 칸
`AI 키 · 백업` 화면의 쿠팡 카드 안, 기존 직접 API 키 칸 **위에** 초록 박스로 추가했다.
- **링크 중계 주소** (`setCoupangProxyUrl`) — Apps Script 배포 후 나온 `https://script.google.com/macros/s/..../exec`
- **중계 토큰** (`setCoupangProxyToken`) — Apps Script 스크립트 속성 `PROXY_TOKEN` 값. 저장 후에는 `tori••••••`처럼 마스킹되고, 다시 저장할 때 마스킹된 값을 그대로 두면 덮어쓰지 않는다.
- 주소가 `/exec`로 끝나지 않으면 저장 후 "주소가 /exec로 끝나는지 확인" 경고를 보여 준다.
- 설치 안내 링크: `docs/coupang-link-proxy/README.md`(앱에서는 GitHub `blob/main/...` 주소로 새 탭).
- 기존 Access Key / Secret Key / 서브ID 칸은 **지우지 않고** '직접 API 연결 — 중계 서버를 쓰면 필요 없어요'라는 제목 아래로 옮겼다.
- 버튼: `저장하기` / `중계 지우기`(중계 주소·토큰만 삭제) / `직접 키 삭제`(Access·Secret·서브ID만 삭제). 중계를 지워도 직접 키는 남고, 그 반대도 같다.
- localStorage `torireaths_v1`의 `coupang` 객체에 `proxyUrl`, `proxyToken` 두 필드가 추가됐다(기존 저장 데이터에는 없어도 `coupangCfg()`가 기본값으로 채운다).

### 2. 카드 상태 배지
쿠팡 카드 제목 옆에 `중계 연결됨`(민트) / `중계 미설정`(주황) 배지를 두어 한눈에 보이게 했다. 중계 박스 안에도 `✅ 중계 주소 저장됨 · 토큰 tori••••••` 상태 줄이 있다.

### 3. 발급 순서 (`⚡ 내 링크 자동 발급`)
`issueMyLinkForProduct(p)` 한 곳으로 모았다.
1. **중계 주소가 있으면** → `GET {주소}?token=..&productId=..&itemId=..` (3초 제한) → 3초 안에 못 받거나 실패하면 `POST {주소}` (`Content-Type: text/plain;charset=UTF-8`, body `{"token":..,"productId":..,"itemId":..}`)로 한 번 더.
2. **중계 주소가 없으면** → 기존처럼 쿠팡 API 직접 호출(CEA 서명, v6 그대로).
3. 둘 다 실패하면 기존 수동 발급 안내(파트너스 링크 생성 열기 + 상품명·번호 복사 + `토리에 링크 요청` 문구)가 열린다.

응답 규격은 `docs/coupang-link-proxy/Code.gs` 그대로다: `{ok:true, shortenUrl, landingUrl, productId, itemId}` 또는 `{ok:false, error}`.
- 성공: `shortenUrl`을 '내 제휴 링크' 칸(카드)과 `제휴 단축 링크` 칸(에디터)에 넣고, 배지를 `내 링크 ✓ 자동 발급(중계)`로 바꾼다.
- 실패 사유 표시: `token_mismatch` → **토큰 확인**, `keys_not_set` → **중계 서버에 키 미등록**, 그 밖(네트워크·HTML 응답·405 등) → **중계 응답 오류**. 카드에는 `자동 발급 실패 — {사유} · 수동 발급으로 안내해요`, 토스트에는 `자동 발급 실패({사유}) · 수동 흐름을 열었어요`.
- GET과 POST가 서로 다른 이유로 실패하면 **서버가 JSON으로 답한 사유를 우선** 보여 준다(예: GET이 `token_mismatch`를 주고 POST가 405 HTML을 주면 화면에는 '토큰 확인').
- 중계·직접 키가 모두 없으면 요청 자체를 보내지 않고 `중계 주소나 파트너스 API 키가 없어 수동 발급으로 안내해요`로 수동 패널만 연다(불필요한 네트워크 요청 없음).

### 4. 글 생성 — 링크는 첫 댓글 기본
- 첫 댓글 템플릿(`[심의문구]` + `[제휴링크]`)이 기본이라 **자동 발급된 링크가 첫 댓글에 그대로 들어간다**. 본문에는 링크를 넣지 않는다.
- 에디터 2단계 체크박스를 `본문 하단에도 공정위 문구를 넣어요 · 링크는 첫 댓글에만 (기본: 본문에 넣지 않음)`으로 바꾸고 **기본값을 꺼짐**으로 바꿨다. 켜면 본문 끝에 공정위 문구만 붙고 링크는 붙지 않는다(중복 방지, 본문에 같은 문구가 이미 있으면 한 번만).
- 벤치마킹을 불러올 때 체크가 자동으로 켜지던 v6 동작을 없앴다.
- 에디터 상품 도우미 상태 문구도 "본문에 내 링크가 들어갑니다" → "첫 댓글에 내 링크가 들어갑니다"로 고쳤다.

### 5. 함께 넣은 것
- `docs/coupang-link-proxy/Code.gs`, `README.md`를 저장소에 넣어 앱의 '설치 안내' 링크가 열리게 했다(키 없음, 공개해도 안전).
- `sw.js` 캐시 이름 `torireaths-v6` → `torireaths-v6-1` (업데이트 자동 새로고침 로직은 v4 그대로).
- README 기능 목록에 v6.1 항목 추가.

## 검증 (라이브 `?v=61`에서 실제로 누른 결과)

| 시험 | 설정 | 결과 |
| --- | --- | --- |
| 회귀 — 설정 없음 | 중계·직접 키 모두 비움 | 카드 `자동 발급 실패 …` 없이 `중계 주소나 파트너스 API 키가 없어 수동 발급으로 안내해요` + 수동 패널. 요청 안 나감 |
| 회귀 — 직접 키만 | 중계 비움, Access `TESTACCESS1234` / Secret `TESTSECRET5678` | v6 그대로 `자동 발급 실패 — Failed to fetch · 수동 발급으로 안내해요` (쿠팡 CORS) + 수동 패널 |
| 실패 — 가짜 중계 주소 | `https://script.google.com/macros/s/DUMMY/exec` | GET(3초)→POST 모두 실패, `자동 발급 실패 — 중계 응답 오류 · 수동 발급으로 안내해요` (1.6초 만에 표시) |
| 실패 사유 — 토큰 불일치 | 응답 `{"ok":false,"error":"token_mismatch"}` | `자동 발급 실패 — 토큰 확인 · 수동 발급으로 안내해요` |
| 실패 사유 — 키 미등록 | 응답 `{"ok":false,"error":"keys_not_set"}` | `자동 발급 실패 — 중계 서버에 키 미등록 · 수동 발급으로 안내해요` |
| 성공 경로 | 응답 `{"ok":true,"shortenUrl":"https://link.coupang.com/a/testProxy61", ...}` | 배지 `내 링크 ✓ 자동 발급(중계)`, 카드 '내 제휴 링크' 칸에 `https://link.coupang.com/a/testProxy61` 자동 입력, 수동 패널 닫힘, 토스트 `내 제휴 링크를 자동 발급했어요!` |
| 글 생성 (기본) | 체크박스 꺼짐 | 본문에 링크·문구 없음 / 첫 댓글에 `이 포스팅은 쿠팡 파트너스 활동의 일환으로…` + `링크 : https://link.coupang.com/a/testProxy61` |
| 글 생성 (옵션) | 체크박스 켬 | 본문 끝에 공정위 문구만, 링크는 여전히 첫 댓글에만 |

**성공 경로를 어떻게 흉내 냈나**: 실제 배포된 Apps Script 주소가 아직 없어서, 중계 주소 자리에 `https://httpbin.org/base64/<규격 JSON을 base64url로 인코딩한 값>`을 넣었다. httpbin은 그 JSON을 그대로 본문으로 돌려주고 `Access-Control-Allow-Origin`을 열어 주므로, **앱의 실제 fetch 코드·파싱·렌더링이 진짜 네트워크 응답을 받아** 성공/실패 세 가지 경우를 모두 통과했다. 앱 코드에 응답을 주입하거나 fetch를 가로채지 않았다.
- POST 재시도는 위 실패 시험들에서 실제로 실행됐다(DUMMY 주소: 네트워크 실패, httpbin: GET이 먼저 성공하거나 405). **POST가 성공 응답을 주는 경우는 실제 Apps Script 배포 뒤에 확인해야 한다** — 규격(JSON body, text/plain)은 `Code.gs`의 `doPost`와 맞춰 두었다.
- GET 3초 제한은 `fetchWithTimeout(…, 3000)` + AbortController로 구현했다. 실제 지연 서버로 시간을 재는 시험은 하지 않았다.

스크린샷(작업공간 `docs/torireaths-v6-1/`):
- `tr61-settings-unset-2026-12-05-124313.png` — 설정: 중계 미설정 배지 + 주소/토큰 칸, 직접 API는 '필요 없음' 안내 아래로
- `tr61-settings-connected-2026-12-05-124337.png` — 설정: `중계 연결됨` 배지, 주소 저장, 토큰 `tori••••••` 마스킹
- `tr61-proxy-error-manual-2026-12-05-124351.png` — 가짜 주소 실패: `자동 발급 실패 — 중계 응답 오류` + 수동 발급 패널
- `tr61-proxy-success-2026-12-05-124428.png` — 성공 응답 흉내: `내 링크 ✓ 자동 발급(중계)` + 링크 자동 입력
- `tr61-draft-comment-link2-2026-12-05-124628.png` — 초안: 본문에 링크 없음, 첫 댓글에 심의문구 + 내 링크

## 남은 것 / 히갱 님이 할 일
1. https://script.google.com → 새 프로젝트 → `docs/coupang-link-proxy/Code.gs` 붙여넣기
2. 프로젝트 설정 → 스크립트 속성에 `COUPANG_ACCESS_KEY`, `COUPANG_SECRET_KEY`, `PROXY_TOKEN`(아무 비밀 문자열) 저장
3. 배포 → 새 배포 → 웹 앱 / 실행 계정 '나' / 액세스 권한 '모든 사용자' → 나온 `/exec` 주소 복사
4. 토리레쓰 → AI 키 · 백업 → '링크 중계 주소'에 붙여넣고 '중계 토큰'에 `PROXY_TOKEN` 값 → 저장하기 → 배지가 `중계 연결됨`인지 확인
5. 카드에서 `⚡ 내 링크 자동 발급` → 실제 `https://link.coupang.com/a/...`가 나오면 완료. 앱에 있던 Access/Secret 키는 '직접 키 삭제'로 지워도 된다(중계 서버에만 있으면 됨).

## 제약
- 중계 주소를 아는 사람은 토큰을 알아야 링크를 뽑을 수 있다. 토큰은 공유하지 않는다.
- Apps Script 무료 한도(URL Fetch 20,000회/일) 안에서 쓰는 개인 용도에는 충분하다.
- 키를 바꾸려면 파트너스에서 재발급 후 Apps Script 속성만 고치면 된다(앱은 그대로).
- 데이터는 계속 아이폰 localStorage에만 남는다.

## 배포
- `main`·`gh-pages`: `e739353`(기능) → `9d4c33e`(실패 사유 우선순위) → `bba0599`(본문 문구 체크 기본 꺼짐) + 문서 커밋
- 태그: `torireaths-v61`
- 라이브: https://sunchip77777-hash.github.io/torireaths/?v=61 (HTTP 200 확인)
- 아이폰: 사파리에서 `?v=61`로 새로고침 → 홈 화면 앱 완전 종료 후 다시 열기
