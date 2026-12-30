## 真问题

P2，单人路线选择和风险收益。正式站 [5a001e9](https://github.com/madlouse/tidal-lock/commit/5a001e9558325f91237f9537ce74bec7a8d70a05) 在 #20 和 #21 合并后出现了可重复的两箱路线。封锁难度下无须开火或观察就能反复成功，压低了先侦察、找掩体和反制的价值。

1. 单人、默认巡逻、封锁、第一人称、AR-30。搜首箱，稍退到 z 约 35.7，横向冲到 x 约 ±45.9。
2. 沿护栏向前，靠近 x 为 ±43 的东箱或西箱，搜完回到护栏，继续到 z 约 −35.6。全程不开火。
3. 横移到对岸撤离圈，按 Q 并守三秒。Mac mini M4 实站两局均在 27 秒撤离，东岸带出 1,280，西岸 2,040。[东岸开箱](https://raw.githubusercontent.com/madlouse/tidal-lock/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/east/new-east-open.jpg) · [东岸结算](https://raw.githubusercontent.com/madlouse/tidal-lock/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/east/finish.jpg) · [西岸结算](https://raw.githubusercontent.com/madlouse/tidal-lock/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/west/finish.jpg)。

[复现步骤和同种子数据](https://github.com/madlouse/tidal-lock/blob/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/README.md) · [原始结果](https://raw.githubusercontent.com/madlouse/tidal-lock/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/edges.csv)。固定 60 Hz、种子 23281 × 1 至 100，东西岸各 100 局。侦察和标准各 200/200，封锁 193/200。标准外环每秒带出价值 147.9，标准中路贴墙为 48.2。中路只取一箱。统计用于比较这几套完整打法，不能推算玩家胜率。

## 目标

保留长路避战的价值，让连续奔跑经过外环时有可见、可预判、可以用掩体或火力处理的巡逻遭遇。封锁难度需要额外判断，侦察难度仍便于学习。

## 范围与不做什么

仅调整默认单人巡逻中现有守卫的调查路线和出发时机，建议按种子安排外环交叉巡逻，复用路径规划、视线、提示和追击。对照实测，校正关卡文档中的地图尺度、补给和布防说明。不增加总人数、伤害或血量，不偷读遮挡后的玩家坐标，不在玩家接近时瞬移或凭空刷兵。不改物价、开箱规则、固定哨、侦察、双人、通信兵或 #12。

## 验收标准

- [ ] 同一 100 种子、左右岸各一次，60 Hz 的封锁无射击直跑合计撤离低于 90%，每岸仍有可成功的避战路线。两侧各有明确的巡逻接触，记录首次目击、损伤与撤离，并在 30 Hz 下复查。
- [ ] 对照一种普通玩家可执行的规避或反制方式。同种子对比至少出现原本失败而调整选择后成功的局，同时记录反例。中路与外环均保留可完成打法。
- [ ] 侦察、固定哨、双人仍沿用原巡逻计划。首箱、守卫数量和角色、安静起点、无瞬移、可通行、射线遮挡、出生公平与掉落随机序列不回退。
- [ ] 保留旧版同种子失败基线，附新版逐局结果和可复跑脚本。构建、规则和浏览器主流程通过。人工体感与脚本成绩分列。

## 已知冲突

云端 #30 也在调整守卫。使用独立分支，避开角色、呼援模块和房间协议。若其中一项先合并，另一项必须在最新主线核对角色、双人对称和资源清单。不要用覆盖历史清单的方式消解冲突。

## 批准出处

项目负责人已在《潮汐禁区》会话授权一体设计、开发、测试及测试通过后提交，此项来自 #25–#29 统一发布后的完整复验，承接扩大场景与行进遭遇两项要求。此工单不自动授权再次切换生产域名。

## 依赖

- Depends-on: #20
- Depends-on: #21

## 引用的架构说明编号

[01 产品目标](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/docs/01-prd.md) · [03 架构](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/docs/03-architecture.md) · [08 枪战评分](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/docs/08-combat.md) · [12 复用规则](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/docs/12-reuse.md)

## 执行档位

`standard`

## 允许改动的路径

- `src/patrol.js`
- `tests/shore-patrol.test.js`
- `scripts/check-shore-routes.mjs`
- `docs/level.md`
- `artwork/rig/SHA256SUMS`

## 客观验证契约

依赖按锁文件预装，验证契约离线执行。浏览器实测另附报告。

```json
{
  "commands": [
    "node --test tests/shore-patrol.test.js tests/patrol.test.js tests/sim.test.js tests/squad.test.js",
    "node scripts/check-shore-routes.mjs --verify",
    "shasum -a 256 -c artwork/rig/SHA256SUMS",
    "npm run build"
  ],
  "required_files": [
    "src/patrol.js",
    "tests/shore-patrol.test.js",
    "scripts/check-shore-routes.mjs",
    "docs/level.md",
    "artwork/rig/SHA256SUMS"
  ],
  "allowed_paths": [
    "src/patrol.js",
    "tests/shore-patrol.test.js",
    "scripts/check-shore-routes.mjs",
    "docs/level.md",
    "artwork/rig/SHA256SUMS"
  ],
  "forbidden_paths": [
    ".github/**",
    ".gitlab-ci.yml",
    "api/**",
    "server/**",
    "package*.json",
    ".env*",
    "src/sim.js",
    "src/squad.js",
    "src/weapons.js"
  ],
  "require_nonempty_diff": true,
  "timeout_sec": 180
}
```
