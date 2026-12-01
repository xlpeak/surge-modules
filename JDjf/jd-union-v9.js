// 京东 CK 自动捕获 v9（Egern 版，修复版）
// 改自 idodo777/Me JDjf.yaml 3.6 的 jd-union-v8.js
// 修复点：
// ① v8 的 App 路先读响应 body 再判 Cookie——body 只能消费一次，若另一条
//    api.m.jd.com 脚本（jdjf.js）先跑，body 已被读走，这里就读不到，
//    通知流程会被拖住。v9 先判请求里的 Cookie 再读 body，body 读不到
//    也不拦通知。
// ② 配合 JDjf.yaml 3.7：union_message 抓 CK 的条目已排到最前，不再被
//    宽泛的 ^https?://api\.m\.jd\.com/（京粉全功能）抢走。
// ③ functionId 也可能在 POST 请求体里，不只在 URL 上，URL 没命中时
//    再看一眼请求体（读不到就跳过，不报错）。
//
// 两路分开存，互不干扰：
// ① App 路：京粉 App 的 union_message 请求里抓 pt_key/pt_pin/wskey，存 jd_union_cookie
// ② 网页路：union.jd.com 网页请求里抓 flash+thor（或 pt_st），存 jd_union_web_cookie
// 只比身份字段，三样没变不存不弹；“已捕获”5 分钟节流兜底
export default async function (ctx) {
  // 开关：只有明确写 "false" 才算关，其余一律当开（Egern 有时不传 env 值）
  const sw = ctx.env ? ctx.env.JDUNION : undefined;
  if (sw === "false" || sw === false || sw === 0 || sw === "0" || sw === "off") return {};

  const now = Date.now();
  const GAP = 3600000; // 1 小时（“未抓到 / 已失效”类提醒）
  const SAME_GAP = 5000; // 5 秒（“已是最新”提醒，每次打开都看得到）
  const CAPTURE_GAP = 300000; // 5 分钟（“已捕获”兜底节流）

  function throttled(kind, gap) {
    try {
      const last = Number(ctx.storage.get("jd_union_notify_" + kind) || 0);
      if (now - last < gap) return true;
      ctx.storage.set("jd_union_notify_" + kind, String(now));
      return false;
    } catch (e) {
      return false;
    }
  }

  function loadStored(key) {
    try {
      return ctx.storage.get(key) || "";
    } catch (e) {
      return "";
    }
  }
  function saveStored(key, v) {
    try {
      ctx.storage.set(key, v);
    } catch (e) {}
  }
  function clearStored(key) {
    try {
      ctx.storage.set(key, "");
    } catch (e) {}
  }

  // ---- 请求里的 Cookie 与链接 ----
  let cookie = "";
  try {
    const h = ctx.request.headers;
    if (h) {
      if (typeof h.get === "function") cookie = h.get("cookie") || h.get("Cookie") || "";
      if (!cookie) cookie = h["cookie"] || h["Cookie"] || "";
    }
  } catch (e) {}

  let reqUrl = "";
  try {
    reqUrl = String((ctx.request && ctx.request.url) || "");
  } catch (e) {}

  // functionId 在 URL 里是常态；少数 POST 把它放请求体里，URL 没命中时补查一次
  let isUnionMessage = /functionId=union_message/.test(reqUrl);
  if (!isUnionMessage) {
    try {
      if (ctx.request && typeof ctx.request.text === "function") {
        const reqBody = await ctx.request.text();
        if (reqBody && /functionId=union_message/.test(reqBody)) isUnionMessage = true;
      }
    } catch (e) {
      // 请求体读不到（已被消费 / 无 body）就跳过，不拦后面的通知
    }
  }

  // ================= ① App 路：只处理 union_message 请求 =================
  if (isUnionMessage) {
    const hasCred = !!cookie && /pt_key|wskey|pt_pin/.test(cookie);
    const stored = loadStored("jd_union_cookie");

    function identityApp(c) {
      const parts = [];
      try {
        for (const k of ["pt_key", "pt_pin", "wskey"]) {
          const m = c.match(new RegExp(k + "=([^;]+)"));
          if (m) parts.push(k + "=" + m[1]);
        }
      } catch (e) {}
      return parts.join(";");
    }

    function getPin(c) {
      try {
        const m = c.match(/pt_pin=([^;]+)/);
        if (m) return decodeURIComponent(m[1]);
      } catch (e) {}
      return "";
    }

    function notifyExpired(reason) {
      if (throttled("expired", GAP)) return;
      ctx.notify({ title: "京东 CK 已失效", body: reason + "，请重新打开京粉 App 登录，联盟站会自动重抓" });
    }

    // 没凭证：先报，不等响应 body（body 可能已被别的脚本读走）
    // 失效判定 ①：以前有 CK，现在请求里没凭证了
    if (!hasCred && stored) {
      clearStored("jd_union_cookie");
      notifyExpired("联盟站请求里已没有登录凭证");
      return {};
    }

    // 第一次用，只报未抓到，不报失效
    if (!hasCred) {
      if (!throttled("miss", GAP)) {
        ctx.notify({ title: "京东 CK 未抓到", body: "本次请求里没有京东登录凭证，请先在联盟站登录京东账号" });
      }
      return {};
    }

    // 有凭证：响应体明确提示未登录才算失效；body 读不到（已被消费）就跳过这步，直接存
    let bodyText = "";
    try {
      bodyText = await ctx.response.text();
    } catch (e) {}
    if (stored && bodyText && /请先登录|未登录|请登录|login_required|"code"\s*:\s*401|"code"\s*:\s*403/.test(bodyText)) {
      clearStored("jd_union_cookie");
      notifyExpired("联盟站响应提示未登录");
      return {};
    }

    // 有凭证：按身份字段比对，同一份 CK 只存一次、只弹一次
    const newId = identityApp(cookie);
    const oldId = identityApp(stored);

    if (oldId && newId && oldId === newId) {
      if (!throttled("same", SAME_GAP)) {
        const pin = getPin(cookie);
        ctx.notify({ title: "京粉Cookie已是最新", body: pin ? "账号：" + pin : "联盟站 Cookie 未变，继续用它" });
      }
      return {};
    }

    saveStored("jd_union_cookie", cookie);
    if (throttled("captured", CAPTURE_GAP)) return {};
    const pin = getPin(cookie);
    ctx.notify({ title: "京粉Cookie已获取", body: pin ? "账号：" + pin : "已存好，失效时会自动提醒" });
    return {};
  }

  // ================= ② 网页路：只处理 union.jd.com 请求 =================
  if (/^https?:\/\/union\.jd\.com\//.test(reqUrl)) {
    // 转链只认 flash + thor（或 pt_st）；网页请求里没有 pt_key，别拿 App 的标准来判
    const flashM = cookie.match(/flash=([^;]+)/);
    const thorM = cookie.match(/thor=([^;]+)/);
    const ptStM = cookie.match(/pt_st=([^;]+)/);

    const storedWeb = loadStored("jd_union_web_cookie");
    const hasWeb = !!(flashM && (thorM || ptStM));

    if (!hasWeb) {
      // 网页会话里没凭证：存量还在说明会话刚过期，清掉并提醒；从没抓到过只报一次
      if (storedWeb) {
        clearStored("jd_union_web_cookie");
        if (!throttled("web_expired", GAP)) {
          ctx.notify({ title: "联盟站转链凭证已失效", body: "请在 Safari 重新打开一次 union.jd.com，打开页面就会自动重抓" });
        }
      } else if (!throttled("web_miss", GAP)) {
        ctx.notify({ title: "联盟站转链凭证未抓到", body: "本次打开联盟站没有登录凭证，请先在 Safari 登录京东账号" });
      }
      return {};
    }

    // 只存转链要用的最小凭证，不存整条 Cookie
    const webCookie = thorM
      ? `flash=${flashM[1]}; thor=${thorM[1]}`
      : `flash=${flashM[1]}; pt_st=${ptStM[1]}`;
    const newId = flashM[1];
    let oldId = "";
    try {
      const m = storedWeb.match(/flash=([^;]+)/);
      if (m) oldId = m[1];
    } catch (e) {}

    if (oldId && newId && oldId === newId) {
      if (!throttled("web_same", SAME_GAP)) {
        ctx.notify({ title: "联盟站转链凭证已是最新", body: "打开商品即可转链" });
      }
      return {};
    }

    saveStored("jd_union_web_cookie", webCookie);
    if (throttled("web_captured", CAPTURE_GAP)) return {};
    ctx.notify({ title: "联盟站转链凭证已获取", body: "打开京东商品即可自动转链" });
    return {};
  }

  return {};
}
