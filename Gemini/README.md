# Gemini 地区解锁

解决 Gemini 提示“本地区不可用 / User location is not supported for the API use”
和手机 App 报 1060「Gemini 尚未在你所在的地区推出」。

## 原因

Google 按出口 IP 判地区，而且网页版和 API 是两张名单：

- Gemini 网页版（gemini.google.com）：香港在名单里，能用。
- Gemini API / AI Studio：香港、澳门、中国大陆**都不在**名单里，台湾、日本、美国、新加坡在。

所以平时用的香港节点（比如香港高速02）打开网页版没问题，但一调 API、开 AI Studio、
或跑 gemini-api-cli 就会报地区不行；流量直连（没走代理）也一样不行。

另外 1060 不只是国家问题：出口 IP 属于机房/托管/已知 VPN 出口段时也会触发，
即使国家在支持名单里。美国、日本的机房节点也可能被拦。

## v3 改了什么（2026-12-09）

v2 只覆盖了 `gemini.google.com` 和 `generativelanguage.googleapis.com`，
漏了 App/网页版真正发消息走的接口：`alkalimtl-pa.googleapis.com` 等
`*-pa` 接口（对话核心 API）和 `proactivebackend-pa.googleapis.com` 等。
这组没走代理、直连国内 IP 的话，Google 直接判 CN，App 就一直报 1060，
网页版能开、App 不能开就是这个原因。

v3 补上了这组 `*-pa` 域名（alkalimtl-pa、alkalimakersuite-pa、proactivebackend-pa、
cloudcode-pa、robinfrontend-pa、aisandbox-pa、firebaselogging-pa），
再加 `DOMAIN-SUFFIX, googleapis.com` 兜底，防 Google 换新子域名漏网。
仍不改别的规则，不开 MITM。

## 用法

Surge 里安装模块：

```
https://raw.githubusercontent.com/xlpeak/surge-modules/main/Gemini/Gemini.sgmodule
```

模块只做一件事：把上面这些域名强制走 **AIGC 策略组**，不改别的规则，不开 MITM。

> 为什么是 AIGC 不是 PROXY：Surge 模块只能用配置里已有的策略名。第一版写了
> PROXY，你的配置里没有叫这个名字的策略组，Surge 就报“未知策略”。
> 你的配置里有个现成的 AIGC 手动选择组，就是给 AI 用的，所以改走 AIGC。

## 关键一步：在 AIGC 组里选节点

装完模块后，打开 Surge 的代理页，点进 **AIGC** 组，选一个**日本、美国、
新加坡或台湾**的节点，例如你现成的 HY2-Tokyo 或洛杉矶节点，**不要选香港节点**。
这样 Gemini 的流量单独走这个节点，其他流量不受影响，也不用动你平时用的香港高速02。

换完把 Gemini App 彻底划掉重开一次再试，地区是启动时判的。

只装模块不在 AIGC 里换节点，API 还是会报地区不行。

## 还报 1060 怎么办

1. 先在 Surge 更多 → 模块里把这个模块点更新，确认工具日志里没有“未知策略”。
2. 用 Safari 打开 gemini.google.com 对照：网页版能用、只有 App 不行，就是 App
   地区缓存，彻底关掉重开；网页版也不行，就是现在这个出口 IP 被 Google 拦了。
3. 在 AIGC 里换个节点再试，东京、洛杉矶换着试，机房 IP 有的能过、有的被拦。
4. 机房节点都拦的话，换住宅 IP 出口最稳：你 12 月 6 日钉住的 URnetwork
   日本札幌 So-net 住宅出口（欺诈分 4）就是这种，文字聊天 3Mbps 够用。
   需要的话再把那个住宅节点加进手机 Surge 的 AIGC 组里试。
