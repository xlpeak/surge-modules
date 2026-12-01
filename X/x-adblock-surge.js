// X 去广告 - Surge 版
// 来源: devchristian1337/loon-plugins 的 X AdBlock (Loon 版, Scripts/X/x-adblock.js)
// 改动: 去掉 Loon 的 argument 传入方式, 默认值写死在脚本里 (去推广推文开, 去广告轮播开,
// 隐藏"推荐关注"/消息提示关, 调试关); 其余过滤逻辑与原版一致, 未改动。
// 只用于 x.com 网页版 (Safari 打开 x.com, 或加到主屏幕的网页 App), 拦截
// HomeTimeline / HomeLatestTimeline 的 GraphQL 响应, 删掉 X 标记为推广的条目。
// 原生 X App 不支持: 它对 api.x.com / api.twitter.com 做了证书锁定 (certificate pinning),
// Surge 的 MITM 证书会被 App 拒绝, 流量解不开也改不了, 强行加 MITM 反而会让 App 断连,
// 所以本模块的 MITM 只写 x.com, 绝不加 api.x.com / api.twitter.com。
// 游标 (cursor-top-*, cursor-bottom-*) 和 TimelineReplaceEntry / TimelinePinEntry
// 从不碰, 无限滚动不受影响; 没有广告的响应原样放过; 解析失败也原样放过。

var CONFIG = {
  removePromotedTweets: true, // itemContent 里有 promotedMetadata 的推文, 或模块里带推广的单项
  removeAdCarousels: true, // displayType 为 "Carousel" 的广告轮播模块
  removeWhoToFollow: false, // "Who to follow" 推荐关注模块
  removeMessagePrompt: false, // 消息提示 / 收件箱模块
  debug: false, // 每条时间线响应在脚本日志里写一行, 记删了几条
};

var TAG = "X AdBlock";

// Surge 里 $argument 是字符串 (模块里没传 argument 时为 undefined)。
// 兼容 JSON 字符串形式的 argument, 读不懂就保持上面的默认值。
function applyArguments(config) {
  var raw = typeof $argument !== "undefined" ? $argument : null;
  if (!raw) return config;
  var args = raw;
  if (typeof raw === "string") {
    try {
      args = JSON.parse(raw);
    } catch (e) {
      return config;
    }
  }
  if (!args || typeof args !== "object") return config;
  var map = {
    remove_promoted: "removePromotedTweets",
    remove_ad_carousels: "removeAdCarousels",
    remove_who_to_follow: "removeWhoToFollow",
    remove_message_prompt: "removeMessagePrompt",
    debug: "debug",
  };
  for (var key in map) {
    if (!Object.prototype.hasOwnProperty.call(args, key)) continue;
    var value = args[key];
    if (value === true || value === "true") config[map[key]] = true;
    else if (value === false || value === "false") config[map[key]] = false;
  }
  return config;
}

function bodyToString(body) {
  if (body == null) return null;
  if (typeof body === "string") return body;
  if (typeof TextDecoder === "function") return new TextDecoder("utf-8").decode(body);
  var s = "";
  for (var i = 0; i < body.length; i++) s += String.fromCharCode(body[i]);
  return decodeURIComponent(escape(s));
}

function hasPromotedMetadata(itemContent) {
  return !!itemContent && typeof itemContent === "object" &&
    Object.prototype.hasOwnProperty.call(itemContent, "promotedMetadata");
}

// 处理一条时间线 entry, 返回 "keep" / "drop" / "filtered"(模块里删掉了推广单项)。
function processEntry(entry, config, stats) {
  if (!entry || typeof entry !== "object") return "keep";
  var id = String(entry.entryId || "").toLowerCase();
  var content = entry.content && typeof entry.content === "object" ? entry.content : {};

  if (id.indexOf("cursor-") === 0) return "keep";

  if (id.indexOf("promoted") === 0) {
    stats.promotedId++;
    return "drop";
  }
  if (config.removePromotedTweets && hasPromotedMetadata(content.itemContent)) {
    stats.promotedItem++;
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
      if (hasPromotedMetadata(inner)) stats.promotedModuleItems++;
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
  var config = applyArguments(CONFIG);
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
    total: 0, removed: 0, changed: 0, promotedId: 0, promotedItem: 0, promotedModuleItems: 0,
    emptiedModules: 0, carousel: 0, whoToFollow: 0, messagePrompt: 0,
  };
  walk(data, config, stats, 0);
  if (config.debug) {
    console.log(TAG + ": entries " + stats.total + ", removed " + stats.removed +
      " (promoted id " + stats.promotedId + ", promoted item " + stats.promotedItem +
      ", carousel " + stats.carousel + ", who to follow " + stats.whoToFollow +
      ", message prompt " + stats.messagePrompt + ", emptied modules " + stats.emptiedModules +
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
