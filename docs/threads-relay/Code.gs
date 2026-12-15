/**
 * 토리레쓰 중계 서버 (Google Apps Script) — v9
 *
 * 토리레쓰 앱이 이 주소로 요청을 보내면
 *  1) 스레드 OAuth 인증 코드 → 60일 장기 토큰 교환·보관·갱신
 *  2) 보관함 글의 즉시 발행 / 예약 발행(본문 + 첫 댓글)
 *  3) (예전 기능) 쿠팡 파트너스 내 단축 링크 발급
 * 을 해 줍니다.
 *
 * 앱 시크릿·쿠팡 키는 이 스크립트의 '스크립트 속성'에만 저장되고
 * 토리레쓰 페이지·깃허브에는 들어가지 않습니다.
 *
 * 설치
 * 1) https://script.google.com → 새 프로젝트 (이름 예: 토리레쓰 중계)
 * 2) 이 파일 전체를 Code.gs 에 붙여넣기
 * 3) 프로젝트 설정 → 스크립트 속성에 추가
 *      THREADS_APP_ID     = 902729716232754            (Meta 앱 → Threads 앱 ID)
 *      THREADS_APP_SECRET = (Meta 앱 → Threads 앱 시크릿)
 *      PROXY_TOKEN        = (아무 비밀 문자열, 예: tori-8f3k2 — 토리레쓰 '중계 토큰'에 같은 값)
 *      COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY = (쿠팡 링크도 쓸 때만)
 * 4) 배포 → 새 배포 → 유형 '웹 앱' / 실행 계정 '나' / 액세스 권한 '모든 사용자'
 *    → 나온 주소(.../exec)를 토리레쓰 설정의 '스레드 중계 주소'에 붙여넣기
 * 5) 예약 발행까지 자동으로 돌리려면 편집기에서 setup() 을 한 번 실행
 *    (1분마다 pumpSchedule 을 도는 트리거가 생깁니다. 권한 승인 창이 뜨면 허용)
 *
 * 점검(브라우저 주소창): .../exec?token=내토큰&action=ping
 */

var PRIVATE_DEFAULTS = {};   // 비공개 사본에는 이 줄이 앱 ID·시크릿이 채워진 객체로 바뀝니다

var GRAPH = 'https://graph.threads.com';
var COUPANG_HOST = 'https://api-gateway.coupang.com';
var COUPANG_PATH = '/v2/providers/affiliate_open_api/apis/openapi/v1/deeplink';
var TEXT_LIMIT = 500;
var MAX_PUMP = 20;
var MAX_JOBS = 120;

/* ---------- 입출력 ---------- */
function doGet(e) { return handle_(params_(e)); }
function doPost(e) { return handle_(params_(e)); }

function params_(e) {
  var p = {};
  try {
    if (e && e.postData && e.postData.contents) p = JSON.parse(e.postData.contents) || {};
  } catch (err) {
    p = {};
  }
  if (e && e.parameter) for (var k in e.parameter) p[k] = e.parameter[k];
  return p;
}

function handle_(p) {
  try {
    var need = cfg_('PROXY_TOKEN');
    if (need && String(p.token || '') !== String(need)) return json_({ ok: false, error: 'token_mismatch' });
    var action = String(p.action || '');
    if (!action) return json_(coupangDeeplink_(p));
    return json_(route_(action, p));
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function route_(action, p) {
  if (action === 'ping') return ping_();
  if (action === 'exchangeCode') return exchangeCode_(p);
  if (action === 'refreshToken') return refreshToken_(p);
  if (action === 'listTokens') return listTokens_();
  if (action === 'forgetToken') return forgetToken_(p);
  if (action === 'publishNow') return publishNow_(p);
  if (action === 'schedulePublish') return schedulePublish_(p);
  if (action === 'cancelJob') return cancelJob_(p);
  if (action === 'queueStatus') return queueStatus_();
  if (action === 'pump') return pumpSchedule_();
  if (action === 'installTrigger') return installTrigger_();
  if (action === 'coupang') return coupangDeeplink_(p);
  return { ok: false, error: 'unknown_action' };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function enc_(v) { return encodeURIComponent(String(v == null ? '' : v)); }

function props_() { return PropertiesService.getScriptProperties(); }

function cfg_(key) {
  var v = props_().getProperty(key);
  if (v) return v;
  return (PRIVATE_DEFAULTS && PRIVATE_DEFAULTS[key]) ? String(PRIVATE_DEFAULTS[key]) : '';
}

function textBytes_(s) {
  var t = String(s || '');
  var n = 0;
  for (var i = 0; i < t.length; i++) {
    var c = t.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; } else n += 1;
  }
  return n;
}

/* ---------- 토큰 보관 ---------- */
function tokKey_(username) { return 'tok:' + String(username || '').replace(/^@/, '').toLowerCase(); }

function saveToken_(rec) {
  props_().setProperty(tokKey_(rec.username), JSON.stringify(rec));
}

function getToken_(username) {
  var raw = props_().getProperty(tokKey_(username));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (err) { return null; }
}

function ping_() {
  var jobs = jobIds_();
  return {
    ok: true,
    service: 'torireaths-relay',
    version: '9',
    threads_app_id: cfg_('THREADS_APP_ID') ? 'set' : 'missing',
    has_secret: cfg_('THREADS_APP_SECRET') ? 'set' : 'missing',
    tokens: listTokens_().tokens.length,
    jobs: jobs.length,
    now: new Date().toISOString()
  };
}

/* ---------- 1) OAuth ---------- */
function exchangeCode_(p) {
  var code = String(p.code || '').replace(/#.*$/, '').trim();
  if (!code) return { ok: false, error: 'code_required' };
  var appId = cfg_('THREADS_APP_ID');
  var secret = cfg_('THREADS_APP_SECRET');
  if (!appId || !secret) return { ok: false, error: 'threads_keys_not_set' };

  var shortRes = httpJson_(GRAPH + '/oauth/access_token', 'post', {
    client_id: appId,
    client_secret: secret,
    grant_type: 'authorization_code',
    redirect_uri: String(p.redirectUri || ''),
    code: code
  });
  if (!shortRes || !shortRes.access_token) return { ok: false, error: 'code_exchange_failed', detail: shortRes };

  var shortToken = shortRes.access_token;
  var userId = String(shortRes.user_id || '');

  var longRes = httpJson_(
    GRAPH + '/access_token?grant_type=th_exchange_token&client_secret=' + enc_(secret) +
    '&access_token=' + enc_(shortToken), 'get');
  var token = (longRes && longRes.access_token) ? longRes.access_token : shortToken;
  var expiresIn = (longRes && longRes.expires_in) ? Number(longRes.expires_in) : 3600;
  var longLived = !!(longRes && longRes.access_token);

  var me = httpJson_(GRAPH + '/v1.0/me?fields=id,username&access_token=' + enc_(token), 'get');
  var username = (me && me.username) ? String(me.username) : '';
  if (!username) return { ok: false, error: 'profile_failed', detail: me || longRes };
  var meVerified = false;
  if (me && me.id) {
    userId = String(me.id);
    meVerified = true;
  }

  var now = Date.now();
  var rec = {
    username: username,
    user_id: userId,
    me_verified: meVerified,
    access_token: token,
    expires_at: new Date(now + expiresIn * 1000).toISOString(),
    updated_at: new Date(now).toISOString(),
    long_lived: longLived,
    handle: String(p.handle || '')
  };
  saveToken_(rec);
  return {
    ok: true,
    access_token: token,
    user_id: userId,
    username: username,
    expires_in: expiresIn,
    expires_at: rec.expires_at,
    long_lived: longLived,
    refresh_error: longRes && longRes.error ? 'long_token_failed' : ''
  };
}

function refreshToken_(p) {
  var rec = getToken_(p.username);
  if (!rec) return { ok: false, error: 'token_not_found' };
  var res = httpJson_(GRAPH + '/refresh_access_token?grant_type=th_refresh_token&access_token=' + enc_(rec.access_token), 'get');
  if (!res || !res.access_token) return { ok: false, error: 'refresh_failed', detail: res };
  rec.access_token = res.access_token;
  rec.expires_at = new Date(Date.now() + Number(res.expires_in || 5184000) * 1000).toISOString();
  rec.updated_at = new Date().toISOString();
  rec.long_lived = true;
  saveToken_(rec);
  return { ok: true, username: rec.username, expires_in: Number(res.expires_in || 0), expires_at: rec.expires_at };
}

function listTokens_() {
  var all = props_().getProperties();
  var out = [];
  for (var k in all) {
    if (k.indexOf('tok:') !== 0) continue;
    try {
      var r = JSON.parse(all[k]);
      out.push({
        username: r.username,
        user_id: r.user_id,
        expires_at: r.expires_at,
        updated_at: r.updated_at,
        handle: r.handle || ''
      });
    } catch (err) {}
  }
  out.sort(function (a, b) { return String(a.username) < String(b.username) ? -1 : 1; });
  return { ok: true, tokens: out };
}

function forgetToken_(p) {
  var key = tokKey_(p.username);
  if (!props_().getProperty(key)) return { ok: false, error: 'token_not_found' };
  props_().deleteProperty(key);
  return { ok: true, username: String(p.username || '').replace(/^@/, '') };
}

/* ---------- 2) 발행 ---------- */
function ensureToken_(username) {
  var rec = getToken_(username);
  if (!rec) return null;
  var left = new Date(rec.expires_at).getTime() - Date.now();
  if (left < 7 * 86400000) {
    var r = refreshToken_(rec);
    if (r && r.ok) rec = getToken_(rec.username) || rec;
  }
  return rec;
}

function ensureUserId_(rec, force) {
  if (!force && rec.user_id && rec.me_verified) return rec.user_id;
  var me = httpJson_(GRAPH + '/v1.0/me?fields=id,username&access_token=' + enc_(rec.access_token), 'get');
  if (me && me.id) {
    rec.user_id = String(me.id);
    rec.me_verified = true;
    if (me.username) rec.username = String(me.username);
    saveToken_(rec);
  }
  return rec.user_id || '';
}

function postUrl_(rec, threadId) {
  return 'https://www.threads.net/@' + rec.username + '/post/' + threadId;
}

/* 본문 1건 → 스레드 미디어 1건 (replyToId 있으면 답글) */
function publishOne_(rec, text, replyToId) {
  var userId = ensureUserId_(rec, false);
  if (!userId) return { ok: false, error: 'user_id_missing' };
  var url = GRAPH + '/v1.0/' + userId + '/threads?media_type=TEXT&text=' + enc_(text) +
    (replyToId ? '&reply_to_id=' + enc_(replyToId) : '') +
    '&access_token=' + enc_(rec.access_token);
  var container = httpJson_(url, 'post');
  if ((!container || !container.id) && container && container.error && container.error.code === 100) {
    userId = ensureUserId_(rec, true);
    if (userId) {
      url = GRAPH + '/v1.0/' + userId + '/threads?media_type=TEXT&text=' + enc_(text) +
        (replyToId ? '&reply_to_id=' + enc_(replyToId) : '') +
        '&access_token=' + enc_(rec.access_token);
      container = httpJson_(url, 'post');
    }
  }
  if (!container || !container.id) return { ok: false, error: 'container_failed', detail: container };
  var media = publishContainer_(userId, rec.access_token, container.id);
  if (!media || !media.id) return { ok: false, error: 'publish_failed', detail: media, creation_id: container.id };
  return { ok: true, thread_id: String(media.id) };
}

function publishContainer_(userId, token, creationId) {
  var res = null;
  for (var i = 0; i < 3; i++) {
    res = httpJson_(GRAPH + '/v1.0/' + userId + '/threads_publish?creation_id=' + enc_(creationId) + '&access_token=' + enc_(token), 'post');
    if (res && res.id) return res;
    if (i < 2) Utilities.sleep(4000);
  }
  return res;
}

function publishNow_(p) {
  var text = String(p.text || '').trim();
  var replyText = String(p.replyText || '').trim();
  if (!text) return { ok: false, error: 'text_required' };
  if (textBytes_(text) > TEXT_LIMIT) return { ok: false, error: 'text_too_long', length: textBytes_(text) };
  if (replyText && textBytes_(replyText) > TEXT_LIMIT) return { ok: false, error: 'reply_too_long', length: textBytes_(replyText) };
  var rec = ensureToken_(p.username);
  if (!rec) return { ok: false, error: 'account_not_linked' };

  var main = publishOne_(rec, text, '');
  if (!main.ok) return main;
  var out = {
    ok: true,
    username: rec.username,
    thread_id: main.thread_id,
    url: postUrl_(rec, main.thread_id)
  };
  if (replyText) {
    var rep = publishOne_(rec, replyText, main.thread_id);
    out.reply_ok = !!rep.ok;
    out.reply_id = rep.ok ? rep.thread_id : '';
    if (!rep.ok) {
      out.reply_error = rep.error;
      out.reply_detail = rep.detail;
    }
  }
  return out;
}

/* ---------- 3) 예약 발행 ---------- */
function jobIds_() {
  var raw = props_().getProperty('jobs');
  if (!raw) return [];
  try {
    var arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (err) {
    return [];
  }
}

function saveJobIds_(ids) {
  props_().setProperty('jobs', JSON.stringify(ids.slice(-MAX_JOBS)));
}

function getJob_(id) {
  var raw = props_().getProperty('job:' + id);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (err) { return null; }
}

function saveJob_(job) {
  props_().setProperty('job:' + job.id, JSON.stringify(job));
  var ids = jobIds_();
  if (ids.indexOf(job.id) < 0) {
    ids.push(job.id);
    saveJobIds_(ids);
  }
}

function newJobId_() {
  return 'job_' + Date.now() + '_' + Math.floor(Math.random() * 1e9).toString(36);
}

function schedulePublish_(p) {
  var text = String(p.text || '').trim();
  if (!text) return { ok: false, error: 'text_required' };
  if (textBytes_(text) > TEXT_LIMIT) return { ok: false, error: 'text_too_long', length: textBytes_(text) };
  var replyText = String(p.replyText || '').trim();
  if (replyText && textBytes_(replyText) > TEXT_LIMIT) return { ok: false, error: 'reply_too_long' };
  var atMs = Number(p.atMs || 0);
  if (!atMs || isNaN(atMs)) return { ok: false, error: 'time_required' };
  var rec = ensureToken_(p.username);
  if (!rec) return { ok: false, error: 'account_not_linked' };

  var body = {
    id: newJobId_(),
    kind: 'body',
    username: rec.username,
    postId: String(p.postId || ''),
    text: text,
    atMs: atMs,
    status: 'pending',
    created_at: Date.now(),
    thread_id: '',
    url: ''
  };
  saveJob_(body);

  var commentMs = Number(p.commentAtMs || 0);
  var replyId = '';
  if (replyText && commentMs > atMs) {
    var reply = {
      id: newJobId_(),
      kind: 'reply',
      username: rec.username,
      postId: String(p.postId || ''),
      parentId: body.id,
      text: replyText,
      atMs: commentMs,
      status: 'pending',
      created_at: Date.now(),
      thread_id: ''
    };
    saveJob_(reply);
    replyId = reply.id;
  } else if (replyText) {
    body.replyText = replyText;    // 댓글 시각이 없거나 본문보다 앞서면 본문 발행 직후 함께
    saveJob_(body);
  }

  return {
    ok: true,
    job_id: body.id,
    reply_job_id: replyId,
    at: new Date(atMs).toISOString(),
    atMs: atMs,
    username: rec.username
  };
}

function cancelJob_(p) {
  var ids = jobIds_();
  var n = 0;
  for (var i = 0; i < ids.length; i++) {
    var job = getJob_(ids[i]);
    if (!job || job.status !== 'pending') continue;
    var matchById = p.jobId && job.id === p.jobId;
    var matchByPost = p.postId && job.postId === String(p.postId);
    if (!matchById && !matchByPost) continue;
    job.status = 'canceled';
    job.finished_at = new Date().toISOString();
    saveJob_(job);
    n++;
  }
  return { ok: true, canceled: n };
}

function queueStatus_() {
  var ids = jobIds_();
  var out = [];
  for (var i = 0; i < ids.length; i++) {
    var job = getJob_(ids[i]);
    if (!job) continue;
    out.push({
      id: job.id,
      kind: job.kind,
      postId: job.postId,
      username: job.username,
      status: job.status,
      atMs: job.atMs,
      at_iso: new Date(Number(job.atMs || 0)).toISOString(),
      thread_id: job.thread_id || '',
      url: job.url || '',
      error: job.error || '',
      finished_at: job.finished_at || ''
    });
  }
  out.sort(function (a, b) { return (a.atMs || 0) - (b.atMs || 0); });
  return { ok: true, jobs: out, now: new Date().toISOString() };
}

function pumpSchedule_() {
  var now = Date.now();
  var ids = jobIds_();
  var done = 0, failed = 0, skipped = 0;
  for (var i = 0; i < ids.length && done + failed < MAX_PUMP; i++) {
    var job = getJob_(ids[i]);
    if (!job || job.status !== 'pending') continue;
    if (Number(job.atMs || 0) > now) continue;

    if (job.kind === 'reply') {
      var parent = job.parentId ? getJob_(job.parentId) : null;
      if (!parent) {
        job.status = 'failed';
        job.error = 'parent_missing';
        job.finished_at = new Date().toISOString();
        saveJob_(job);
        failed++;
        continue;
      }
      if (parent.status === 'failed' || parent.status === 'canceled') {
        job.status = 'canceled';
        job.error = 'parent_failed';
        job.finished_at = new Date().toISOString();
        saveJob_(job);
        continue;
      }
      if (parent.status !== 'done' || !parent.thread_id) { skipped++; continue; }
    }

    job.status = 'running';
    job.started_at = new Date().toISOString();
    saveJob_(job);

    var rec = ensureToken_(job.username);
    var res;
    if (!rec) {
      res = { ok: false, error: 'account_not_linked' };
    } else if (job.kind === 'reply') {
      var pj = getJob_(job.parentId);
      res = publishOne_(rec, job.text, pj.thread_id);
    } else {
      res = publishOne_(rec, job.text, '');
      if (res.ok && job.replyText) {
        var rep = publishOne_(rec, job.replyText, res.thread_id);
        job.reply_ok = !!rep.ok;
        job.reply_id = rep.ok ? rep.thread_id : '';
        if (!rep.ok) job.reply_error = rep.error;
      }
    }

    if (res.ok) {
      job.status = 'done';
      job.thread_id = res.thread_id;
      job.url = postUrl_(rec, res.thread_id);
      done++;
    } else {
      job.status = 'failed';
      job.error = res.error || 'failed';
      job.detail = res.detail || null;
      failed++;
    }
    job.finished_at = new Date().toISOString();
    saveJob_(job);
  }
  return { ok: true, done: done, failed: failed, waiting: skipped, now: new Date(now).toISOString() };
}

/* ---------- 예약 트리거 ---------- */
function setup() {
  installTrigger_();
}

function installTrigger_() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'pumpSchedule') {
      return { ok: true, already: true, triggers: existing.length };
    }
  }
  ScriptApp.newTrigger('pumpSchedule').timeBased().everyMinutes(1).create();
  return { ok: true, already: false, triggers: ScriptApp.getProjectTriggers().length };
}

/* 예약 발행 트리거가 부르는 함수 */
function pumpSchedule() {
  try { pumpSchedule_(); } catch (err) {}
}

/* ---------- 쿠팡 링크 (v6.1 그대로) ---------- */
function coupangDeeplink_(p) {
  var out = { ok: false };
  var productId = String(p.productId || '').replace(/[^0-9]/g, '');
  var itemId = String(p.itemId || '').replace(/[^0-9]/g, '');
  if (!productId) {
    out.error = 'productId_required';
    return out;
  }
  var url = 'https://www.coupang.com/vp/products/' + productId + (itemId ? '?itemId=' + itemId : '');
  var res = callDeeplink_([url]);
  if (res && res.data && res.data[0] && res.data[0].shortenUrl) {
    out.ok = true;
    out.shortenUrl = res.data[0].shortenUrl;
    out.landingUrl = res.data[0].landingUrl || url;
    out.productId = productId;
    out.itemId = itemId;
  } else {
    out.error = 'no_result';
    out.raw = res;
  }
  return out;
}

function callDeeplink_(urls) {
  var access = cfg_('COUPANG_ACCESS_KEY');
  var secret = cfg_('COUPANG_SECRET_KEY');
  if (!access || !secret) throw new Error('keys_not_set');

  var method = 'POST';
  var datetime = Utilities.formatDate(new Date(), 'GMT', "yyMMdd'T'HHmmss'Z'");
  var message = datetime + method + COUPANG_PATH;
  var signature = toHex_(Utilities.computeHmacSha256Signature(message, secret));
  var authorization = 'CEA algorithm=HmacSHA256, access-key=' + access +
    ', signed-date=' + datetime + ', signature=' + signature;

  var response = UrlFetchApp.fetch(COUPANG_HOST + COUPANG_PATH, {
    method: 'post',
    contentType: 'application/json;charset=UTF-8',
    headers: { Authorization: authorization },
    payload: JSON.stringify({ coupangUrls: urls }),
    muteHttpExceptions: true
  });

  var text = response.getContentText();
  try {
    return JSON.parse(text);
  } catch (err) {
    return { httpStatus: response.getResponseCode(), body: text };
  }
}

function toHex_(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) {
    var v = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]).toString(16);
    if (v.length < 2) v = '0' + v;
    s += v;
  }
  return s;
}

/* ---------- HTTP ---------- */
function httpJson_(url, method, payload) {
  var opts = { method: method === 'post' ? 'post' : 'get', muteHttpExceptions: true };
  if (payload) opts.payload = payload;
  var res = UrlFetchApp.fetch(url, opts);
  var text = res.getContentText();
  var json = null;
  try { json = JSON.parse(text); } catch (err) { json = null; }
  if (!json) return { error: 'http_' + res.getResponseCode(), body: String(text).slice(0, 400) };
  return json;
}
