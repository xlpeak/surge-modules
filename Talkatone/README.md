# Talkatone

Talkatone 去广告 + 分流模块，v7（2026-12-09），2026-12-09 放到 GitHub 常驻，
之前 muse.ai 的下载链接 2026-11-23 已过期。

v7 改动：Talkatone 相关全部走 AIGC（美国节点），不留 Proxy。
原因是 Proxy 是 Smart 策略组，会自动选最快节点（65ms），几乎肯定不是
美国节点（AIGC 里的美国节点是 179ms）；v6 只把 tktn.be/at/xmpp 走了 AIGC，
talkatone.com、IP 段等还走 Proxy/Smart，流量一分流到非美国节点，
Talkatone 就一直“Talkatone is connecting”，消息发不出去。
用户确认是老号（(619) 800-0688，有 11 月/12 月聊天记录），不是注册问题。

源：fmz200 Talkatone（作者奶思，2026-11-11）+ LOWERTOP 列表，去广告 69 条唯一域名，
MITM 只有 alt-r.my.com 和 imgx.jampp.com。

## 安装

Surge 里安装模块：

```
https://raw.githubusercontent.com/xlpeak/surge-modules/main/Talkatone/Talkatone.sgmodule
```

装之前先把手机里旧的 Talkatone 模块都删掉，只留这一个。
装完 AIGC 组里选一个美国节点，彻底退出 Talkatone 再重开。

## 分流

- Talkatone 相关全部走 **AIGC** 组（美国节点）：`tktn.be`、`tktn.at`、
  `xmpp*.tktn.be`、talkatone.com、vm.talkatone.com、贴图等域名和 5 个 IP 段
- 去广告域名 REJECT 在前

策略名区分大小写：配置里的组叫 `Proxy`（首字母大写），不是全大写的 PROXY，
写错会报“未知策略”，规则全部失效。

为什么不留 DIRECT：2026-11-21 实测，模块全关、Surge 全关都连不上，
只有 Shadowrocket 全局（全部走代理）能连上，说明在国内直连走不通，
Talkatone 必须走代理。上游原模块的 DIRECT 是给海外用户用的。

## 登录不上怎么办

这个模块只管登录后的日常使用，登录本身是另一回事，Talkatone 会主动拦 VPN：

- 登录报 “login is blocked by your network / may happen when connecting via a VPN”，
  就是出口 IP 被 Talkatone 当成 VPN 拦了，换个美国节点再试，机房共享 IP
  被拦的概率高，住宅出口最稳。
- 上游原模块的原话：登录失败可以把 `tktn.at` 临时改成 DIRECT 登上后
  再改回来。但在国内直连一般走不通，这条只是备选。
- 如果是新号注册，Talkatone 只给美国/加拿大用，机房/共享 IP 注册更容易失败，
  同样优先换干净的美国住宅出口。
- 登录方式如果是 Google 账号，还要确认 Google 登录本身能走通。

登录时 Talkatone 界面到底显示什么（卡在 Connecting，还是明确报 blocked，
还是输完账号密码后失败），发截图来，看到报错原文才能定位是节点、还是
登录接口、还是账号本身的问题。
