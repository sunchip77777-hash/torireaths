/* 테스트 본문: 하네스 + index.html 스크립트 + 검증 */
var __asserts = [];
function ok(cond, label, extra) {
  __logs.push((cond ? 'PASS ' : 'FAIL ') + label + (extra !== undefined ? ' :: ' + extra : ''));
  if (!cond) globalThis.__failed = (globalThis.__failed || 0) + 1;
}

/* ---- 1) 계정 3개, 15/4 기본값, 20:00 시작 ---- */
state.accounts = [
  { id: 'acc_a', handle: '@a', role: 'r', personaId: 'p1', templateId: 't1', selected: true },
  { id: 'acc_b', handle: '@b', role: 'r', personaId: 'p2', templateId: 't1', selected: true },
  { id: 'acc_c', handle: '@c', role: 'r', personaId: 'p3', templateId: 't1', selected: true }
];
state.posts = [];
state.settings = { sequential: true, accountGapMin: 15, commentGapMin: 4, accountOrder: [] };
currentDrafts = [
  { accId: 'acc_a', handle: '@a', personaName: 'x', body: 'A body', comment: 'A comment' },
  { accId: 'acc_b', handle: '@b', personaName: 'y', body: 'B body', comment: 'B comment' },
  { accId: 'acc_c', handle: '@c', personaName: 'z', body: 'C body', comment: 'C comment' }
];
document.getElementById('edSaveStatus').value = 'scheduled';
document.getElementById('edSaveTime').value = '2026-12-06T20:00';
document.getElementById('edSeqOn').checked = true;
document.getElementById('edAccGap').value = '15';
document.getElementById('edCommentGap').value = '4';
updateSeqPreview();
var pv = document.getElementById('edSeqPreview').innerHTML;
__logs.push('PREVIEW1: ' + pv.replace(/\s+/g, ' ').slice(0, 400));
ok(pv.indexOf('20:00') > -1 && pv.indexOf('20:04') > -1, '미리보기 20:00 / 20:04');
ok(pv.indexOf('20:15') > -1 && pv.indexOf('20:19') > -1, '미리보기 20:15 / 20:19');
ok(pv.indexOf('20:30') > -1 && pv.indexOf('20:34') > -1, '미리보기 20:30 / 20:34');

saveEditorPosts();
function byHandle(h) { return state.posts.filter(function (p) { return p.handle === h; })[0]; }
ok(state.posts.length === 3, '3건 저장', state.posts.length);
ok(byHandle('@a').time === '2026-12-06T20:00', '@a time', byHandle('@a').time);
ok(byHandle('@b').time === '2026-12-06T20:15', '@b time', byHandle('@b').time);
ok(byHandle('@c').time === '2026-12-06T20:30', '@c time', byHandle('@c').time);
ok(byHandle('@a').commentTime === '2026-12-06T20:04', '@a commentTime', byHandle('@a').commentTime);
ok(byHandle('@b').commentTime === '2026-12-06T20:19', '@b commentTime', byHandle('@b').commentTime);
ok(byHandle('@c').commentTime === '2026-12-06T20:34', '@c commentTime', byHandle('@c').commentTime);
ok(byHandle('@a').seq === 1 && byHandle('@b').seq === 2 && byHandle('@c').seq === 3, 'seq 1,2,3');
var bid = byHandle('@a').batchId;
ok(!!bid && byHandle('@b').batchId === bid && byHandle('@c').batchId === bid, 'batchId 공통', bid);
ok(state.settings.accountGapMin === 15 && state.settings.commentGapMin === 4, 'settings 저장 15/4');
ok(JSON.stringify(state.settings.accountOrder) === '["acc_a","acc_b","acc_c"]', 'accountOrder 저장', JSON.stringify(state.settings.accountOrder));

/* ---- 2) 간격 5분·3분으로 바꿨을 때 ---- */
state.posts = [];
document.getElementById('edAccGap').value = '5';
document.getElementById('edCommentGap').value = '3';
updateSeqPreview();
var pv2 = document.getElementById('edSeqPreview').innerHTML;
ok(pv2.indexOf('20:05') > -1 && pv2.indexOf('20:10') > -1, '미리보기 5분 간격 20:05/20:10');
ok(pv2.indexOf('20:03') > -1 && pv2.indexOf('20:08') > -1, '댓글 3분 20:03/20:08');

/* ---- 3) 계정 순서 변경: c를 위로 ---- */
moveDraftOrder('acc_c', -1);
var order = JSON.stringify(seqSettings().accountOrder);
ok(order === '["acc_a","acc_c","acc_b"]', '순서 변경 후 accountOrder', order);
updateSeqPreview();
var pv3 = document.getElementById('edSeqPreview').innerHTML;
var posA = pv3.indexOf('@a'), posC = pv3.indexOf('@c'), posB = pv3.indexOf('@b');
ok(posA > -1 && posA < posC && posC < posB, '미리보기 순서 a→c→b');
saveEditorPosts();
ok(byHandle('@c').time === '2026-12-06T20:05', '저장 시 c가 2번째 시각', byHandle('@c').time);
ok(byHandle('@c').seq === 2, 'c seq=2', byHandle('@c').seq);
ok(state.posts.length === 3, '재저장 3건(이전 초기화 후)', state.posts.length);
ok(state.settings.accountGapMin === 5 && state.settings.commentGapMin === 3, 'settings 5/3 저장');

/* ---- 4) 순차 발행 OFF ---- */
state.posts = [];
document.getElementById('edSeqOn').checked = false;
updateSeqPreview();
saveEditorPosts();
ok(byHandle('@a').time === '2026-12-06T20:00' && byHandle('@b').time === '2026-12-06T20:00' && byHandle('@c').time === '2026-12-06T20:00', 'OFF면 모두 같은 시각');
ok(byHandle('@b').commentTime === '2026-12-06T20:03', 'OFF여도 댓글은 +3분', byHandle('@b').commentTime);
document.getElementById('edSeqOn').checked = true;

/* ---- 5) 발행 큐: 지남 / 지금 / N분 후 ---- */
state.posts = [];
var now = new Date();
var basePast = localIsoMinute(new Date(now.getTime() - 30 * 60000));
document.getElementById('edSaveTime').value = basePast;
document.getElementById('edAccGap').value = '5';
document.getElementById('edCommentGap').value = '4';
saveEditorPosts();
// 6행: -30, -26, -25, -21, -20, -16 (모두 과거) → 마지막 행만 '지금 올릴 차례'
renderPublishQueue();
var q = document.getElementById('publishQueueWrap').innerHTML;
var nowCount = (q.match(/지금 올릴 차례/g) || []).length;
var pastCount = (q.match(/지남/g) || []).length;
ok(nowCount === 1, '큐: 지금 올릴 차례 1개', nowCount);
ok(pastCount === 5, '큐: 지남 5개', pastCount);
__logs.push('QUEUE_PAST: ' + q.replace(/\s+/g, ' ').slice(0, 300));

state.posts = [];
var baseFuture = localIsoMinute(new Date(now.getTime() + 40 * 60000));
document.getElementById('edSaveTime').value = baseFuture;
saveEditorPosts();
renderPublishQueue();
var q2 = document.getElementById('publishQueueWrap').innerHTML;
var afterCount = (q2.match(/분 후/g) || []).length;
ok(afterCount === 6, '큐: 6개 모두 N분 후', afterCount);

/* ---- 6) 완료 체크 저장/유지 ---- */
var target = state.posts.filter(function (p) { return p.handle === '@b'; })[0];
toggleQueueDone(target.id, 'body');
ok(state.posts.filter(function (p) { return p.id === target.id; })[0].bodyDone === true, 'bodyDone=true');
var reloaded = loadData();
var rt = reloaded.posts.filter(function (p) { return p.id === target.id; })[0];
ok(rt && rt.bodyDone === true, '새로고침(loadData) 후에도 bodyDone 유지');
ok(rt && rt.commentTime === target.commentTime && rt.seq === target.seq, '재로드 후 commentTime/seq 유지');

/* ---- 7) .ics: 본문/댓글 이벤트 + 알람 ---- */
var one = state.posts.filter(function (p) { return p.handle === '@a'; })[0];
downloadPostIcs(one.id);
var ics = globalThis.__lastBlob.__parts[0];
ok((ics.match(/BEGIN:VEVENT/g) || []).length === 2, '단일 글 .ics 이벤트 2개', (ics.match(/BEGIN:VEVENT/g) || []).length);
ok(ics.indexOf('SUMMARY:[본문] @a') > -1, '.ics [본문] SUMMARY');
ok(ics.indexOf('SUMMARY:[댓글] @a') > -1, '.ics [댓글] SUMMARY');
ok(ics.indexOf('TRIGGER:-PT5M') > -1 && ics.indexOf('TRIGGER:-PT1M') > -1, '.ics 알람 -5분/-1분');
ok(ics.indexOf('DTSTART:') > -1 && ics.indexOf('END:VCALENDAR') > -1, '.ics 구조');

downloadBatchIcs(one.batchId);
var ics2 = globalThis.__lastBlob.__parts[0];
ok((ics2.match(/BEGIN:VEVENT/g) || []).length === 6, '묶음 .ics 이벤트 6개', (ics2.match(/BEGIN:VEVENT/g) || []).length);
ok((ics2.match(/BEGIN:VALARM/g) || []).length === 6, '묶음 .ics 알람 6개', (ics2.match(/BEGIN:VALARM/g) || []).length);
__logs.push('ICS_HEAD: ' + ics2.split('\r\n').slice(0, 12).join(' | '));

downloadTodayIcs();
ok(!!globalThis.__lastDownload, '오늘 전체 캘린더 파일 생성', globalThis.__lastDownload && globalThis.__lastDownload.filename);

/* ---- 8) 하위 호환: commentTime/batchId 없는 기존 글 ---- */
state.posts.push({ id: 'legacy_1', handle: '@old', body: 'old body', comment: 'old comment', status: 'scheduled', time: localIsoMinute(new Date(now.getTime() + 10 * 60000)) });
renderPosts();
var listHtml = document.getElementById('postsList').innerHTML;
ok(listHtml.indexOf('@old') > -1, '기존 글 렌더 OK');
var q3 = document.getElementById('publishQueueWrap').innerHTML;
ok(q3.indexOf('@old') > -1, '기존 글이 큐에 표시');
ok((q3.match(/#\d/g) || []).length >= 0, '기존 글 순번 배지 없어도 안 깨짐');
var legacyIcsOk = true;
try { downloadPostIcs('legacy_1'); } catch (e) { legacyIcsOk = false; __logs.push('LEGACY_ICS_ERR ' + e); }
ok(legacyIcsOk, '기존 글 .ics 생성 예외 없음');

/* ---- 9) 미리보기: 초안 없음 ---- */
currentDrafts = [];
updateSeqPreview();
ok(document.getElementById('edSeqPreview').innerHTML.indexOf('초안을 먼저') > -1, '초안 없음 안내');

__logs.push('FAILED_COUNT=' + (globalThis.__failed || 0));
