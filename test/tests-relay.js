/* v9 중계 서버(Code.gs) 검증 — Apps Script 전역을 스텁으로 바꿔 실제 함수를 돌린다 */
function ok(cond, label, extra) {
  __logs.push((cond ? 'PASS ' : 'FAIL ') + label + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  if (!cond) globalThis.__failed = (globalThis.__failed || 0) + 1;
}
var ROUTES = {};
globalThis.__router = function (call) {
  var keys = Object.keys(ROUTES);
  for (var i = 0; i < keys.length; i++) {
    if (call.url.indexOf(keys[i]) > -1) {
      var v = ROUTES[keys[i]];
      return typeof v === 'function' ? v(call) : v;
    }
  }
  return { error: 'no_route', url: call.url };
};
function say(p) { return JSON.parse(handle_(p).getContent()); }
function callsTo(frag) {
  return __calls.filter(function (c) { return c.url.indexOf(frag) > -1; });
}
function lastCall(frag) { var a = callsTo(frag); return a[a.length - 1]; }
function bodyOf(call) { try { return JSON.parse(call.opts.payload); } catch (e) { return call.opts.payload; } }
function resetCalls() { __calls.length = 0; }

/* ---------- 0) 토큰 확인 ---------- */
__props.PROXY_TOKEN = 'tk';
var r0 = say({ action: 'ping' });
ok(r0.ok === false && r0.error === 'token_mismatch', '토큰 없으면 거절', r0);

var r0b = say({ token: 'wrong', action: 'ping' });
ok(r0b.error === 'token_mismatch', '토큰 틀리면 거절', r0b.error);

/* ---------- 1) 앱 ID·시크릿 없을 때 ---------- */
var r1 = say({ token: 'tk', action: 'exchangeCode', code: 'ABC', redirectUri: 'https://x/' });
ok(r1.error === 'threads_keys_not_set' || r1.error === 'code_exchange_failed', '앱 키 없으면 교환 전에 멈춤(공개 사본) / 기본값으로 시도(비공개 사본)', r1);

__props.THREADS_APP_ID = '902729716232754';
__props.THREADS_APP_SECRET = 'SECRET_TEST';

/* ---------- 2) exchangeCode → 60일 토큰 ---------- */
ROUTES['/oauth/access_token'] = { access_token: 'SHORT1', token_type: 'bearer', user_id: 17841405793187218 };
ROUTES['/access_token?grant_type=th_exchange_token'] = { access_token: 'LONG60', token_type: 'bearer', expires_in: 5183944 };
ROUTES['/refresh_access_token'] = { access_token: 'LONG60_NEW', token_type: 'bearer', expires_in: 5183944 };
ROUTES['/v1.0/me'] = { id: '17841405793187218', username: 'pikaboo._.777' };
resetCalls();
var ex = say({ token: 'tk', action: 'exchangeCode', code: 'AQD#_', redirectUri: 'https://sunchip77777-hash.github.io/torireaths/', state: 'acc_1', handle: '@pikaboo._.777' });
ok(ex.ok === true, '코드 교환 성공', ex);
ok(ex.username === 'pikaboo._.777' && ex.user_id === '17841405793187218', 'username·user_id 반환', ex.username + '/' + ex.user_id);
ok(ex.access_token === 'LONG60', '60일 장기 토큰 반환', ex.access_token);
ok(ex.long_lived === true && ex.expires_in === 5183944, 'long_lived·expires_in', ex.expires_in);
ok(/^\d{4}-\d{2}-\d{2}T/.test(ex.expires_at || ''), 'expires_at ISO', ex.expires_at);
var exPost = lastCall('/oauth/access_token');
var exBody = bodyOf(exPost);
ok(exPost.opts.method === 'post' && exBody.client_id === '902729716232754' && exBody.client_secret === 'SECRET_TEST', '코드 교환 POST 파라미터', exBody);
ok(exBody.grant_type === 'authorization_code' && exBody.code === 'AQD' && exBody.redirect_uri === 'https://sunchip77777-hash.github.io/torireaths/', 'grant_type·code(#_ 제거)·redirect_uri', exBody.code);
ok(callsTo('/access_token?grant_type=th_exchange_token').length === 1, '장기 토큰 교환 호출 1회');
ok(String(__props['tok:pikaboo._.777'] || '').indexOf('LONG60') > -1, '토큰을 스크립트 속성에 저장');
ok(String(__props['tok:pikaboo._.777'] || '').indexOf('SECRET_TEST') === -1, '속성에 앱 시크릿은 저장 안 함');

var ping = say({ token: 'tk', action: 'ping' });
ok(ping.ok === true && ping.threads_app_id === 'set' && ping.has_secret === 'set' && ping.tokens === 1, 'ping 상태', ping);

/* ---------- 3) 글자 수 제한 ---------- */
var longText = new Array(502).join('a');
var lt = say({ token: 'tk', action: 'publishNow', username: 'pikaboo._.777', text: longText });
ok(lt.ok === false && lt.error === 'text_too_long', '500자 넘으면 text_too_long', lt.error);
var emojiText = new Array(497).join('a') + '😀😀';   // 496 + 2*4 = 504바이트
var et = say({ token: 'tk', action: 'publishNow', username: 'pikaboo._.777', text: emojiText });
ok(et.ok === false && et.error === 'text_too_long' && et.length === 504, '이모지는 UTF-8 바이트로 계산(504)', et.length);

/* ---------- 4) publishNow: 본문 + 첫 댓글 ---------- */
var seq = 0;
ROUTES['/threads?'] = function () { seq++; return { id: 'C' + seq }; };
ROUTES['/threads_publish'] = function (call) {
  var cid = decodeURIComponent(call.url.split('creation_id=')[1].split('&')[0]);
  return { id: 'M' + cid.slice(1) };
};
resetCalls();
var pub = say({ token: 'tk', action: 'publishNow', username: 'pikaboo._.777', text: '본문입니다', replyText: '첫 댓글입니다', postId: 'post_1' });
ok(pub.ok === true, '본문 발행 성공', pub);
ok(/^M\d+$/.test(pub.thread_id || ''), 'thread_id 반환', pub.thread_id);
ok(pub.url === 'https://www.threads.net/@pikaboo._.777/post/' + pub.thread_id, '게시물 주소', pub.url);
ok(pub.reply_ok === true && /^M\d+$/.test(pub.reply_id || ''), '첫 댓글 발행 성공', pub.reply_id);
var containers = callsTo('/threads?');
ok(containers.length === 2, '컨테이너 2개 생성', containers.length);
ok(containers[0].url.indexOf('media_type=TEXT') > -1 && containers[0].url.indexOf('text=' + encodeURIComponent('본문입니다')) > -1, '본문 컨테이너 파라미터', containers[0].url);
ok(containers[1].url.indexOf('reply_to_id=' + encodeURIComponent('M1')) > -1, '댓글 컨테이너에 reply_to_id(본문 글)', containers[1].url);
ok(callsTo('/threads_publish').length === 2, 'publish 2회');

/* ---------- 5) refreshToken ---------- */
var rf = say({ token: 'tk', action: 'refreshToken', username: 'pikaboo._.777' });
ok(rf.ok === true && rf.access_token === undefined && rf.expires_at, '토큰 갱신', rf);
ok(String(__props['tok:pikaboo._.777']).indexOf('LONG60_NEW') > -1, '갱신 토큰 저장');

/* ---------- 6) 예약 발행 → pump ---------- */
var now = Date.now();
var sch = say({
  token: 'tk', action: 'schedulePublish', username: 'pikaboo._.777',
  text: '예약 본문', replyText: '예약 댓글', postId: 'post_r1',
  atMs: now - 3000, commentAtMs: now - 1000
});
ok(sch.ok === true && sch.job_id && sch.reply_job_id, '예약 등록(본문+댓글 2잡)', sch);
var q1 = say({ token: 'tk', action: 'queueStatus' });
ok(q1.ok === true && q1.jobs.length === 2, '큐에 2건', q1.jobs.length);
ok(q1.jobs[0].status === 'pending' && q1.jobs[1].status === 'pending', '둘 다 pending');
var pump = say({ token: 'tk', action: 'pump' });
ok(pump.ok === true && pump.done === 2, 'pump가 본문·댓글 발행', pump);
var q2 = say({ token: 'tk', action: 'queueStatus' });
var bodyJob = q2.jobs.filter(function (j) { return j.kind === 'body'; })[0];
var replyJob = q2.jobs.filter(function (j) { return j.kind === 'reply'; })[0];
ok(bodyJob.status === 'done' && bodyJob.thread_id, '예약 본문 done + thread_id', bodyJob);
ok(bodyJob.url.indexOf('post/') > -1, '예약 발행 주소', bodyJob.url);
ok(replyJob.status === 'done' && replyJob.thread_id, '예약 댓글 done', replyJob);

/* ---------- 7) 취소 ---------- */
var sch2 = say({ token: 'tk', action: 'schedulePublish', username: 'pikaboo._.777', text: '나중 글', postId: 'post_r2', atMs: Date.now() + 600000 });
ok(sch2.ok === true, '미래 예약 등록');
var cc = say({ token: 'tk', action: 'cancelJob', postId: 'post_r2' });
ok(cc.ok === true && cc.canceled === 1, 'postId로 취소', cc);
var q3 = say({ token: 'tk', action: 'queueStatus' });
var canceled = q3.jobs.filter(function (j) { return j.postId === 'post_r2'; })[0];
ok(canceled.status === 'canceled', '취소 상태 반영', canceled.status);

/* ---------- 8) 발행 실패 경로 ---------- */
ROUTES['/threads_publish'] = { error: { message: 'boom', code: 1 } };
resetCalls();
var fail = say({ token: 'tk', action: 'publishNow', username: 'pikaboo._.777', text: '실패할 글' });
ok(fail.ok === false && fail.error === 'publish_failed', 'publish 실패 시 publish_failed', fail.error);
ok(callsTo('/threads_publish').length === 3, 'publish 3회 재시도', callsTo('/threads_publish').length);
ROUTES['/threads_publish'] = function (call) {
  var cid = decodeURIComponent(call.url.split('creation_id=')[1].split('&')[0]);
  return { id: 'M' + cid.slice(1) };
};

/* ---------- 9) 목록·해제 ---------- */
var lt2 = say({ token: 'tk', action: 'listTokens' });
ok(lt2.ok === true && lt2.tokens.length === 1 && lt2.tokens[0].username === 'pikaboo._.777', '토큰 목록', lt2.tokens);
ok(lt2.tokens[0].access_token === undefined, '목록에는 토큰 값 미노출');
var fg = say({ token: 'tk', action: 'forgetToken', username: 'pikaboo._.777' });
ok(fg.ok === true, '토큰 삭제');
ok(say({ token: 'tk', action: 'listTokens' }).tokens.length === 0, '삭제 후 목록 0');
var nl = say({ token: 'tk', action: 'publishNow', username: 'pikaboo._.777', text: '연결 안 된 계정' });
ok(nl.ok === false && nl.error === 'account_not_linked', '연결 안 된 계정은 account_not_linked', nl.error);

/* ---------- 10) 트리거 ---------- */
var tr1 = say({ token: 'tk', action: 'installTrigger' });
ok(tr1.ok === true && tr1.already === false, '트리거 설치', tr1);
var tr2 = say({ token: 'tk', action: 'installTrigger' });
ok(tr2.already === true, '이미 있으면 중복 설치 안 함', tr2);

/* ---------- 11) 쿠팡 레거시 경로 ---------- */
var cg1 = say({ token: 'tk', productId: '7665388276', itemId: '20432942876' });
ok(cg1.ok === false && cg1.error === 'keys_not_set', '쿠팡 키 없으면 keys_not_set', cg1.error);
__props.COUPANG_ACCESS_KEY = 'AK';
__props.COUPANG_SECRET_KEY = 'SK';
ROUTES['api-gateway.coupang.com'] = { data: [{ shortenUrl: 'https://link.coupang.com/a/test', landingUrl: 'https://www.coupang.com/vp/products/7665388276' }] };
var cg2 = say({ token: 'tk', productId: '7665388276', itemId: '20432942876' });
ok(cg2.ok === true && cg2.shortenUrl === 'https://link.coupang.com/a/test', '쿠팡 단축 링크(레거시 action 없음)', cg2);
var cg3 = say({ token: 'tk', action: 'coupang', productId: '7665388276' });
ok(cg3.ok === true, 'action=coupang 명시', cg3.ok);

/* ---------- 12) GET 요청도 동작 ---------- */
var g = JSON.parse(doGet({ parameter: { token: 'tk', action: 'ping' } }).getContent());
ok(g.ok === true && g.service === 'torireaths-relay', 'doGet(parameter) 동작', g.service);

/* ---------- 13) 모르는 action ---------- */
var un = say({ token: 'tk', action: 'nope' });
ok(un.ok === false && un.error === 'unknown_action', '모르는 action', un.error);

__logs.push('FAILED_COUNT=' + (globalThis.__failed || 0));
