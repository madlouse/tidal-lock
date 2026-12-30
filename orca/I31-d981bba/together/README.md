# 外环巡逻与通信兵 · 兼容性预演

2026-12-30 UTC，Mac mini M4，macOS 27.0.1，Node.js 22.23.1，Chrome 159.0.8154.113。对 [#32 的 d981bba](https://github.com/madlouse/tidal-lock/commit/d981bba613b43df6c2a0f3f82db0e2e706ac24bd) 和 [#33 的 327bb2c](https://github.com/madlouse/tidal-lock/commit/327bb2caaad4dd139a28cb1d0c9a4f9c3e0606b2) 做本地组合验证。共同基线 [5a001e9](https://github.com/madlouse/tidal-lock/tree/5a001e9558325f91237f9537ce74bec7a8d70a05)。没有对任一 PR 或 main 执行合并、提交或推送，未发布。以下结果仅对指定的两个头提交有效，不代替实际合并后的重验。

## 从源码到规则

在临时 Git 对象库里用 `git merge-tree --write-tree --name-only` [正向](preview.txt)和[反向](reverse.txt)预演，输出相同文件树 `fb2d555ec33e5e2080b46c7fb2d8c53918015e59`，无文本冲突。导出这棵树，锁文件与主线相同。[相对通信兵版本的改动](paths.txt)仍限于 #31 的五条路径。未手工改游戏、清单或测试。

- [校验清单](hashes.log) 344/344。所有清单文件均在树内，api、public、scripts、server、src、tests 六个目录在树里的 279 份文件均列于清单。
- [npm test](tests.log) 279/279，未跳过。[生产构建](bundle.log)通过。
- [单独的 #33 与临时组合对照](equivalent.log)覆盖两批共 200 个种子。侦察、各档固定哨、双人标准固定哨和巡逻，在起点与第 270 步状态完全一致。单人标准与封锁默认巡逻在开局除突击手一对外一致，第 70 步首箱和补给序列相同。[脚本](combined-equality.mjs)分别从 signal-only 和 specimen 两个源码目录加载模拟。

## 单独的 #32 与临时组合对照

每组复用原先 100 个种子，再用第二批 100 个种子。两种难度、两种频率、左右岸、护栏和内侧两条路，共 3,200 个配对。首箱货值和两岸对应突击手的外环出发横坐标字段全部一致。与 #32 对照，11 局由撤离变阵亡，10 局反过来。384 局结束时 HP 读数变化。每种打法按游戏内规则判断输赢，没有过滤失败。

| 封锁难度 | #32 护栏 | 临时组合护栏 | #32 内侧 | 临时组合内侧 |
|---|---:|---:|---:|---:|
| 60 Hz 原种子 | 136/200 | 137/200 | 156/200 | 156/200 |
| 60 Hz 第二批 | 119/200 | 121/200 | 144/200 | 141/200 |
| 30 Hz 原种子 | 139/200 | 137/200 | 156/200 | 156/200 |
| 30 Hz 第二批 | 121/200 | 121/200 | 136/200 | 137/200 |

[标准与封锁对照](comparison.csv) · [临时组合原批次](shoreline.log) · [临时组合第二批](extra.log) · [#32 原批次](../routes/final.csv) · [#32 第二批](../routes/holdout.csv) · [统计脚本](pair-summary.py)。原批次和第二批分别使用下方两条命令。统计脚本需把 #32 的两个 CSV 放在脚本所在目录的同级目录 `balance` 下。两次验证都通过原门槛。

```sh
node scripts/check-shore-routes.mjs --verify --details > shoreline.log
node scripts/check-shore-routes.mjs --verify --extra --details > extra.log
```

## 触控与开局

本机临时生产构建，Chrome 无头模式，触摸为浏览器模拟。[定向用例 10/10](paired.log)。默认巡逻从[首箱安静](quiet.png)到[前进接敌](contact.png)，以及[背包操作](pack.png)、两种竖屏、重试与触控战斗均通过。

J6 标准档会在大厅取消巡逻，验证的是固定哨。三种尺寸各一次，均在 14 秒撤离。四发命中四次，击倒两人。对照游戏结算和刷新入库，[568 × 320](touch-brought-back-568.png) 与 [844 × 390](touch-brought-back-844.png) 各带出 4,680，[1180 × 820](touch-brought-back-1180.png) 带出 560。保留云端记录的失败，Mac 上各一次通过不能证明已消除偶发阵亡。没有把该结果算成实体移动设备或 #33 独立版本的验收通过。
