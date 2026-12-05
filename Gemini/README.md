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

模块只做一件事：把上面这些域名强制走代理，不改别的规则，不开 MITM。

## 关键一步：换节点

装完模块后，把当前用的节点换成**日本、美国、新加坡或台湾**的节点，
例如你现成的 HY2-Tokyo 或洛杉矶节点，**不要用香港节点**。
换完刷新一次 Gemini / 重跑一次 API 再看。

只装模块不换节点，API 还是会报地区不行。
