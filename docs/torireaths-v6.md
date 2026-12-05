# 토리레쓰 v6 — 벤치마킹 원문 첫 답글 상품 링크 추출

작업일: 2026-12-05

## 왜 만들었나
경쟁 계정의 스레드 글을 벤치마킹 보관함에 저장해 참고하는데, 원문 본문에는 상품 링크가 없고 **원문 작성자가 단 첫 답글에 쿠팡 파트너스 링크가 있는 경우**가 많았다. 지금까지는 링크를 눈으로 찾아 복사해야 했고, 그 링크를 그대로 쓰면 수수료가 원작자에게 갔다.

## 무엇이 바뀌었나

### 1. 원문 첫 답글 링크 추출
`fetchBenchmarkFromUrl()`이 원글을 저장할 때 `https://www.threads.com/@계정/post/ID` 페이지 HTML을 `r.jina.ai`로 받아, 페이지 안의 JSON(RelayPrefetchedStreamCache)에서 글 데이터를 읽는다.

- `parseThreadsPostJson(html, code)` — `<script type="application/json">` 블록을 모두 파싱해 `text_post_app_info`를 가진 글 객체를 모으고, URL의 글 코드와 일치하는 원글을 고른 뒤 같은 글 ID를 가진 변형(답글 쿼리)에서 답글을 모은다.
- 답글 컨테이너는 두 모양이 있다: `self_thread.posts.edges[]` / `pinned_replies`, `direct_replies.edges[].node.posts.edges[]`. `threadReplyNodes()`가 둘 다 편다.
- `pickThreadsProductLink()` 우선순위: **본문 링크 → 작성자 고정 답글 → 작성자가 이어 쓴 답글(self_thread) → 작성자가 단 댓글**. 다른 사람 댓글의 링크는 쓰지 않는다.
- 공유 단축 링크(`threads.com/share/…`, `l.threads.com/?u=…`)는 기존 `resolveCanonicalTarget()`·`parseThreadsUrl()`이 원글 URL로 먼저 푼다(v5 기능 그대로).

### 2. 상품 정보
- **상품명·썸네일**: 스레드 답글의 `link_preview_attachment`에서 가져온다. 이미지 URL은 `external-*.fbcdn.net/emg1/…?url=` 래퍼를 풀어 `thumbnail.coupangcdn.com/...` 원본 주소로 저장한다(만료되는 CDN 래퍼 대신).
- **상품 ID·옵션 ID**: `link.coupang.com/a/…`를 `r.jina.ai` 마크다운으로 한 번 더 받아 `Final URL:` 줄에서 `vp/products/{productId}?itemId={itemId}`를 읽는다. 이 요청은 쿠팡이 403을 돌려줘도 jina가 최종 URL을 남겨 주므로 동작한다.
- **가격**: 자동으로 못 가져오는 경우가 많다(아래 제약). 링크 미리보기 설명에 `12,150원` 같은 값이 있으면 저장하고, 없으면 카드에 "가격은 링크에서 확인"으로 표시한다.

### 3. 보관함 카드
- 상품 카드: 썸네일 · 상품명 · 가격/상품 ID/옵션 ID/출처(본문·고정 답글·첫 답글) · **원문 상품 링크** · 상품 페이지 · **🛒 내 링크로 다시 발급**(partners.coupang.com 새 탭) · **📋 상품명 복사**.
- 경고 문구: "원작자 링크예요. 그대로 쓰면 수수료가 원작자에게 가요 — 파트너스에서 같은 상품으로 내 링크를 다시 발급해 주세요."
- **내 제휴 링크** 입력칸: 발급한 링크를 붙여넣으면 벤치마킹 항목에 저장(localStorage)되고, '내 페르소나로 쓰기' 때 에디터의 제휴 링크 칸에 자동으로 들어간다.
- 링크를 못 찾은 글: `🔍 원문에 상품 링크 없음` + `🔗 다시 찾기`. 실패: `⚠️ 상품 링크 확인 실패` + 다시 찾기. 예전에 저장한 글도 카드에서 다시 찾을 수 있다.

### 4. 글 생성
- 벤치마킹 상품 정보가 있으면 에디터 2단계에 상품 도우미(썸네일·상품명·발급 버튼·상품명 복사)가 뜨고, 제품명·가격·플랫폼이 자동 입력된다.
- 초안을 만들 때 본문 하단에 붙는다:
  - 내 링크가 없을 때: `🔗 상품 링크: [내 제휴 링크를 여기에 붙여넣기]` + 공정위 문구
  - 내 링크가 있을 때: 공정위 문구만(링크는 첫 댓글 템플릿에 이미 들어감)
- 2단계의 체크박스 `본문 하단에 공정위 문구와 내 제휴 링크 자리를 넣어요`로 끌 수 있다(기본 켜짐). `🔄 다른 버전`으로 다시 써도 하단 문구는 유지된다.

### 5. 쿠팡 파트너스 API — 내 링크 자동 발급
- 설정 화면(`AI 키 · 백업`)에 **Access Key / Secret Key / 채널·서브ID** 칸을 두고 `state.coupang`에 저장한다. 저장된 키는 화면에 `abcd••••••`로 마스킹되고 Secret은 다시 보이지 않는다.
- 발급은 `POST https://api-gateway.coupang.com/v2/providers/affiliate_open_api/apis/openapi/v1/deeplink`에 `{"coupangUrls":["https://www.coupang.com/vp/products/{productId}?itemId={itemId}"], "subId":"..."}`를 보내고 `data[0].shortenUrl`을 받는다.
- 서명은 브라우저 Web Crypto로 CEA-HMAC: `datetime(yyMMdd'T'HHmmss'Z', GMT) + method + path`를 Secret Key로 HMAC-SHA256 → hex. 헤더 `Authorization: CEA algorithm=HmacSHA256, access-key=…, signed-date=…, signature=…`.
- 키 발급 경로 안내를 설정 화면에도 넣었다: 쿠팡 파트너스 로그인 → 상단 추가 기능 → 파트너스 API.
- **CORS 결과(실제 시험)**: `api-gateway.coupang.com`은 `Access-Control-Allow-Origin`을 주지 않는다. curl로 OPTIONS(404, CORS 헤더 없음)와 POST 401(ACAO 없음)을 확인했고, 라이브 앱에서 더미 키로 `⚡ 내 링크 자동 발급`을 눌렀을 때 브라우저가 **`Failed to fetch`**로 막았다. 앱은 이 실패를 받아 수동 흐름을 자동으로 열었다. → **자동 발급은 현재 브라우저에서 불가능하며, 이는 예상된 결과다.** 쿠팡이 CORS를 열거나 서버 프록시를 두면 같은 코드가 그대로 동작한다.
- 키는 이 브라우저 localStorage에만 있고 공개 리포지토리에는 없다. 다만 같은 기기를 쓰는 사람은 브라우저 저장소에서 키를 볼 수 있으니 개인 기기에서만 쓰는 것이 안전하다.
- 수동 흐름: 카드에 `🔧 수동 발급 순서` 패널을 열고 ① 파트너스 링크 생성 페이지(`https://partners.coupang.com/#affiliate/ws/link`) 새 탭 ② 상품명·상품번호 복사 ③ `토리에 링크 요청` 문구를 복사해 준다. 발급한 링크를 카드의 내 링크 칸에 넣으면 이후 자동 발급과 똑같이 동작한다.
- 카드·에디터에 `내 링크 ✓ 자동 발급 / 직접 입력` 또는 `내 링크 없음` 배지를 표시해 어느 경로인지 숨기지 않는다.

### 6. 글 생성 — 내 링크가 본문으로
- 상품 정보가 있으면 본문 하단에 `🔗 상품 링크: {내 링크}` + 공정위 문구를 넣는다.
- 내 링크가 없으면 `🔗 상품 링크: [내 제휴 링크 없음 — 발급 필요]`로 표시하고 **원작자 링크는 절대 넣지 않는다**.
- 첫 댓글 템플릿에도 같은 링크가 들어가므로 본문·댓글 두 곳에 링크가 생긴다. 한 곳만 원하면 2단계의 본문 하단 체크를 끄거나 댓글 템플릿에서 `[제휴링크]`를 빼면 된다(히갱 님의 기존 방식은 첫 댓글 링크).
- 벤치마킹을 바꿔 불러올 때 이전 상품의 제휴 링크가 링크 칸에 남지 않도록 새 상품의 내 링크(없으면 빈 값)로 덮어쓴다.

## 제약 (확인한 사실)
- **쿠팡 상품 가격은 자동 수집이 막혀 있다.** `www.coupang.com/vp/products/…`는 데이터센터 IP에 403을 준다 — `r.jina.ai`, `api.allorigins.win`(522), `api.microlink.io`, `corsproxy.io`, `api.codetabs.com` 모두 실패. 브라우저에서 직접 `fetch`해도 CORS 헤더가 없어 읽을 수 없다. 그래서 앱은 상품 ID·옵션 ID·상품 페이지 주소까지만 저장하고 가격은 링크 미리보기 설명에 있을 때만 채운다.
- 새 외부 서비스는 추가하지 않았다. 기존에 쓰던 `r.jina.ai`(원문 프록시)와 `api.allorigins.win`(대체 경로)만 사용한다.
- 원글 페이지 HTML은 약 0.8~1.2MB라 저장할 때 한 번 받는다(2~5초). jina 무료 한도의 분당 요청 수에 걸리면 보관함에는 저장되고 링크 상태만 '확인 실패'로 남는다(카드에서 다시 찾기).
- 데이터는 계속 아이폰 localStorage에만 남는다.

## 검증
- 실제 스레드 글 6개로 파서 단위 검증(`parseThreadsPostJson` → `pickThreadsProductLink`):

| 글 | 결과 |
| --- | --- |
| `@joyjoyjjoy/post/DghAkbIIGEg` (샘플) | self_thread 답글에서 `https://link.coupang.com/a/jcBpRis1fM` · 상품명 "가족 식사 단체 식사 … 접시" · 썸네일 |
| `@hyunji.living/post/DdQ5JAwE5Hx` | self_thread `https://link.coupang.com/a/g01M9EasZE` · "코스트코 커클랜드 인스턴트 커피 454g" |
| `@jayjay_lab/post/Dce0knsE54H` | self_thread `https://toss.im/_m/3bId8lCi` · "스파클 생수, 무라벨, 500ml, 80개" |
| `@chaenycozy/post/DaxfsqAAXoJ` | 링크 없음(작성자 답글에 링크 없음) → `none` |
| `@dbdib.dibib/post/DgjCMqkAPxl` | 링크 없음 → `none` |
| `@ttoota.a/post/Dgi9XteEy7K` | 링크 없음 → `none` |

- 라이브 페이지에서 보관함 저장 → 상품 카드 → '내 페르소나로 쓰기' → 초안 생성까지 확인(데스크톱 크롬 1920×993, 카드 폭을 390px로 줄여 모바일 폭에서도 겹치지 않는 것 확인).

라이브(https://sunchip77777-hash.github.io/torireaths/?v=6)에서 2026-12-05 12:16~12:18 KST에 확인한 것:

- `https://www.threads.com/share/_-AFTXQrP` 저장 → **짧은 공유 링크가 `@joyjoyjjoy/post/DghAkbIIGEg`로 풀리고**, 상태줄 "첫 답글에서 상품 링크를 찾았어요". 카드에 상품명·`상품 9746502932 · 옵션 29178520927 · 작성자 첫 답글`·원문 상품 링크·상품 페이지·발급 버튼·내 링크 입력칸 표시.
- 썸네일이 `https://thumbnail.coupangcdn.com/thumbnails/remote/640x640ex/image/vendor_inventory/4e35/…jpg`로 저장되어 640px 원본이 그대로 로드됨.
- `@dbdib.dibib/post/DgjCMqkAPxl` 저장 → "원문에 상품 링크는 없었어요", 카드에 `🔍 원문에 상품 링크 없음` + `🔗 다시 찾기`.
- 카드의 '내 제휴 링크'에 테스트 링크를 넣고 blur → "내 제휴 링크를 저장했어요", '내 페르소나로 쓰기' 때 에디터 제휴 단축 링크 칸에 그 링크가 자동 입력됨.
- 초안 생성: 내 링크가 없을 때 본문 하단이 `🔗 상품 링크: [내 제휴 링크를 여기에 붙여넣기]` + 공정위 문구, 내 링크가 있을 때는 공정위 문구만 들어가고 링크는 첫 댓글에 들어감.
- 링크를 못 찾았던 예전 항목(`@sudal_pocket`) 카드에서 `🔗 첫 답글 링크 찾기` → `상품 9352662498 · 옵션 27746318853 · 작성자 첫 답글`을 찾아내고 "상품 링크를 찾았어요!"로 상태가 바뀜. (이 항목은 링크 미리보기에 상품명이 없어 상품명 자리만 비고, 에디터에서는 원글 첫 줄이 제목으로 들어감)
- 폭 348px(아이폰 카드 폭)에서 상품 카드가 겹침·가로스크롤 없이 줄바꿈됨.
- 인기검색어 탭이 정상 로드(구글 트렌드 10개) — v5 실시간 피드 회귀 없음.
- 설정에서 더미 키(`TESTACCESS1234` / `TESTSECRET5678` / 서브ID `torireaths`) 저장 → `TEST••••••`로 마스킹되고 Secret 칸은 비워짐(다시 보이지 않음).
- 그 키로 `⚡ 내 링크 자동 발급` → `자동 발급 실패 — 수동 발급으로 안내해요 (Failed to fetch)` + `🔧 수동 발급 순서` 패널(파트너스 링크 생성 열기 / 상품명·번호 복사 / `토리에 링크 요청` 문구) 자동 표시.
- 내 링크가 있을 때 초안 본문 하단이 `🔗 상품 링크: https://link.coupang.com/a/testMyLink123` + 공정위 문구로 나오고, 첫 댓글에도 같은 링크·문구가 들어감.
스크린샷(작업공간 `docs/torireaths-v6/`):
- `torireaths-v6-card-with-auto-2026-12-05-123036.png` — 보관함 상품 카드(내 링크 없음 배지·자동 발급 버튼·수동 안내)
- `torireaths-v6-manual-fallback-2026-12-05-122758.png` — CORS 실패 후 자동으로 열린 수동 발급 패널
- `torireaths-v6-coupang-settings-2026-12-05-123024.png` — 설정 화면(키 마스킹·발급 경로 안내)
- `torireaths-v6-editor-helper-2026-12-05-123120.png` — 에디터 상품 도우미(내 링크 없음 상태·자동 발급)
- `torireaths-v6-card-narrow-2026-12-05-123109.png` — 카드 폭 348px(아이폰)에서 줄바꿈 확인
- 기존 기능 회귀: 공유 단축 링크 풀기, 사진·영상 추출, 인기검색어/뉴스/인기글, 본문+댓글 복사, 페르소나 인라인 수정, 제휴 상품명 자동 채우기는 코드 경로를 바꾸지 않았다(초안 생성부에 하단 문구만 추가).

## 배포
- `sw.js` 캐시 버전 `torireaths-v6` (업데이트 시 자동 새로고침은 v4에서 넣은 로직 그대로)
- `main`·`gh-pages` 브랜치와 태그 `torireaths-v6` (기능 코드 커밋 `db4abaa`, 이후 문서 커밋 포함)
- 아이폰: 사파리에서 https://sunchip77777-hash.github.io/torireaths/?v=6 를 새로고침 → 홈 화면 앱 완전 종료 후 다시 열기
