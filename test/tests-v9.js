/* v9 검증: 스레드 OAuth 1클릭 연결 · 중계 자동 발행 */
var __asserts = [];
function ok(cond, label, extra) {
  __logs.push((cond ? 'PASS ' : 'FAIL ') + label + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  if (!cond) globalThis.__failed = (globalThis.__failed || 0) + 1;
}
function iso(offsetDays) {
  return new Date(Date.now() + offsetDays * 86400000).toISOString();
}

state.threads = { relayUrl: '', relayToken: '' };
state.coupang = { accessKey: '', secretKey: '', channel: '', proxyUrl: '', proxyToken: '' };
state.accounts = [
  { id: 'acc_a', handle: '@pikaboo._.777', role: '생활템', personaId: 'p1', templateId: 't1' },
  { id: 'acc_b', handle: '@sunchips.yummy', role: '핫딜', personaId: 'p2', templateId: 't1' },
  { id: 'acc_c', handle: '@heyheyhey___ho', role: '서브', personaId: 'p3', templateId: 't1' }
];
state.posts = [];

/* ---------- 1) 연결 주소 ---------- */
var url = threadsAuthorizeUrl('acc_a');
ok(url.indexOf('https://www.threads.net/oauth/authorize?') === 0, '연결 주소 도메인', url.slice(0, 50));
ok(url.indexOf('client_id=902729716232754') > -1, 'client_id(Threads 앱 ID)');
ok(url.indexOf('redirect_uri=' + encodeURIComponent('https://sunchip77777-hash.github.io/torireaths/')) > -1, 'redirect_uri 인코딩');
ok(url.indexOf('scope=' + encodeURIComponent('threads_basic,threads_content_publish,threads_manage_replies')) > -1, 'scope 3종', url);
ok(url.indexOf('response_type=code') > -1, 'response_type=code');
ok(url.indexOf('state=acc_a') > -1, 'state=계정 id');
ok(threadsAuthorizeUrl('@sunchips.yummy').indexOf('state=%40sunchips.yummy') > -1, 'state 인코딩(핸들)');

/* ---------- 2) 콜백 파싱 ---------- */
var cb = parseThreadsCallback('?code=AQBx-hBsH3#_&state=acc_a');
ok(cb && cb.code === 'AQBx-hBsH3', 'code에서 #_ 제거', cb && cb.code);
ok(cb.state === 'acc_a', 'state 파싱', cb.state);
var cb2 = parseThreadsCallback('?code=AQD%2B1%2F2&state=@x');
ok(cb2.code === 'AQD+1/2', 'code URL 디코딩', cb2.code);
var cb3 = parseThreadsCallback('?error=access_denied&error_reason=user_denied&error_description=The+user+denied+your+request');
ok(cb3.error === 'access_denied' && cb3.errorReason === 'user_denied', '취소 에러 파싱', cb3.error);
ok(cb3.errorDescription === 'The user denied your request', '+ 를 공백으로', cb3.errorDescription);
ok(parseThreadsCallback('') === null && parseThreadsCallback('?v=9') === null, '관계없는 쿼리는 null');

/* ---------- 3) state → 계정 ---------- */
ok(accountForThreadsState('acc_b').handle === '@sunchips.yummy', 'id로 계정 찾기');
ok(accountForThreadsState('@heyheyhey___ho').id === 'acc_c', '핸들로 계정 찾기');
ok(accountForThreadsState('nope') === null && accountForThreadsState('') === null, '없는 state는 null');

/* ---------- 4) 글자 수(스레드 규칙) ---------- */
ok(threadsTextLength('안녕하세요') === 5, '한글 5자', threadsTextLength('안녕하세요'));
ok(threadsTextLength('😀') === 4, '이모지 1개 = 4바이트', threadsTextLength('😀'));
ok(threadsTextLength('a😀b') === 6, 'a(1)+이모지(4)+b(1)');
var p1 = threadsPublishPayload({ body: '본문', comment: '댓글' });
ok(p1.text === '본문' && p1.replyText === '댓글' && p1.tooLong === false, '발행 본문·댓글 추출', p1);
var p2 = threadsPublishPayload({ body: new Array(502).join('a') });
ok(p2.tooLong === true && p2.textLen === 501, '501자는 tooLong', p2.textLen);
var p3 = threadsPublishPayload({ body: '  본문  ', comment: '' });
ok(p3.text === '본문' && p3.replyText === '', '앞뒤 공백 제거', JSON.stringify(p3.text));

/* ---------- 5) 만료 표시 ---------- */
var exp = threadsExpiryLabel(iso(30));
ok(/^만료 \d{4}-\d{2}-\d{2}$/.test(exp), '만료일 표시', exp);
ok(threadsExpiryLabel(iso(5)).indexOf('D-') > -1, '7일 이내 D-day 표시', threadsExpiryLabel(iso(5)));
ok(threadsExpiryLabel(iso(-1)) === '만료됨 (' + iso(-1).slice(0, 10) + ')', '지난 토큰은 만료됨');
ok(threadsDaysLeft('') === null, '만료일 없으면 null');
ok(threadsExpiresAt(5183944) !== '', 'expires_in → ISO');

/* ---------- 6) 연결 상태 배지 ---------- */
var stA = threadsConnStatus(state.accounts[0]);
ok(stA.ok === false && stA.text === '미연결' && stA.cls === 'badge-warn', '미연결 배지', stA);
state.accounts[0].threads = { userId: '178', username: 'pikaboo._.777', accessToken: 'T', expiresAt: iso(40) };
var stA2 = threadsConnStatus(state.accounts[0]);
ok(stA2.ok === true && stA2.text === '연결됨 · @pikaboo._.777', '연결됨 배지', stA2.text);
state.accounts[1].threads = { userId: '179', username: 'sunchips.yummy', accessToken: 'T', expiresAt: iso(-2) };
var stB = threadsConnStatus(state.accounts[1]);
ok(stB.ok === false && stB.text.indexOf('토큰 만료') === 0, '만료된 토큰 표시', stB.text);

/* ---------- 7) 중계 설정: 스레드 주소 / 쿠팡 주소 공유 ---------- */
ok(threadsRelayReady() === false, '설정 없으면 중계 미준비');
state.coupang.proxyUrl = 'https://script.google.com/macros/s/AAA/exec';
state.coupang.proxyToken = 'coupang-token';
ok(threadsRelayReady() === true && threadsRelaySource() === 'coupang', '쿠팡 중계 주소를 같이 씀', threadsRelaySource());
ok(threadsRelayToken() === 'coupang-token', '쿠팡 토큰을 같이 씀');
state.threads = { relayUrl: 'https://script.google.com/macros/s/BBB/exec', relayToken: 'threads-token' };
ok(threadsRelaySource() === 'threads' && threadsRelayToken() === 'threads-token', '스레드 전용 주소·토큰 우선');

/* ---------- 8) 설정 화면 렌더 ---------- */
renderThreadsRelaySettings();
ok(document.getElementById('threadsRelayBadge').textContent === '중계 연결됨', '설정 배지: 중계 연결됨', document.getElementById('threadsRelayBadge').textContent);
ok(document.getElementById('setThreadsRelayUrl').value === 'https://script.google.com/macros/s/BBB/exec', '설정 입력칸에 주소');
ok(document.getElementById('setThreadsRelayToken').value === 'thre••••••', '토큰 마스킹', document.getElementById('setThreadsRelayToken').value);
ok(document.getElementById('threadsRelayStatus').innerHTML.indexOf('저장됨') > -1, '설정 상태줄');
state.threads = { relayUrl: '', relayToken: '' };
state.coupang.proxyUrl = '';
state.coupang.proxyToken = '';
renderThreadsRelaySettings();
ok(document.getElementById('threadsRelayBadge').textContent === '중계 미설정', '중계 없으면 미설정 배지', document.getElementById('threadsRelayBadge').textContent);

/* ---------- 9) 연결 버튼 가드(중계 없음) ---------- */
delete state.accounts[2].threads;
var started = startThreadsConnect('acc_c');
ok(started === false, '중계 없으면 연결 시작 안 함');
var modal = document.getElementById('threadsModal').innerHTML;
ok(modal.indexOf('중계 서버를 먼저 연결해 주세요') > -1, '중계 설정 안내 모달', modal.slice(0, 60));
ok(modal.indexOf('openThreadsRelaySettings()') > -1, '설정 화면 열기 버튼');
closeThreadsModal();
ok(document.getElementById('threadsModalBackdrop').classList.contains('show') === false, '모달 닫힘');

/* ---------- 10) 계정 카드 ---------- */
state.threads = { relayUrl: 'https://script.google.com/macros/s/BBB/exec', relayToken: 't' };
renderAccounts();
var html = document.getElementById('accountsGrid').innerHTML;
ok(html.indexOf('Threads 연결하기') > -1, '미연결 계정에 연결 버튼');
ok(html.indexOf('startThreadsConnect(\'acc_c\')') > -1, '연결 버튼이 그 계정을 가리킴');
ok(html.indexOf('연결됨 · @pikaboo._.777') > -1, '연결된 계정 배지');
ok(html.indexOf('🔄 토큰 갱신') > -1 && html.indexOf('연결 해제') > -1, '연결된 계정에 갱신·해제 버튼');
ok(html.indexOf('토큰 만료 · @sunchips.yummy') > -1, '만료 계정 배지');
ok(html.indexOf('만료 ') > -1, '만료일 문구');

/* ---------- 11) 보관함 발행 버튼 ---------- */
state.posts = [
  { id: 'p_conn', handle: '@pikaboo._.777', body: '연결된 계정 본문', comment: '첫 댓글', status: 'draft', time: '2026-12-06T20:00' },
  { id: 'p_un', handle: '@heyheyhey___ho', body: '미연결 계정 본문', comment: '', status: 'draft', time: '2026-12-06T20:30' },
  { id: 'p_sched', handle: '@pikaboo._.777', body: '예약 본문', comment: '', status: 'scheduled', time: '2026-12-06T21:00' },
  { id: 'p_noacc', handle: '@unknown', body: '등록 안 된 계정', status: 'draft', time: '2026-12-06T21:30' }
];
postFilter = 'all';
renderPosts();
var ph = document.getElementById('postsList').innerHTML;
ok(ph.indexOf('publishPostNow(\'p_conn\')') > -1, '연결된 계정 글에 바로 올리기');
ok(ph.indexOf('⚡ 바로 올리기') > -1, '버튼 문구');
ok(ph.indexOf('schedulePostToRelay(\'p_sched\')') > -1, '예약 대기 글에 서버 예약');
ok(ph.indexOf('startThreadsConnect(\'acc_c\')') > -1, '미연결 계정 글에 연결 버튼');
ok(ph.indexOf('등록 안 된 계정') > -1, '계정 없는 글은 그대로 보임');
ok(ph.indexOf('🔗 @unknown') === -1, '계정 없는 글에는 발행 버튼 없음');
ok(threadsPostActionHtml(state.posts[3]) === '', '계정 없으면 빈 문자열');

/* ---------- 12) 발행 가드 ---------- */
publishPostNow('p_un');
var m2 = document.getElementById('threadsModal').innerHTML;
ok(m2.indexOf('먼저 계정을 연결해 주세요') > -1, '미연결 계정 발행 시 안내', m2.slice(0, 40));
closeThreadsModal();
ok(publishPostNow('nope') === undefined, '없는 글은 조용히 무시');

/* ---------- 13) 예약 잡 상태 배지 ---------- */
state.posts[0].relayJob = { jobId: 'j1', at: '2026-12-06T20:00:00Z', status: 'pending' };
renderPosts();
ok(document.getElementById('postsList').innerHTML.indexOf('📤 서버 예약 20:00') > -1, '서버 예약 배지', 'ok');
state.posts[0].relayJob = { jobId: 'j1', at: '', status: 'failed' };
renderPosts();
ok(document.getElementById('postsList').innerHTML.indexOf('⚠️ 서버 발행 실패') > -1, '서버 발행 실패 배지');
state.posts[0].relayJob = null;
state.posts[0].threads = { threadId: 'M1', url: 'https://www.threads.net/@pikaboo._.777/post/M1' };
state.posts[0].status = 'published';
renderPosts();
var ph2 = document.getElementById('postsList').innerHTML;
ok(ph2.indexOf('스레드에서 보기') > -1, '발행된 글에 스레드 링크');
ok(ph2.indexOf('publishPostNow(\'p_conn\')') === -1, '이미 발행된 글에는 바로 올리기 없음');

/* ---------- 14) 오류 문구 ---------- */
ok(threadsRelayErrorLabel('token_mismatch').indexOf('중계 토큰') > -1, '토큰 오류 안내');
ok(threadsRelayErrorLabel('account_not_linked').indexOf('연결') > -1, '미연결 안내');
ok(threadsRelayErrorLabel('text_too_long').indexOf('500자') > -1, '글자 수 안내');
ok(threadsRelayErrorLabel('weird_code').indexOf('weird_code') > -1, '모르는 코드는 코드 그대로');

/* ---------- 15) 회귀: v8 기능이 그대로 있는지 ---------- */
ok(typeof openSeqSheetFromSelection === 'function' && typeof applySeqSheet === 'function', 'v8 순차 발행 시트 함수 유지');
ok(typeof copyPost === 'function' && typeof downloadPostIcs === 'function', '복사·캘린더 내보내기 유지');
ok(typeof saveEditorPosts === 'function' && typeof renderPublishQueue === 'function', '에디터·오늘 큐 유지');

__logs.push('FAILED_COUNT=' + (globalThis.__failed || 0));
