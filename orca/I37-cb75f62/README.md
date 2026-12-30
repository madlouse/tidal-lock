# 键鼠 J1 的撤离、入库、历史与重置 · #37

[工单](https://github.com/madlouse/tidal-lock/issues/37) · [原失败与时机复算](https://github.com/madlouse/tidal-lock/blob/5417a2b8833cf672a2e1f55589f012c0667c8c98/live/c4329b1/j1/README.md) · [变更](https://github.com/madlouse/tidal-lock/commit/cb75f62d14d737b5c24c220e7871ec1548143f46)。仅更改自动化与一行源文件摘要。比较基准为 [#38](https://github.com/madlouse/tidal-lock/pull/38) 的 `85119f4`，保留 #36 触屏 J6 全文。生产保持 [c4329b1](https://github.com/madlouse/tidal-lock/blob/c1f72db680bf9cb9dfc26b2262d9610aff765892/live/c4329b1/release/README.md)。Mac mini M4，Chrome 159.0.8154.113，960 × 540，Playwright 键鼠输入，2026-12-30 UTC。

## 复现与调整

原 J1 已击倒两哨、在[圈内开始治疗](https://github.com/madlouse/tidal-lock/blob/5417a2b8833cf672a2e1f55589f012c0667c8c98/live/c4329b1/j1/ring.png)，但 [50 HP 在包扎完成前被突击手击倒](https://github.com/madlouse/tidal-lock/blob/5417a2b8833cf672a2e1f55589f012c0667c8c98/live/c4329b1/j1/loss.png)。这条用例希望到达结算后的持久化断言。取消战斗随机性会失去测试真实操作流程的意义。

沿用标准固定哨和原输入，使用 HUD 实际距离，逐帧观察。12 米内结束冲刺，按住 Q 边走边治疗。2 米内停步并松开 Q，照旧检查正在撤离和圈内单次按 Q。仍须真正成功带出、刷新后只有对应物品、历史详情正确、新局全部重置。没有跳过击倒、改时限、固定种子、增加重试或放宽结算。

## 逐项检查

- [x] 本地 J1 连续 5/5。另用测试分支脚本直连未更改的正式站 1/1。有效截图见下方。
- [x] 三种尺寸完整触控 J6 3/3，完整本地 Chrome 52/52。[用例记录](tests.txt)
- [x] [Orca Kit 11/11](orca.json)，仅两条允许路径，282 项规则测试、343 条摘要、构建通过。机器目录已脱敏。#36、#37、主线、正式站的 59 个文件逐字节相同。[构建 SHA-256 与结算断言起至文件末尾的共同摘要](hashes.json)
- [x] 两版本 800 对输入逐对一致。独立 500 种子 × 4 档操作延迟，原输入 1,697 次撤离、303 次阵亡，提前到 12 米时为 2,000 次撤离、0 次阵亡，均无未结算。参见[复算脚本及口径](https://github.com/madlouse/tidal-lock/blob/5417a2b8833cf672a2e1f55589f012c0667c8c98/live/c4329b1/j1/README.md)与[数据](https://github.com/madlouse/tidal-lock/blob/5417a2b8833cf672a2e1f55589f012c0667c8c98/live/c4329b1/j1/holdout.json)。只反映给定操作时机下的稳定性。

## 候选键鼠用例直连正式站

进圈时已经恢复 100 HP，剩 1 个药包。4/4 命中，2 击倒，15 秒带出 1 个价值 720 的应急电池。仓库刷新后只有 1 个，历史显示相同的名称、数量和价值。此处验证新测试走法，未将它计入正式版原脚本的通过数。

![进圈](extract.png)
![结算](escaped.png)
![刷新后的仓库](stash-value.png)
![战绩详情](history-win.png)
