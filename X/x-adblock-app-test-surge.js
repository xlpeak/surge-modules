// X 去广告 - App 兼容测试版 (Surge) v2
// 目的: 验证原生 X App 的时间线广告能不能用 Surge MITM + 脚本去掉。
// 与网页版 v1 (x-adblock-surge.js) 的区别:
//  1. 脚本匹配全部 GraphQL 时间线接口, 不只 HomeTimeline/HomeLatestTimeline,
//     覆盖首页推荐流、关注时间线、推文详情/评论区、搜索页、用户推文等
//     (App 走 api.x.com / api.twitter.com, 网页版走 x.com/i/api)。
//  2. 增加新版推广标记判定: socialContext 文案 (已推广/Promoted 等)、
//     clientEventInfo.component (promoted-tweet/promoted-trend)、
//     ad-tweet-/sponsored- 开头的 entryId、adMetadata 等字段。
//  3. MITM 增加 api.x.com 和 api.twitter.com。
// 实验性质: X App 是否证书锁定, 网上说法不一, 唯一能定论的是真机实测。
// 如果装上后 App 时间线刷不出来、登录失败, 就是证书锁定在起作用:
// 立刻关掉/删除本模块, 改用网页版 v1。模块本身不改账号、不动登录态,
// 关掉就恢复正常。
// 正常浏览、图片、视频、登录不受影响的设计:
//  - 只删带推广标记的条目, 正常推文、游标 (cursor-*)、
//    TimelineReplaceEntry / TimelinePinEntry 从不碰;
//  - 没有推广的响应原样放过, 解析失败也原样放过;
//  - 图片/视频走 pbs.twimg.com / video.twimg.com, 不在 MITM 和脚本里。

var CONFIG = {
  removePromotedTweets: true, // 带推广标记的推文, 或模块里带推广的单项
  removeAdCarousels: true, // displayType 为 "Carousel" 的广告轮播模块
  removeWhoToFollow: false, // "Who to follow" 推荐关注模块
  removeMessagePrompt: false, // 消息提示 / 收件箱模块
  debug: false, // 每条时间线响应在脚本日志里写一行, 记删了几条
};

var TAG = "X AdBlock Test";

// 推广标记字段: X 在不同接口/版本里用的名字不一样, 满足其一即为推广。
var PROMOTED_KEYS = ["promotedMetadata", "promoted_metadata", "adMetadata", "ad_metadata", "advertising_metadata"];

// socialContext.text 的推广文案, 用前缀匹配 (不是包含匹配, 避免误伤 "XXX 转推了")。
var PROMOTED_LABELS = ["已推广", "推广", "广告", "Promoted", "Sponsored", "Anzeige", "プロモーション", "홍보", "Publicité", "Promocionado", "Promosso"];

function hasPromotedKey(itemContent) {
  if (!itemContent || typeof itemContent !== "object") return false;
  for (var i = 0; i < PROMOTED_KEYS.length; i++) {
    if (Object.prototype.hasOwnProperty.call(itemContent, PROMOTED_KEYS[i])) return true;
  }
  return false;
}

function isPromotedLabel(text) {
  if (typeof text !== "string") return false;
  var t = text.replace(/^\s+/, "");
  for (var i = 0; i < PROMOTED_LABELS.length; i++) {
    if (t.indexOf(PROMOTED_LABELS[i]) === 0) return true;
  }
  return false;
}

// 在 entry 内容子树里找推广信号: socialContext 文案或 clientEventInfo.component。
// 嵌套位置在不同接口里不一样, 所以递归找, 深度有限, 只看这两个字段。
function containsPromotedSignal(node, depth) {
  if (!node || typeof node !== "object" || depth > 5) return false;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) {
      if (containsPromotedSignal(node[i], depth + 1)) return true;
    }
    return false;
  }
  if (node.socialContext && isPromotedLabel(node.socialContext.text)) return true;
  if (node.clientEventInfo && typeof node.clientEventInfo.component === "string") {
    var c = node.clientEventInfo.component.toLowerCase();
    if (c.indexOf("promoted-tweet") === 0 || c.indexOf("promoted-trend") === 0) return true;
  }
  for (var key in node) {
    if (!Object.prototype.hasOwnProperty.call(node, key)) continue;
    if (key === "socialContext" || key === "clientEventInfo") continue;
    if (containsPromotedSignal(node[key], depth + 1)) return true;
  }
  return false;
}

function bodyToString(body) {
  if (body == null) return null;
  if (typeof body === "string") return body;
  if (typeof TextDecoder === "function") return new TextDecoder("utf-8").decode(body);
  var s = "";
  for (var i = 0; i < body.length; i++) s += String.fromCharCode(body[i]);
  return decodeURIComponent(escape(s));
}

// 处理一条时间线 entry, 返回 "keep" / "drop" / "filtered"(模块里删掉了推广单项)。
function processEntry(entry, config, stats) {
  if (!entry || typeof entry !== "object") return "keep";
  var id = String(entry.entryId || "").toLowerCase();
  var content = entry.content && typeof entry.content === "object" ? entry.content : {};

  if (id.indexOf("cursor-") === 0) return "keep";

  if (id.indexOf("promoted") === 0 || id.indexOf("ad-tweet") === 0 || id.indexOf("sponsored") === 0) {
    stats.promotedId++;
    return "drop";
  }
  if (config.removePromotedTweets && hasPromotedKey(content.itemContent)) {
    stats.promotedItem++;
    return "drop";
  }
  if (config.removePromotedTweets && containsPromotedSignal(content, 0)) {
    stats.promotedSignal++;
    return "drop";
  }
  if (config.removeAdCarousels && content.displayType === "Carousel") {
    stats.carousel++;
    return "drop";
  }
  if (config.removeWhoToFollow && (id.indexOf("who-to-follow") === 0 || id.indexOf("whotofollow") === 0)) {
    stats.whoToFollow++;
    return "drop";
  }
  if (config.removeMessagePrompt && (id.indexOf("messageprompt") === 0 ||
      id.indexOf("message-prompt") === 0 || id.indexOf("messages-") === 0)) {
    stats.messagePrompt++;
    return "drop";
  }

  if (config.removePromotedTweets && Array.isArray(content.items)) {
    var kept = [];
    for (var i = 0; i < content.items.length; i++) {
      var item = content.items[i];
      var inner = item && item.item && item.item.itemContent;
      if (hasPromotedKey(inner) || (item && item.item && containsPromotedSignal(item.item, 0))) stats.promotedModuleItems++;
      else kept.push(item);
    }
    if (kept.length !== content.items.length) {
      if (kept.length === 0) {
        stats.emptiedModules++;
        return "drop";
      }
      content.items = kept;
      return "filtered";
    }
  }
  return "keep";
}

// 过滤所有藏在 "entries" 键下的数组, 不限层级。单个 "entry" 对象
// (TimelineReplaceEntry / TimelinePinEntry) 不碰。
function walk(node, config, stats, depth) {
  if (!node || typeof node !== "object" || depth > 12) return;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) walk(node[i], config, stats, depth + 1);
    return;
  }
  for (var key in node) {
    if (!Object.prototype.hasOwnProperty.call(node, key)) continue;
    var value = node[key];
    if (key === "entries" && Array.isArray(value)) {
      var kept = [];
      for (var j = 0; j < value.length; j++) {
        stats.total++;
        var verdict = processEntry(value[j], config, stats);
        if (verdict === "drop") stats.removed++;
        else {
          if (verdict === "filtered") stats.changed++;
          kept.push(value[j]);
        }
      }
      node[key] = kept;
    } else if (key !== "entry") {
      walk(value, config, stats, depth + 1);
    }
  }
}

function run() {
  var config = CONFIG;
  var response = typeof $response !== "undefined" ? $response : {};
  var text = bodyToString(response.body);
  if (!text) {
    $done({});
    return;
  }
  var data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    if (config.debug) console.log(TAG + ": response left unchanged (not JSON: " + e + ")");
    $done({});
    return;
  }
  var stats = {
    total: 0, removed: 0, changed: 0, promotedId: 0, promotedItem: 0, promotedSignal: 0,
    promotedModuleItems: 0, emptiedModules: 0, carousel: 0, whoToFollow: 0, messagePrompt: 0,
  };
  walk(data, config, stats, 0);
  if (config.debug) {
    console.log(TAG + ": entries " + stats.total + ", removed " + stats.removed +
      " (promoted id " + stats.promotedId + ", promoted item " + stats.promotedItem +
      ", promoted signal " + stats.promotedSignal + ", carousel " + stats.carousel +
      ", who to follow " + stats.whoToFollow + ", message prompt " + stats.messagePrompt +
      ", emptied modules " + stats.emptiedModules +
      "), module items removed " + stats.promotedModuleItems);
  }
  if (stats.removed === 0 && stats.changed === 0) {
    $done({});
    return;
  }
  $done({ body: JSON.stringify(data) });
}

try {
  run();
} catch (e) {
  console.log(TAG + ": response left unchanged (" + e + ")");
  $done({});
}
