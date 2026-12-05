/**
 * 쿠팡 파트너스 링크 중계 서버 (Google Apps Script)
 *
 * 토리레쓰가 이 주소로 상품번호를 보내면, 쿠팡 파트너스 Open API로
 * '내 제휴 링크(단축 URL)'를 만들어 돌려줍니다.
 * 키는 이 스크립트의 속성(스크립트 속성)에만 저장되며 앱 화면·웹에는 노출되지 않습니다.
 *
 * 사용법
 * 1) https://script.google.com → 새 프로젝트
 * 2) 이 파일 전체를 Code.gs 에 붙여넣기
 * 3) 프로젝트 설정 → 스크립트 속성에 아래 3개 추가
 *      COUPANG_ACCESS_KEY = (파트너스 추가 기능 → 파트너스 API 의 Access Key)
 *      COUPANG_SECRET_KEY = (같은 화면의 Secret Key)
 *      PROXY_TOKEN        = (아무 비밀 문자열, 예: tori-8f3k2)
 * 4) 배포 → 새 배포 → 유형 '웹 앱'
 *      - 실행 계정: 나
 *      - 액세스 권한: 모든 사용자
 * 5) 배포 후 나온 주소(.../exec)를 토리레쓰 설정의 '링크 중계 주소'에 붙여넣고,
 *    같은 비밀 문자열(PROXY_TOKEN)을 '중계 토큰' 칸에 넣기
 *
 * 테스트(브라우저 주소창):
 *   .../exec?token=내토큰&productId=7665388276&itemId=20432942876
 */

var API_HOST = 'https://api-gateway.coupang.com';
var API_PATH = '/v2/providers/affiliate_open_api/apis/openapi/v1/deeplink';

function doGet(e) {
  return handle(e && e.parameter ? e.parameter : {});
}

function doPost(e) {
  var p = {};
  try {
    if (e && e.postData && e.postData.contents) {
      p = JSON.parse(e.postData.contents);
    }
  } catch (err) {
    p = {};
  }
  if (e && e.parameter) {
    for (var k in e.parameter) p[k] = e.parameter[k];
  }
  return handle(p);
}

function handle(p) {
  var out = { ok: false };
  try {
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('PROXY_TOKEN');
    if (token && String(p.token || '') !== token) {
      out.error = 'token_mismatch';
      return json(out);
    }

    var productId = String(p.productId || '').replace(/[^0-9]/g, '');
    var itemId = String(p.itemId || '').replace(/[^0-9]/g, '');
    if (!productId) {
      out.error = 'productId_required';
      return json(out);
    }

    var url = 'https://www.coupang.com/vp/products/' + productId +
      (itemId ? '?itemId=' + itemId : '');

    var res = callDeeplink([url]);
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
  } catch (err) {
    out.error = String(err);
  }
  return json(out);
}

function callDeeplink(urls) {
  var props = PropertiesService.getScriptProperties();
  var access = props.getProperty('COUPANG_ACCESS_KEY');
  var secret = props.getProperty('COUPANG_SECRET_KEY');
  if (!access || !secret) throw new Error('keys_not_set');

  var method = 'POST';
  var datetime = Utilities.formatDate(new Date(), 'GMT', "yyMMdd'T'HHmmss'Z'");
  var message = datetime + method + API_PATH;
  var signature = toHex(Utilities.computeHmacSha256Signature(message, secret));
  var authorization = 'CEA algorithm=HmacSHA256, access-key=' + access +
    ', signed-date=' + datetime + ', signature=' + signature;

  var response = UrlFetchApp.fetch(API_HOST + API_PATH, {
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

function toHex(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) {
    var v = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]).toString(16);
    if (v.length < 2) v = '0' + v;
    s += v;
  }
  return s;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
