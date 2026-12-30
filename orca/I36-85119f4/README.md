# 触控撤离的测试可靠性 · #36

[工单与原始复现](https://github.com/madlouse/tidal-lock/issues/36) · [正式版 c4329b1](https://github.com/madlouse/tidal-lock/blob/c1f72db680bf9cb9dfc26b2262d9610aff765892/live/c4329b1/release/README.md) · [本次测试变更](https://github.com/madlouse/tidal-lock/commit/85119f4daec62668ca5996edf9ea7591a93f3c3b)。2026-12-30 UTC，Mac mini M4，macOS 27.0.1，Google Chrome 159.0.8154.113。自动化触点在浏览器模拟横屏运行，未覆盖实体手机或平板。**仅测试分支，未发布。**

## 为什么改路线

在正式版原用例中，已打倒两个固定哨，摇杆和药包都得到响应，却可能在治疗完成前被右方狙击手击倒。[进圈时还有 26 HP](https://github.com/madlouse/tidal-lock/blob/f3e9d4d9d96cd7f88314415fdaef9d1d30767f03/live/c4329b1/j6/in-ring.png) · [阵亡](https://github.com/madlouse/tidal-lock/blob/f3e9d4d9d96cd7f88314415fdaef9d1d30767f03/live/c4329b1/j6/settlement.png)。旧版和新版按 240 对输入重放，均有 17 次同类阵亡且未触发通信兵。[原版对照](https://github.com/madlouse/tidal-lock/blob/9510cfce659a789e66a978c8ee4981f531e7c541/orca/relay-49e22d3-fc1b1b2/README.md)。

保持标准难度、固定哨、长按搜索和两次击倒确认。距撤离点 18 米先左斜跑，13 米右斜跑，8 米回正步行，6 米开始双指治疗，2 米停。按下时已受伤必须看到治疗图示。满血时允许明确的“已满血”提示，或因读数后受击直接开始治疗。必须真的撤离、带货、刷新后仍有同件物品。未替换种子、延长等待、重试或放宽通关条件。

![正式站 844 × 390 的候选触控路径](ring-844.png)

844 × 390 这局进圈图示可见，92 HP，2 击倒、4/4 命中，带回价值 560 的合金零件。[结算](touch-brought-back-844.png) · [568 进圈](ring-568.png) · [568 结算](touch-brought-back-568.png) · [1180 进圈](ring-1180.png) · [1180 结算](touch-brought-back-1180.png)

## 浏览器与反向验证

| 检查 | 实测 |
|---|---|
| 三种尺寸连续三轮 | 568 × 320、844 × 390、1180 × 820 各 3 次，本地 9/9 |
| 新用例直连未更改的正式站 | 三种尺寸各一次，共 3/3 |
| 本地完整 Chrome | 首轮 51/52，重跑 52/52。两轮均覆盖三种尺寸，J6 均通过 |
| 只删掉 6 米时第二指按下 | 3/3 在治疗图示断言处如期失败 |
| 刚进场满血，两指同时操作 | 独立探针三种尺寸均出现“已满血”，仍有 2 个药包。844 × 390 省掉第二指时在反馈断言处失败 |

[用例与预期失败](tests.txt) · [满血截图](full-844.png) · [满血探针片段](full-hp-probe.txt)。记录中的 negative36 和 negative36b 是改稿过程，对应只在受伤时检查的早期版本。移除第二指后有 1 次通过、3 次被拦，暴露出满血起按缺少反馈验证。最终版另有 strict-negative36 及 fullhp-miss36 对照。反向测试只在外部副本省掉 `await contact('touchStart',walk,heal)`，未改游戏代码。正式站的**原版用例**两轮 51/52、52/52 单列在[发布记录](https://github.com/madlouse/tidal-lock/blob/c1f72db680bf9cb9dfc26b2262d9610aff765892/live/c4329b1/release/README.md)，不计入测试改稿结果。

首轮唯一失败是未改动的键鼠 J1。进圈时 50 HP，治疗完成前被 6 米处突击手击倒。旧版和正式版在 800 对输入下记录一致，均无通信兵呼援。[独立工单 #37](https://github.com/madlouse/tidal-lock/issues/37) · [本地截图、原断言及对照](https://github.com/madlouse/tidal-lock/blob/5417a2b8833cf672a2e1f55589f012c0667c8c98/live/c4329b1/j1/README.md)。J1 不在本次变更内。

## 输入时机与战斗结果

| 输入样本 | 右前先行，4 米治疗 | 右前先行，6 米治疗 | 左前先行，6 米治疗 |
|---|---|---|---|
| 100 种子 × 6 档固定延迟 | 549 / 51 / 0 | 595 / 5 / 0 | 600 / 0 / 0 |
| 200 种子 × 3 档扰动 | 488 / 110 / 2 | 未测 | 600 / 0 / 0 |
| 另取 500 种子 × 3 档扰动 | 1,211 / 289 / 0 | 未测 | 1,500 / 0 / 0 |

格内依次为撤离、阵亡、模拟结束仍未结算。每组对照使用相同种子和延迟，所有样本均击倒两哨。扰动覆盖搜箱、开火、停顿和距离触发后的反应时间，转向等延迟分别从 0–2、0–6、0–9 个 60 Hz 步长中取值。独立的 1,500 局新路线中有 1,484 局开始过治疗。这里衡量特定输入的稳定性，不能外推玩家胜率。

[对照汇总](simulations.json) · [固定数据](variants-fresh.json) · [最初 200 个种子](https://github.com/madlouse/tidal-lock/blob/f3e9d4d9d96cd7f88314415fdaef9d1d30767f03/live/c4329b1/j6/jitter-0.json) · [另 500 个种子](jitter-200.json)。在检出的项目根目录放置 [fixed.mjs](fixed.mjs) 和 [jitter.mjs](jitter.mjs)，Node.js 22.23.1。下列命令已对发布的两份脚本复跑，固定与独立样本各自的 JSON 和汇总逐字节相同。

```sh
mkdir -p log
node fixed.mjs '[[18,13,8,4,14],[18,13,8,6,14],[18,13,8,6,-14]]' --fresh
node jitter.mjs 200 0
node jitter.mjs 500 200
```

**工程检查。** [Orca Kit 11/11](orca.json)，本机路径已脱敏。严格限定测试与清单两项变更，343 条源文件摘要、282 项测试、构建通过。[59 个构建文件](builds.json)与 c4329b1 及正式站逐字节一致。#32 的外环巡逻未包含在内。
