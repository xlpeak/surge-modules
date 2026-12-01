# 京东京粉 3.6（Surge 版）

京东商品一键转京粉返利链接。

- 移植来源：[idodo777/Me — JDjf.yaml（Egern 版）](https://raw.githubusercontent.com/idodo777/Me/main/JDjf/JDjf.yaml)
- 上游 Surge 老版：[sempliciy — JD_Pirce.sgmodule](https://raw.githubusercontent.com/sempliciy/Quantumult-X/master/Surge/JD_Pirce.sgmodule)
- 原脚本作者：Tartarus2014

## 安装

Surge 从 URL 安装模块：

```
https://raw.githubusercontent.com/xlpeak/surge-modules/main/JDjf/JDjf.sgmodule
```

装完先开京粉 App（或访问 union.jd.com）登录抓 Cookie，收到「京粉Cookie已获取」后再开京东商品验转链。

## 文件

- `JDjf.sgmodule` — 模块
- `jdjf-surge.js` — api.m.jd.com 商品详情转链
- `jd-union-surge.js` — 京粉 Cookie 自动捕获
- `jd-h5-surge.js` — H5 商品页转链

## Egern 版 3.7（修复版，2026-12-01）

Egern 从 URL 安装：

```
https://raw.githubusercontent.com/xlpeak/surge-modules/main/JDjf/JDjf.yaml
```

修复：原版 3.6 里宽泛的 `api.m.jd.com/`（京粉全功能）排在前面，`union_message` 的请求先被它接走，CK 捕获脚本根本没机会跑，打开京粉 App 什么通知都没有。3.7 把 CK 捕获调到最前，`jd-union` 升级到 v9（先判 Cookie 再读 body）。

- `JDjf.yaml` — Egern 模块 3.7
- `jd-union-v9.js` — CK 自动捕获 v9（Egern 版）
