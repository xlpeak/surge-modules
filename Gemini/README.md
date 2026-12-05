# Gemini 地区解锁

解决 Gemini 提示“本地区不可用 / User location is not supported for the API use”。

## 原因

Google 按出口 IP 判地区，而且网页版和 API 是两张名单：

- Gemini 网页版（gemini.google.com）：香港在名单里，能用。
- Gemini API / AI Studio：香港、澳门、中国大陆**都不在**名单里，台湾、日本、美国、新加坡在。

所以平时用的香港节点（比如香港高速02）打开网页版没问题，但一调 API、开 AI Studio、
或跑 gemini-api-cli 就会报地区不行；流量直连（没走代理）也一样不行。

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

换完刷新一次 Gemini / 重跑一次 API 再看。

只装模块不在 AIGC 里换节点，API 还是会报地区不行。
