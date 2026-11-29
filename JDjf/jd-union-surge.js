// 京东 CK 自动捕获（Surge 版）
// 移植自 idodo777/Me JDjf.yaml 3.6 的 jd-union.js（Egern 版）
// Egern 原版是 export default async function(ctx)，用 ctx.env / ctx.storage / ctx.notify，
// 不能直接在 Surge 跑，已改写为 Surge API：$request / $response / $persistentStore / $notification / $argument / $done
// 上游作者：Tartarus2014（脚本）/ sempliciy（Surge 模块）
// 用法：打开京东联盟站 union.jd.com 即抓 Cookie 存起来，并提醒 CK 是否失效
// 只比身份字段（pt_key/pt_pin/wskey），三样没变不存不弹；“已捕获”5 分钟节流兜底
// 注意：Surge 的 $persistentStore 必须用显式 key 才能在 jdjf / jd-h5 脚本之间共享同一份 jd_union_cookie

var _doneCalled = false;
function finish() { if (!_doneCalled) { _doneCalled = true; $done({}); } }

function argValue() {
  try {
    if (typeof $argument === "undefined" || $argument === null) return "";
    var s = String($argument).trim();
    var eq = s.lastIndexOf("=");
    if (eq >= 0) s = s.slice(eq + 1);
    return s.trim().toLowerCase();
  } catch (e) { return ""; }
}
function isEnabled() {
  var v = argValue();
  return !(v === "false" || v === "0" || v === "off" || v === "no");
}
function getHeader(h, name) {
  try {
    if (!h) return "";
    var v = h[name] || h[name.toLowerCase()] || h[name.toUpperCase()] || "";
    if (v) return v;
    for (var k in h) { if (k.toLowerCase() === name.toLowerCase()) return h[k]; }
  } catch (e) {}
  return "";
}
function storeGet(k) { try { return $persistentStore.read(k) || ""; } catch (e) { return ""; } }
function storeSet(k, v) { try { $persistentStore.write(v, k); } catch (e) {} }
function notify(title, body) { try { $notification.post(title, "", body); } catch (e) {} }

async function main() {
  try {
    // 开关：只有明确写 "false" 才算关，其余一律当开
    if (!isEnabled()) return;
    var now = Date.now();
    var GAP = 3600000; // 1 小时（“未抓到 / 已失效”类提醒）
    var SAME_GAP = 5000; // 5 秒（“已是最新”提醒）
    var CAPTURE_GAP = 300000; // 5 分钟（“已捕获”兜底节流）
    function throttled(kind, gap) {
      try {
        var last = Number(storeGet("jd_union_notify_" + kind) || 0);
        if (now - last < gap) return true;
        storeSet("jd_union_notify_" + kind, String(now));
        return false;
      } catch (e) { return false; }
    }
    function loadStored() { return storeGet("jd_union_cookie"); }
    function saveStored(v) { storeSet("jd_union_cookie", v); }
    function clearStored() { storeSet("jd_union_cookie", ""); }
    function notifyExpired(reason) {
      if (throttled("expired", GAP)) return;
      notify("京东 CK 已失效", reason + "，请重新打开京粉 App 登录，联盟站会自动重抓");
    }
    function identity(cookie) {
      var parts = [];
      try {
        var keys = ["pt_key", "pt_pin", "wskey"];
        for (var i = 0; i < keys.length; i++) {
          var m = cookie.match(new RegExp(keys[i] + "=([^;]+)"));
          if (m) parts.push(keys[i] + "=" + m[1]);
        }
      } catch (e) {}
      return parts.join(";");
    }
    function getPin(cookie) {
      try { var m = cookie.match(/pt_pin=([^;]+)/); if (m) return decodeURIComponent(m[1]); } catch (e) {}
      return "";
    }
    var cookie = getHeader($request ? $request.headers : null, "cookie");
    var hasCred = !!cookie && /pt_key|wskey|pt_pin/.test(cookie);
    var stored = loadStored();
    // 失效判定 ①：以前有 CK，现在请求里没凭证了
    if (!hasCred && stored) {
      clearStored();
      notifyExpired("联盟站请求里已没有登录凭证");
      return;
    }
    // 失效判定 ②：响应体明确提示未登录（且存量有 CK）
    var bodyText = "";
    try { bodyText = ($response && $response.body) ? String($response.body) : ""; } catch (e) {}
    if (stored && bodyText && /请先登录|未登录|请登录|login_required|"code"\s*:\s*401|"code"\s*:\s*403/.test(bodyText)) {
      clearStored();
      notifyExpired("联盟站响应提示未登录");
      return;
    }
    // 没凭证：第一次用，只报未抓到，不报失效
    if (!hasCred) {
      if (!throttled("miss", GAP)) {
        notify("京东 CK 未抓到", "本次请求里没有京东登录凭证，请先在联盟站登录京东账号");
      }
      return;
    }
    // 有凭证：按身份字段比对，同一份 CK 只存一次、只弹一次
    var newId = identity(cookie);
    var oldId = identity(stored);
    if (oldId && newId && oldId === newId) {
      if (!throttled("same", SAME_GAP)) {
        var pin = getPin(cookie);
        notify("京粉Cookie已是最新", pin ? "账号：" + pin : "联盟站 Cookie 未变，继续用它");
      }
      return;
    }
    saveStored(cookie);
    if (throttled("captured", CAPTURE_GAP)) return;
    var pin2 = getPin(cookie);
    notify("京粉Cookie已获取", pin2 ? "账号：" + pin2 : "已存好，失效时会自动提醒");
  } catch (e) {
    try { console.log("jd-union-surge error: " + e); } catch (e2) {}
  } finally { finish(); }
}
main();
