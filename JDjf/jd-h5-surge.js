// 京东商品页转链（Surge 版）
// 移植自 idodo777/Me JDjf.yaml 3.6 的 jd-h5-v10.js（Egern 版，诊断版）
// Egern 原版是 export default async function(ctx)，用 ctx.env / ctx.storage / ctx.notify / ctx.http，
// 不能直接在 Surge 跑，已改写为 Surge API：$request / $persistentStore / $notification / $httpClient / $argument / $done
// 上游作者：Tartarus2014（脚本）/ sempliciy（Surge 模块）
// 主路是京东 App：item.m.jd.com 商品页 / item.jd.com 桌面版 / ware/view.action / ccc-x/dsp/nc 点击追踪 / in.m.jd.com 图文详情页
// 点开商品弹一条返利通知，点通知一键跳转到返利后的商品页；Cookie 只用已捕获的 CK
// 同一商品 30 秒内只转一次，防重复弹；ccc-x 只认 ext 解出来是商品链接的才转；图文详情页按商品号转
// 开头的第一条通知是原版 v10 自带的诊断：进脚本先弹链接前 120 字，定位问题后可删掉这段再重装

var _doneCalled = false;
function finish() { if (!_doneCalled) { _doneCalled = true; $done({});}}

function argValue() {
try {
if (typeof $argument === "undefined" || $argument === null) return "";
var s = String($argument).trim();
var eq = s.lastIndexOf("=");
if (eq >= 0) s = s.slice(eq + 1);
return s.trim().toLowerCase();
} catch (e) { return "";}
}
function isEnabled() {
var v = argValue();
return!(v === "false" || v === "0" || v === "off" || v === "no");
}
function storeGet(k) { try { return $persistentStore.read(k) || "";} catch (e) { return "";}}
function storeSet(k, v) { try { $persistentStore.write(v, k);} catch (e) {}}
function notify(title, body, openUrl) {
try {
if (openUrl) $notification.post(title, "", body, { url: openUrl});
else $notification.post(title, "", body);
} catch (e) {}
}
function withTimeout(p, ms, fallback) {
return Promise.race([p, new Promise(function (resolve) { setTimeout(function () { resolve(fallback);}, ms);})]);
}
function getConvertCookie() { return storeGet("jd_union_cookie");}

// base64 解码（纯 JS，不依赖 atob），原版同款
function b64decode(input) {
var s = String(input || "").replace(/-/g, "+").replace(/_/g, "/");
while (s.length % 4) s += "=";
var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var out = "";
for (var i = 0; i + 3 < s.length + 1 && i < s.length; i += 4) {
var a = chars.indexOf(s[i]);
var b = chars.indexOf(s[i + 1]);
var c = chars.indexOf(s[i + 2]);
var d = chars.indexOf(s[i + 3]);
if (a < 0 || b < 0) break;
var n = (a << 18) | (b << 12) | ((c < 0? 0: c) << 6) | (d < 0? 0: d);
out += String.fromCharCode((n >> 16) & 255);
if (c >= 0) out += String.fromCharCode((n >> 8) & 255);
if (d >= 0) out += String.fromCharCode(n & 255);
}
return out;
}

function httpGetText(apiUrl, headers) {
return new Promise(function (resolve, reject) {
try {
$httpClient.get({ url: apiUrl, headers: headers, timeout: 4, "auto-cookie": false}, function (error, response, data) {
if (error) { reject(new Error(String(error))); return;}
resolve({ status: response? response.status: 0, text: typeof data === "string"? data: ""});
});
} catch (e) { reject(e);}
});
}

// 京粉转链（与 jdjf-surge.js 的 convert() 同款，上游 Tartarus 写法）
async function convert(url, cookie, autoScheme, isOriginJXURL) {
if (!cookie) return "转链无完整 Cookie：请先打开京粉/联盟站抓取 CK";
var id;
if (url.indexOf("item.m.jd") >= 0 || url.indexOf("item.jd") >= 0) {
var m = url.match(/(\d+)\.html/);
if (!m) m = url.match(/wareId=(\d+)/);
if (!m) return "";
id = m[1];
url = "https://item.m.jd.com/product/" + id + ".html";
} else if (url.indexOf("m.jingxi") >= 0 || url.indexOf("wq.jd.com") >= 0) {
var m2 = url.match(/sku=(\d+)/);
if (!m2) return "";
id = m2[1];
url = "https://wq.jd.com/item/view?sku=" + id;
if (isOriginJXURL) url = "https://m.jingxi.com/item/jxview?sku=" + id;
autoScheme = "openapp.jdpingou";
} else if (url.indexOf("kpl.m.jd") >= 0) {
var m3 = url.match(/wareId=(\d+)/);
if (!m3) return "";
id = m3[1];
url = "https://kpl.m.jd.com/product?wareId=" + id;
autoScheme = "browser";
}
var body = { funName: "getSuperClickUrl", param: { materialInfo: url, ext1: "200|100_3|"}};
var t = Date.now();
var apiUrl = "https://api.m.jd.com/api?functionId=ConvertSuperLink&appid=u&_=" + t + "&body=" + encodeURI(JSON.stringify(body)) + "&loginType=2";
var resp;
try {
resp = await httpGetText(apiUrl, {
Cookie: cookie,
Referer: "https://servicewechat.com/wxf463e50cd384beda/114/page-frame.html",
"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 13_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.4(0x18000429) NetType/WIFI Language/zh_CN",
"content-type": "application/json"
});
} catch (e) { return "转链请求失败（网络不通或被拦截）";}
var data;
try { data = JSON.parse(resp.text);} catch (e) { var st = resp && resp.status? resp.status: "?"; return "转链返回异常（状态 " + st + "）";}
var d = data.data || {};
if (data.code === 200) {
var r = {};
var scheme = autoScheme;
if (d.promotionUrl) {
r.msg = "💴 预计返利 ➩ " + d.wlCommission + " ║🏷 返利率 ➩ " + d.wlCommissionShare + "%";
r.convertURL = scheme === "browser"? d.promotionUrl: scheme + "://virtual?params=%7B%22category%22:%22jump%22,%22des%22:%22m%22,%22sourceValue%22:%22babel-act%22,%22sourceType%22:%22babel%22,%22url%22:%22" + d.promotionUrl + "%22%7D";
} else {
r.msg = "😤 该商品暂无详细返利，" + (d.formatContext || "").trim();
r.convertURL = scheme === "browser"? d.originalContext: scheme + "://virtual?params=%7B%22category%22:%22jump%22,%22des%22:%22m%22,%22sourceValue%22:%22babel-act%22,%22sourceType%22:%22babel%22,%22url%22:%22" + d.originalContext + "%22%7D";
}
return r;
} else if (data.code === 105) {
if (autoScheme === "openapp.jdpingou") return "useJXOrigin";
return "";
} else if (data.code === 430) {
return "账号未开通京粉，转链不可用";
} else {
return "转链失败（code " + data.code + "）";
}
}

async function main() {
try {
var url = String(($request && $request.url) || "");
// 一进脚本先弹一条：链接前 120 字；定位后删掉
try { notify("脚本已触发", url.slice(0, 120) || "(空链接)");} catch (e) {}
if (!isEnabled()) return;
var productUrl = "";
if (/^https?:\/\/item\.m\.jd\.com\/product\/\d+\.html/.test(url)) { productUrl = url;}
else if (/^https?:\/\/item\.jd\.com\/\d+\.html/.test(url)) { productUrl = url;}
else if (/^https?:\/\/item\.m\.jd\.com\/ware\/view\.action\?wareId=\d+/.test(url)) { productUrl = url;}
else if (/^https?:\/\/in\.m\.jd\.com\/product\/graphext\/(\d+)\.html/.test(url)) {
var gm = url.match(/\/graphext\/(\d+)\.html/);
productUrl = "https://item.m.jd.com/product/" + gm[1] + ".html";
}
else if (/^https?:\/\/ccc-x\.jd\.com\/dsp\/nc/.test(url)) {
try {
var m = url.match(/[?&]ext=([^&]+)/);
if (!m) return;
var raw = m[1];
try { raw = decodeURIComponent(raw);} catch (e) {}
var dec = b64decode(raw);
var pm = dec.match(/https?:\/\/item\.m\.jd\.com\/product\/(\d+)\.html/);
if (!pm) return;
productUrl = pm[0];
} catch (e) { return;}
} else { return;}
// 同一商品 30 秒内只转一次（追踪可能连发两次）
var skuM = productUrl.match(/\/(\d+)\.html/);
if (!skuM) skuM = productUrl.match(/wareId=(\d+)/);
var sku = skuM? skuM[1]: productUrl;
try {
var last = storeGet("jd_h5_last") || "";
var parts = last.split("|");
if (parts[0] === sku && Date.now() - Number(parts[1] || 0) < 30000) return;
storeSet("jd_h5_last", sku + "|" + String(Date.now()));
} catch (e) {}
var convCookie = getConvertCookie();
var conv = await withTimeout(convert(productUrl, convCookie, "openjd", false), 4000, "TIMEOUT");
var openUrl = ""; var msg = "";
if (conv === "TIMEOUT") { msg = "转链超时（4 秒没返回）";}
else if (conv && typeof conv === "object") { if (conv.msg) msg = conv.msg; if (conv.convertURL) openUrl = conv.convertURL;}
else if (typeof conv === "string" && conv) { msg = conv;}
if (!msg) msg = "该商品暂无返利信息";
notify("京东京粉转链", msg, openUrl || undefined);
} catch (e) {
try { console.log("jd-h5-surge error: " + e);} catch (e2) {}
} finally { finish();}
}
main();
