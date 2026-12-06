/* Apps Script(중계 서버) 검증용 스텁 — quickjs로 Code.gs를 그대로 실행한다 */
globalThis.__logs = [];
globalThis.console = { log: function () { __logs.push(Array.prototype.slice.call(arguments).join(' ')); }, warn: function () {}, error: function () {} };

var __props = {};
globalThis.__props = __props;
globalThis.PropertiesService = {
  getScriptProperties: function () {
    return {
      getProperty: function (k) { return __props[k] === undefined ? null : __props[k]; },
      setProperty: function (k, v) { __props[k] = String(v); },
      deleteProperty: function (k) { delete __props[k]; },
      getProperties: function () { return JSON.parse(JSON.stringify(__props)); }
    };
  }
};

globalThis.ContentService = {
  MimeType: { JSON: 'json' },
  createTextOutput: function (s) {
    return {
      __text: s,
      setMimeType: function () { return this; },
      getContent: function () { return this.__text; }
    };
  }
};

globalThis.Utilities = {
  sleep: function () {},
  formatDate: function () { return '251206T000000Z'; },
  computeHmacSha256Signature: function () { return [1, 2, 3]; }
};

var __triggers = [];
globalThis.__triggers = __triggers;
globalThis.ScriptApp = {
  getProjectTriggers: function () { return __triggers; },
  newTrigger: function (name) {
    return {
      timeBased: function () {
        return {
          everyMinutes: function (n) {
            return {
              create: function () {
                __triggers.push({
                  getHandlerFunction: function () { return name; },
                  getEveryMinutes: function () { return n; }
                });
              }
            };
          }
        };
      }
    };
  }
};

var __calls = [];
globalThis.__calls = __calls;
globalThis.__router = function () { return { error: 'no_route' }; };
globalThis.UrlFetchApp = {
  fetch: function (url, opts) {
    var call = { url: String(url), opts: opts || {} };
    __calls.push(call);
    var r = globalThis.__router(call);
    return {
      getContentText: function () { return typeof r === 'string' ? r : JSON.stringify(r); },
      getResponseCode: function () { return 200; }
    };
  }
};
