/* v7 기능 검증용 스텁 + 테스트 (브라우저 없이 quickjs로 실행) */
globalThis.__logs = [];
globalThis.console = { log: function () { __logs.push(Array.prototype.slice.call(arguments).join(' ')); }, warn: function () {}, error: function () {} };
globalThis.structuredClone = function (o) { return JSON.parse(JSON.stringify(o)); };

var _els = {};
function _mkEl(id) {
  return {
    id: id, value: '', checked: false, textContent: '', innerHTML: '', placeholder: '', disabled: false,
    style: {}, dataset: {},
    classList: {
      _s: {},
      add: function (c) { this._s[c] = 1; },
      remove: function (c) { delete this._s[c]; },
      toggle: function (c, v) {
        if (v === undefined) { this._s[c] ? delete this._s[c] : (this._s[c] = 1); }
        else if (v) { this._s[c] = 1; } else { delete this._s[c]; }
      },
      contains: function (c) { return !!this._s[c]; }
    },
    focus: function () {}, click: function () {}, appendChild: function () {}, remove: function () {}, select: function () {},
    querySelectorAll: function () { return []; }, querySelector: function () { return null; },
    setAttribute: function () {}, getAttribute: function () { return null; }
  };
}
globalThis.document = {
  getElementById: function (id) { if (!_els[id]) _els[id] = _mkEl(id); return _els[id]; },
  querySelectorAll: function (sel) {
    if (sel === '.page') return [document.getElementById('page-editor'), document.getElementById('page-posts')];
    return [];
  },
  querySelector: function () { return null; },
  createElement: function (tag) {
    var e = _mkEl('created_' + tag);
    e.tag = tag;
    if (tag === 'a') e.click = function () { globalThis.__lastDownload = { filename: this.download, blob: globalThis.__lastBlobRef }; };
    return e;
  },
  body: { appendChild: function () {} },
  addEventListener: function () {},
  visibilityState: 'visible'
};
var _store = {};
globalThis.localStorage = {
  getItem: function (k) { return _store[k] === undefined ? null : _store[k]; },
  setItem: function (k, v) { _store[k] = String(v); },
  removeItem: function (k) { delete _store[k]; }
};
globalThis.fetch = function () { return Promise.reject(new Error('no network')); };
globalThis.window = globalThis;
globalThis.addEventListener = function () {};
globalThis.setInterval = function () { return 0; };
globalThis.clearInterval = function () {};
globalThis.setTimeout = function () { return 0; };
globalThis.Blob = function (parts, opts) { this.__parts = parts; this.type = opts && opts.type; globalThis.__lastBlob = this; };
globalThis.URL = { createObjectURL: function (b) { globalThis.__lastBlobRef = b; return 'blob:stub'; }, revokeObjectURL: function () {} };
globalThis.navigator = { clipboard: { writeText: function () { return Promise.resolve(); } } };
globalThis.confirm = function () { return true; };
globalThis.Image = function () { this.width = 0; this.height = 0; };
