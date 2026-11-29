// 京东京粉转链（Surge 版）
// 移植自 idodo777/Me JDjf.yaml 3.6 的 jdjf.js（Egern 版）
// Egern 原版是 export default async function(ctx)，用 ctx.env / ctx.storage / ctx.notify / ctx.http，
// 不能直接在 Surge 跑，已改写为 Surge API：$request / $response / $persistentStore / $notification / $httpClient / $argument / $done
// 上游作者：Tartarus2014（脚本）/ sempliciy（Surge 模块），上游更新：脚本 2021-11-03；模块 2022-06-08
// 用法：打开京东商品详情，弹一条返利通知，点通知一键跳转到返利后的商品页；打开京粉 App 即抓 CK 供转链用
// 转链只用已捕获的完整 Cookie（jd_union_cookie），从不用请求里的 wskey；未开通京粉的账号会提示“暂无返利信息”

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
function notify(title, body, openUrl) {
  try {
    if (openUrl) $notification.post(title, "", body, { url: openUrl });
    else $notification.post(title, "", body);
  } catch (e) {}
}
function withTimeout(p, ms, fallback) {
  return Promise.race([p, new Promise(function (resolve) { setTimeout(function () { resolve(fallback); }, ms); })]);
}
function getConvertCookie() { return storeGet("jd_union_cookie"); }

function httpGetText(apiUrl, headers) {
  return new Promise(function (resolve, reject) {
    try {
      $httpClient.get({ url: apiUrl, headers: headers, timeout: 4, "auto-cookie": false }, function (error, response, data) {
        if (error) { reject(new Error(String(error))); return; }
        resolve({ status: response ? response.status : 0, text: typeof data === "string" ? data : "" });
      });
    } catch (e) { reject(e); }
  });
}

// 转链（ConvertSuperLink），与 Egern 版 convert() 同款，上游 Tartarus 写法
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
  var body = { funName: "getSuperClickUrl", param: { materialInfo: url, ext1: "200|100_3|" } };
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
  } catch (e) { return "转链请求失败（网络不通或被拦截）"; }
  var data;
  try { data = JSON.parse(resp.text); } catch (e) { return "转链返回异常（接口被墙/403）"; }
  var d = data.data || {};
  if (data.code === 200) {
    var r = {};
    var scheme = autoScheme;
    if (d.promotionUrl) {
      r.msg = "💴 预计返利 ➩ " + d.wlCommission + " ║🏷 返利率 ➩ " + d.wlCommissionShare + "%";
      r.convertURL = scheme === "browser" ? d.promotionUrl : scheme + "://virtual?params=%7B%22category%22:%22jump%22,%22des%22:%22m%22,%22sourceValue%22:%22babel-act%22,%22sourceType%22:%22babel%22,%22url%22:%22" + d.promotionUrl + "%22%7D";
    } else {
      r.msg = "😤 该商品暂无详细返利，" + (d.formatContext || "").trim();
      r.convertURL = scheme === "browser" ? d.originalContext : scheme + "://virtual?params=%7B%22category%22:%22jump%22,%22des%22:%22m%22,%22sourceValue%22:%22babel-act%22,%22sourceType%22:%22babel%22,%22url%22:%22" + d.originalContext + "%22%7D";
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
    var cookie = getHeader($request ? $request.headers : null, "cookie");
    var bodyText = "";
    try { bodyText = ($response && $response.body) ? String($response.body) : ""; } catch (e) {}
    var rawFid = "";
    try { var fm = url.match(/[?&]functionId=([^&]+)/); if (fm) rawFid = decodeURIComponent(fm[1]); } catch (e2) {}
    var isPingou = rawFid === "pingou_item";
    var isHealth = rawFid === "wareBusiness.style";
    var isWare = rawFid === "wareBusiness" || rawFid === "lite_wareBusiness" || isPingou || isHealth;
    if (!isEnabled()) return;
    var obj;
    try { obj = JSON.parse(bodyText); } catch (e) {
      if (!isWare) return;
      var st = "?"; var enc = "?";
      try { st = String($response && $response.status); } catch (e2) {}
      try { var rh = $response && $response.headers; if (rh) enc = getHeader(rh, "content-encoding") || "?"; } catch (e2) {}
      var len = bodyText ? bodyText.length : 0;
      var head = bodyText ? bodyText.replace(/[\r\n\t]+/g, " ").slice(0, 60) : "";
      notify("京东京粉转链", "解析失败：" + st + " " + enc + " 长度=" + len + " " + (rawFid || "?") + "「" + (head || "（空）") + "」");
      return;
    }
    var floors = (obj && obj.floors) || [];
    var commodity = floors[floors.length - 1];
    var others = (obj && obj.others) || {};
    var domain = (obj && obj.domain) || {};
    var shareUrl = "";
    try {
      if (isPingou) { shareUrl = domain.h5Url || ""; }
      else if (isHealth) { shareUrl = (others.property && others.property.shareUrl) || ""; }
      else { shareUrl = (commodity && commodity.data && commodity.data.property && commodity.data.property.shareUrl) || ""; }
      if (!shareUrl && !isWare) {
        shareUrl = (commodity && commodity.data && commodity.data.property && commodity.data.property.shareUrl) || (others.property && others.property.shareUrl) || domain.h5Url || "";
      }
      if (!shareUrl) {
        try { var cb = (obj && obj.commonBaseInfo && obj.commonBaseInfo.data && obj.commonBaseInfo.data.property) || {}; shareUrl = cb.shareUrl || ""; } catch (e) {}
      }
      if (!shareUrl) {
        try { var rm = bodyText.match(/"shareUrl"\s*:\s*"(https:\/\/item\.m\.jd\.com\/product\/\d+\.html)"/); if (rm) shareUrl = rm[1]; } catch (e) {}
      }
    } catch (e) { shareUrl = ""; }
    if (!shareUrl) {
      if (!isWare) return;
      notify("京东京粉转链", "没取到商品链接，商品页结构可能变了");
      return;
    }
    var autoScheme = isHealth ? "openApp.jdHealth" : "openjd";
    var convCookie = getConvertCookie();
    var conv = await withTimeout(convert(shareUrl, convCookie, autoScheme, false), 4000, "TIMEOUT");
    if (conv === "useJXOrigin" && isPingou) {
      conv = await withTimeout(convert(shareUrl, convCookie, autoScheme, true), 4000, "TIMEOUT");
    }
    var openUrl = ""; var msg = "";
    if (conv === "TIMEOUT") { msg = "转链超时（4 秒没返回）"; }
    else if (conv && typeof conv === "object") { if (conv.msg) msg = conv.msg; if (conv.convertURL) openUrl = conv.convertURL; }
    else if (typeof conv === "string" && conv) { msg = conv; }
    if (!msg) msg = "该商品暂无返利信息";
    notify("京东京粉转链", msg, openUrl || undefined);
  } catch (e) {
    try { console.log("jdjf-surge error: " + e); } catch (e2) {}
  } finally { finish(); }
}
main();
