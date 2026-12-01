# X 去广告（Surge 版）

去掉 **x.com 网页版**（Safari 里打开 x.com，或加到主屏幕的网页 App）时间线里的推广推文和广告轮播。

## 能去什么

- 时间线里的推广推文：entryId 以 `promoted` 开头，或 itemContent 里带 `promotedMetadata` 的
- 对话模块里夹带的推广单项
- 广告轮播模块（displayType 为 `Carousel` 的多卡片广告）

默认不删“推荐关注”和消息提示。正常推文、翻页游标从不碰，没广告的响应原样放过。

## 不能去什么（先说清楚）

**原生 X App 去不了。** X App 对 `api.x.com` / `api.twitter.com` 做了证书锁定（certificate pinning），Surge 的 MITM 证书会被 App 拒绝，流量解不开也改不了；强行把这两个域名加进 MITM 反而会让 App 断连。所以本模块的 MITM 只写 `x.com`，绝不加 `api.x.com` / `api.twitter.com`。

- 平时用 Safari 打开 x.com：装这个模块就能去推广。
- 平时用 X App：这个模块的脚本部分不起作用，只有两条 REJECT 规则能挡掉广告统计域名，时间线里的推广推文还在。想去干净只能用网页版 x.com，或者开 X Premium。

Surge 官方手册也把 Twitter 列在默认不解密的名单里，原因就是证书锁定。

## 安装

安装链接：

```
https://raw.githubusercontent.com/xlpeak/surge-modules/main/X/X-AdBlock.sgmodule
```

Surge → 模块 → 安装新模块 → 粘贴上面链接。装好后：

1. 开启模块的 MITM（装模块时会提示）
2. 确认 Surge 证书已安装并信任（设置 → 通用 → 描述文件与设备管理里信任）
3. Safari 里打开 x.com，刷新一次时间线

## 来源

- 脚本改自 devchristian1337/loon-plugins 的 X AdBlock（Loon 版，实测过的 HomeTimeline / HomeLatestTimeline 过滤逻辑），按 Surge 的 `$response` / `$done` 写法改写，默认值写死在脚本里，逻辑未改。
- 两条 REJECT 规则参考 zirawell/R-Store 的 Twitter 模块（只取了明确是广告/统计的两个域名，没照搬可能影响 App 功能的域名）。

## App 测试版（实验版，待真机验证）

- 模块：`X-AdBlock-App.sgmodule`，脚本：`X-AdBlock.js`
- 模块正文由用户提供（GPT 起草），修过三处才可用：`script-path` 由相对路径 `X-AdBlock.js` 改为 GitHub raw 绝对地址（链接安装时 Surge 找不到相对路径的脚本）；去掉了 `#!category`（按京粉模块的教训，模块头只留 `#!name` / `#!desc`）；去掉了 `max-size=2097152`（超大响应会被跳过，等于静默失效）；补了两条广告追踪 REJECT 规则。
- 覆盖：HomeTimeline / HomeLatestTimeline / TweetDetail / SearchTimeline / UserTweets / UserTweetsAndReplies，MITM 增加 api.x.com / api.twitter.com / mobile.*。
- 判定：除推广字段和 entryId 前缀外，增加 socialContext 文案（已推广/Promoted 等，前缀匹配，正常转推不会误伤）和 clientEventInfo.component，样例验证通过。
- 怎么验：先关掉网页版模块，只开测试版，打开 X App 刷首页。时间线刷不出来 = 证书锁定，删测试版；推广没了 = App 可行。
