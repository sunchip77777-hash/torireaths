/* v8 검증: 보관함 선택 → 순차 발행 시간 잡기 */
var __asserts = [];
function ok(cond, label, extra) {
  __logs.push((cond ? 'PASS ' : 'FAIL ') + label + (extra !== undefined ? ' :: ' + extra : ''));
  if (!cond) globalThis.__failed = (globalThis.__failed || 0) + 1;
}
function hhmm(iso) { return String(iso || '').slice(11, 16); }
function todayStr() { return localIsoMinute(new Date()).slice(0, 10); }

state.accounts = [
  { id: 'acc_a', handle: '@a', role: 'r', personaId: 'p1', templateId: 't1' },
  { id: 'acc_b', handle: '@b', role: 'r', personaId: 'p2', templateId: 't1' },
  { id: 'acc_c', handle: '@c', role: 'r', personaId: 'p3', templateId: 't1' }
];
state.settings = { sequential: true, accountGapMin: 15, commentGapMin: 4, accountOrder: ['acc_a', 'acc_b', 'acc_c'] };
document.getElementById('page-posts').classList.add('active');

function makeThree(pastTime, status) {
  state.posts = [
    { id: 'p_a', handle: '@a', body: 'A body', comment: 'A comment', status: status, time: pastTime },
    { id: 'p_b', handle: '@b', body: 'B body', comment: 'B comment', status: status, time: pastTime },
    { id: 'p_c', handle: '@c', body: 'C body', comment: 'C comment', status: status, time: pastTime }
  ];
}
var byId = function (id) { return state.posts.filter(function (p) { return p.id === id; })[0]; };

/* ---- 1) 선택: 전체 선택 / 해제 / 필터 바꿔도 유지 / 하단 바 ---- */
makeThree(todayStr() + 'T11:33', 'draft');
renderPosts();
toggleSelectAllVisible();
ok(selectedPosts().length === 3, '전체 선택 3건', selectedPosts().length);
renderPosts();
ok(document.getElementById('selBar').classList.contains('show'), '선택 시 하단 액션 바 표시');
ok(document.getElementById('selCount').textContent === '3개 선택', '선택 개수 표시', document.getElementById('selCount').textContent);
postFilter = 'scheduled';
renderPosts();
ok(selectedPosts().length === 3, '필터(예약 대기) 바꿔도 선택 유지', selectedPosts().length);
ok(document.getElementById('selBar').classList.contains('show'), '필터 바뀌어도 액션 바 유지');
postFilter = 'all';
renderPosts();

/* ---- 2) 시트: 시작 12:25 · 15분 · 4분 ---- */
var base = todayStr() + 'T12:25';
openSeqSheet(['p_a', 'p_b', 'p_c'], { base: base });
ok(!!seqSheetState, '시트 상태 생성');
var sheet = document.getElementById('seqSheet').innerHTML;
['12:25', '12:29', '12:40', '12:44', '12:55', '12:59'].forEach(function (t) {
  ok(sheet.indexOf(t) > -1, '시트 미리보기 ' + t);
});
ok(document.getElementById('seqSheetBackdrop').classList.contains('show'), '시트 배경 표시');
ok(sheet.indexOf('@a') < sheet.indexOf('@b') && sheet.indexOf('@b') < sheet.indexOf('@c'), '미리보기 순서 a→b→c');
applySeqSheet();
ok(byId('p_a').time === base, '@a 12:25', byId('p_a').time);
ok(byId('p_b').time === todayStr() + 'T12:40', '@b 12:40', byId('p_b').time);
ok(byId('p_c').time === todayStr() + 'T12:55', '@c 12:55', byId('p_c').time);
ok(byId('p_a').commentTime === todayStr() + 'T12:29', '@a 댓글 12:29', byId('p_a').commentTime);
ok(byId('p_b').commentTime === todayStr() + 'T12:44', '@b 댓글 12:44', byId('p_b').commentTime);
ok(byId('p_c').commentTime === todayStr() + 'T12:59', '@c 댓글 12:59', byId('p_c').commentTime);
ok(byId('p_a').status === 'scheduled' && byId('p_b').status === 'scheduled' && byId('p_c').status === 'scheduled', '상태 예약 대기로 변경');
ok(byId('p_a').seq === 1 && byId('p_b').seq === 2 && byId('p_c').seq === 3, 'seq 1,2,3');
ok(byId('p_a').seqTotal === 3, 'seqTotal 3');
var bid = byId('p_a').batchId;
ok(!!bid && byId('p_b').batchId === bid && byId('p_c').batchId === bid, 'batchId 공통 발급', bid);
ok(byId('p_a').bodyDone === false && byId('p_a').commentDone === false, '완료 체크 초기화');
ok(document.getElementById('seqSheetBackdrop').classList.contains('show') === false, '적용 후 시트 닫힘');
ok(selectedPosts().length === 0, '적용 후 선택 해제');
ok(state.settings.accountGapMin === 15 && state.settings.commentGapMin === 4, '간격 settings 저장 15/4');

/* ---- 3) 오늘 큐: 6줄 (12:25/12:29/12:40/12:44/12:55/12:59) ---- */
var q = document.getElementById('publishQueueWrap').innerHTML;
['12:25', '12:29', '12:40', '12:44', '12:55', '12:59'].forEach(function (t) {
  ok(q.indexOf(t) > -1, '큐에 ' + t);
});
ok((q.match(/class="queue-row/g) || []).length === 6, '큐 6줄', (q.match(/class="queue-row/g) || []).length);

/* ---- 4) 계정 순서 바꾸면 재계산 (c를 두 번 위로) ---- */
makeThree(todayStr() + 'T11:33', 'draft');
state.posts.forEach(function (p) { p.batchId = 'old_batch'; });
openSeqSheet(['p_a', 'p_b', 'p_c'], { base: base });
seqMoveHandle('@c', -1);
seqMoveHandle('@c', -1);
ok(JSON.stringify(seqSheetState.order) === '["@c","@a","@b"]', '순서 c→a→b', JSON.stringify(seqSheetState.order));
var sheet2 = document.getElementById('seqSheet').innerHTML;
ok(sheet2.indexOf('@c') < sheet2.indexOf('@a') && sheet2.indexOf('@a') < sheet2.indexOf('@b'), '미리보기 순서 c→a→b');
ok(sheet2.indexOf('본문 <b>12:25</b>') > -1, 'c가 12:25');
applySeqSheet();
ok(byId('p_c').time === base && byId('p_c').seq === 1, '@c 12:25 #1', byId('p_c').time);
ok(byId('p_a').time === todayStr() + 'T12:40' && byId('p_a').seq === 2, '@a 12:40 #2', byId('p_a').time);
ok(byId('p_b').time === todayStr() + 'T12:55' && byId('p_b').seq === 3, '@b 12:55 #3', byId('p_b').time);

/* ---- 5) 새로고침(loadData) 후 값 유지 ---- */
var re = loadData();
var reA = re.posts.filter(function (p) { return p.id === 'p_a'; })[0];
ok(reA && reA.time === todayStr() + 'T12:40' && reA.commentTime === todayStr() + 'T12:44' && reA.batchId === byId('p_a').batchId, '재로드 후 시각/묶음 유지');

/* ---- 6) 기본 시작값: 지금+10분을 5분 단위로 올림 ---- */
var b = defaultSeqBase();
var bd = new Date(b);
ok(bd.getMinutes() % 5 === 0, '기본 시작 5분 단위', b);
var diffMin = (bd.getTime() - Date.now()) / 60000;
ok(diffMin >= 8.9 && diffMin <= 15.1, '기본 시작 지금+10~15분', diffMin);   // 5분 단위로 내림이라 구간 끝(예: 14:15:57)에는 9분대

/* ---- 7) 지난 예약 다시 잡기 ---- */
var past = localIsoMinute(new Date(Date.now() - 20 * 60000));
if (past.slice(0, 10) !== todayStr()) past = todayStr() + 'T00:00';
makeThree(past, 'scheduled');
state.posts.forEach(function (p, i) { p.batchId = 'late_batch'; p.seq = (i === 0 ? 3 : i === 1 ? 1 : 2); p.seqTotal = 3; p.commentTime = addMinutesIso(past, 4); });
renderPosts();
ok(lateQueuePosts().length === 3, '지난 예약 3건 감지', lateQueuePosts().length);
var q2 = document.getElementById('publishQueueWrap').innerHTML;
ok(q2.indexOf('지난 예약 다시 잡기 3건') > -1, '큐에 지난 예약 다시 잡기 버튼');
rebookLateQueue();
ok(!!seqSheetState && seqSheetState.ids.length === 3, '다시 잡기로 시트 열림');
ok(seqSheetState.base === defaultSeqBase(), '시작이 지금+10분으로 채워짐', seqSheetState.base);
var sheet3 = document.getElementById('seqSheet').innerHTML;
ok(sheet3.indexOf(fmtHM(defaultSeqBase())) > -1, '시트에 지금+10분 표시');
applySeqSheet();
ok(byId('p_a').status === 'scheduled' && byId('p_a').batchId !== 'late_batch', '다시 잡기로 새 묶음 발급', byId('p_a').batchId);
ok(String(byId('p_a').time).slice(0, 10) === todayStr(), '다시 잡은 시각이 오늘');
ok(lateQueuePosts().length === 0, '다시 잡은 뒤 지난 예약 없음', lateQueuePosts().length);

/* ---- 8) 카드의 한 건 모드: 지난 예약 글에 ⏱ 다시 잡기 ---- */
makeThree(past, 'scheduled');
state.posts.forEach(function (p) { p.batchId = 'late_batch'; });
renderPosts();
var cardHtml = document.getElementById('postsList').innerHTML;
ok(cardHtml.indexOf('⏱ 다시 잡기') > -1, '지난 예약 카드에 다시 잡기 버튼');
ok(cardHtml.indexOf('status-sel') > -1, '카드에 상태 드롭다운');
openSeqSheet(['p_b']);
ok(seqSheetState.ids.length === 1 && seqSheetState.order.length === 1, '한 건 모드 시트');
var sheet4 = document.getElementById('seqSheet').innerHTML;
ok(sheet4.indexOf('1건 · 계정 1개') > -1, '한 건 모드 안내', sheet4.replace(/\s+/g, ' ').slice(0, 120));
applySeqSheet();
ok(byId('p_b').batchId !== 'late_batch' && byId('p_b').seq === 1 && byId('p_b').seqTotal === 1, '한 건만 새로 예약');
ok(byId('p_a').batchId === 'late_batch' && byId('p_c').batchId === 'late_batch', '선택 안 한 글은 그대로');

/* ---- 9) 하위 호환: commentTime/batchId 없는 옛 글 ---- */
state.posts = [{ id: 'legacy_1', handle: '@old', body: 'old body', comment: 'old comment', status: 'draft' }];
openSeqSheet(['legacy_1'], { base: base });
ok(document.getElementById('seqSheet').innerHTML.indexOf('@old') > -1, '옛 글도 시트에 표시');
applySeqSheet();
ok(byId('legacy_1').time === base && byId('legacy_1').commentTime === todayStr() + 'T12:29', '옛 글에 시각/댓글 시각 부여', byId('legacy_1').commentTime);
ok(!!byId('legacy_1').batchId && byId('legacy_1').seq === 1, '옛 글에 묶음/순번 부여');

/* ---- 10) 상태 드롭다운: 예약 대기로 바꾸면 시각이 없을 때 자동 부여 ---- */
var lp = byId('legacy_1');
lp.status = 'draft'; lp.time = ''; lp.commentTime = '';
setPostStatus('legacy_1', 'scheduled');
ok(lp.status === 'scheduled' && !!lp.time && !!lp.commentTime, '상태 드롭다운 예약 대기 + 시각 자동', lp.time);

/* ---- 11) 글 삭제 시 선택에서도 빠짐 ---- */
makeThree(todayStr() + 'T11:33', 'draft');
renderPosts();
toggleSelectAllVisible();
ok(selectedPosts().length === 3, '삭제 전 선택 3건');
deletePost('p_a');
ok(selectedPosts().length === 2 && selectedPostIds.has('p_a') === false, '삭제한 글은 선택에서 제외', selectedPosts().length);

/* ---- 12) 선택 해제 ---- */
clearPostSelection();
ok(selectedPosts().length === 0, '선택 해제');
ok(document.getElementById('selBar').classList.contains('show') === false, '선택 없으면 액션 바 숨김');

/* ---- 13) 모드 탭: 즉시 순차 배포 / 지정 예약 배포 ---- */
state.posts = [
  { id: 'x_a', handle: '@a', body: 'A', comment: 'c', status: 'draft', time: todayStr() + 'T11:33' },
  { id: 'x_b', handle: '@b', body: 'B', comment: 'c', status: 'draft', time: todayStr() + 'T11:33' }
];
state.settings.accountOrder = ['acc_a', 'acc_b', 'acc_c'];
openSeqSheet(['x_a', 'x_b'], { base: base });
var modeHtml = document.getElementById('seqSheet').innerHTML;
ok(modeHtml.indexOf('즉시 순차 배포') > -1 && modeHtml.indexOf('지정 예약 배포') > -1, '모드 탭 2개');
ok(modeHtml.indexOf('id="seqBase"') > -1, '지정 모드에는 시작 일시 입력');
seqSetMode('now');
ok(seqSheetState.mode === 'now' && seqSheetState.base === defaultNowBase(), '즉시 모드 지금 기준', seqSheetState.base);
var nowHtml = document.getElementById('seqSheet').innerHTML;
ok(nowHtml.indexOf('id="seqBase"') === -1, '즉시 모드에는 시작 일시 입력 없음');
ok(nowHtml.indexOf('바로 시작') > -1, '즉시 모드 안내 문구');
seqSetMode('scheduled');
ok(seqSheetState.mode === 'scheduled' && seqSheetState.base === defaultSeqBase(), '지정 모드 지금+10분', seqSheetState.base);

/* ---- 14) 같은 계정 글 2건: 회차 + 기본 3시간 간격 ---- */
state.posts = [
  { id: 'a2', handle: '@a', body: 'A2', comment: 'c', status: 'draft', time: todayStr() + 'T11:34' },
  { id: 'a1', handle: '@a', body: 'A1', comment: 'c', status: 'draft', time: todayStr() + 'T11:33' },
  { id: 'b1', handle: '@b', body: 'B1', comment: 'c', status: 'draft', time: todayStr() + 'T11:33' }
];
openSeqSheet(['a1', 'a2', 'b1'], { base: todayStr() + 'T12:30' });
var sameHtml = document.getElementById('seqSheet').innerHTML;
ok(sameHtml.indexOf('같은 계정 글 간격') > -1, '같은 계정 글이 있으면 간격 설정 노출');
ok(sameHtml.indexOf('3시간') > -1, '기본 3시간');
ok(JSON.stringify(seqSheetState.order) === '["@a","@b"]', '순서 @a→@b', JSON.stringify(seqSheetState.order));
ok(sameHtml.indexOf('12:30') > -1 && sameHtml.indexOf('12:45') > -1 && sameHtml.indexOf('15:30') > -1, '회차 시간 12:30 / 12:45 / 15:30');
ok(sameHtml.indexOf('2회차') > -1, '2회차 배지');
applySeqSheet();
ok(byId('a2').time === todayStr() + 'T12:30' && byId('a2').seq === 1, '1회차 @a 12:30', byId('a2').time);
ok(byId('b1').time === todayStr() + 'T12:45' && byId('b1').seq === 2, '1회차 @b 12:45', byId('b1').time);
ok(byId('a1').time === todayStr() + 'T15:30' && byId('a1').seq === 3, '2회차 @a 15:30', byId('a1').time);
ok(byId('a1').commentTime === todayStr() + 'T15:34', '2회차 댓글 15:34', byId('a1').commentTime);
ok(state.settings.sameAccountGapHour === 3, 'sameAccountGapHour 설정 저장');

/* ---- 15) 스테퍼: 같은 계정 ±1시간 / 계정 간 ±5분 / 댓글 ±1분 ---- */
openSeqSheet(['a1', 'a2', 'b1'], { base: todayStr() + 'T12:30' });
seqBumpGap('same', 1);
ok(seqSheetState.sameGapHour === 4, '같은 계정 + → 4시간', seqSheetState.sameGapHour);
var bumpHtml = document.getElementById('seqSheet').innerHTML;
ok(bumpHtml.indexOf('16:30') > -1, '4시간이면 2회차 16:30');
seqBumpGap('same', -1);
ok(seqSheetState.sameGapHour === 3, '같은 계정 − → 3시간');
seqBumpGap('acc', 5);
ok(seqSheetState.accGap === 20, '계정 간 +5 → 20분', seqSheetState.accGap);
seqBumpGap('acc', -5);
ok(seqSheetState.accGap === 15, '계정 간 −5 → 15분');
seqBumpGap('comment', 1);
ok(seqSheetState.commentGap === 5, '댓글 +1 → 5분');
for (var i = 0; i < 10; i++) seqBumpGap('same', -1);
ok(seqSheetState.sameGapHour === 1, '같은 계정 하한 1시간', seqSheetState.sameGapHour);
seqBumpGap('same', -1);
ok(seqSheetState.sameGapHour === 1, '1시간 밑으로 안 내려감');
var stepHtml = document.getElementById('seqSheet').innerHTML;
ok(stepHtml.indexOf('step-btn') > -1, '스테퍼 버튼 렌더');
closeSeqSheet();

__logs.push('FAILED_COUNT=' + (globalThis.__failed || 0));
