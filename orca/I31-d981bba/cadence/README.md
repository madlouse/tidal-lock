# #31 · 出发时机对外环的影响

2026-12-30 UTC，在 Mac mini M4、Node 22.23.1 上复核。试修只在 [PR #32](https://github.com/madlouse/tidal-lock/pull/32)，未合并、未上线。单人模拟由 [game.js 第 229 行附近](https://github.com/madlouse/tidal-lock/blob/d981bba613b43df6c2a0f3f82db0e2e706ac24bd/src/game.js#L184-L230)的 16 ms 定时器及输入边沿驱动。为区别于先前 60 Hz 和 30 Hz 的验证，对照固定 16 ms 步长，也就是 62.5 Hz。实际浏览器计时会抖动，间隔并非固定。游戏逻辑更新频率与显示器 120 Hz 是不同的测量。

**结论**　封锁难度下，取首箱后等 0 至 6 秒再走，两岸护栏直跑从 94%–96.5% 降到 66.5%–68.5%。内侧有更多成功样本，收益主要集中在西岸。东岸等 1.536 秒时两种走法都是 74/100，且有 10 个种子转败为胜，另 10 个反向变化。同一条路线无法在所有开局都取胜。不要把绕行写成必胜提示。

| 首箱后额外停留 | 原版护栏 | 试修护栏 | 试修内侧 | 改走内侧由败转胜 | 由胜转败 | 东岸多撤离 | 西岸多撤离 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 0 | 188 | 133 | 159 | 37 | 11 | 7 | 19 |
| 0.512 秒 | 188 | 134 | 156 | 39 | 17 | 1 | 21 |
| 1.536 秒 | 191 | 136 | 152 | 30 | 14 | 0 | 16 |
| 3.072 秒 | 191 | 137 | 151 | 29 | 15 | 1 | 13 |
| 6 秒 | 193 | 134 | 150 | 30 | 14 | 6 | 10 |

每行每条路线都是相同的 100 个种子，各跑东西岸一次。分岸每组 100，合计 200。两个版本、两条路线、两个方向、五种节奏、一百种子，共 4,000 局，全部得到撤离或阵亡结果。复用种子不能当成新增的独立玩家数。这批也不并入[原六组比较与 M4 八局](https://github.com/madlouse/tidal-lock/blob/e40de0fb3fc6d61b75bc4d1adaa241f504ef3401/orca/I31-d981bba/README.md)。八局普通大厅随机尝试恰好是护栏 3/4、内侧 1/4，保留此反例。

[分岸与合计](results.csv) · [旧版逐局](base.csv) · [试修逐局](pr32.csv) · [复现脚本](timing.py) · [配对统计](summarize.py) · [运行日志](timing.log)。表格中的 `complete` 要求同一种子同岸同节奏的四条记录齐全。`contact` 为试修护栏局里该岸新增路线突击手实际开火，`before20s` 统计这些护栏尝试在游戏内 20 秒加本轮停留时间前受到过伤害的局数。两列不要求同一人造成伤害。四组首箱货值逐对核对一致。没有跳过碰撞、受击或死亡检查。

## 复跑

两个工作树分别是 [main 的 5a001e9](https://github.com/madlouse/tidal-lock/tree/5a001e9558325f91237f9537ce74bec7a8d70a05) 与 [PR 的 d981bba](https://github.com/madlouse/tidal-lock/tree/d981bba613b43df6c2a0f3f82db0e2e706ac24bd)。在独立输出目录运行这两个 Python 文件。用工作树实际路径代替下方两个参数。程序核对提交与已跟踪文件状态，读出试修中的 [raid 函数](https://github.com/madlouse/tidal-lock/blob/d981bba613b43df6c2a0f3f82db0e2e706ac24bd/scripts/check-shore-routes.mjs)，在取首箱后按指定时长给空输入，分别导入两个版本的模拟。不写入游戏目录。

```sh
python3 timing.py ../candidate ../shore
python3 summarize.py
```
