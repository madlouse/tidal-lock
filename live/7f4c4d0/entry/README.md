# 《潮汐禁区》进场修复 · 正式站复验

[正式站](https://tidal-lock.vercel.app/) · [主线 7f4c4d01](https://github.com/madlouse/tidal-lock/commit/7f4c4d019ccdf286de06aed36f82035ad7f9aa95) · [代码与站点对应记录](release.json) · [原始数据复算](verify.py)

## 发布追溯

| 项目 | 核验结果 |
| --- | --- |
| [首次进场 #44](https://github.com/madlouse/tidal-lock/issues/44) | [PR #46](https://github.com/madlouse/tidal-lock/pull/46) 合并后为 c0007264，见 [独立门禁与反例](https://github.com/madlouse/tidal-lock/blob/c65289ebb6f9fcecfe4e41b863dbb4c989fab077/orca/I44-b34df5ba/README.md) |
| [重复进场 #45](https://github.com/madlouse/tidal-lock/issues/45) | [PR #47](https://github.com/madlouse/tidal-lock/pull/47) 合并后为 98230797，见 [合并前实测](https://github.com/madlouse/tidal-lock/blob/8ae932e135414c3e996d99f96a23022ebd8f77ce/orca/I45-4b0e393d/README.md) |
| [首次加载反复取消 #48](https://github.com/madlouse/tidal-lock/issues/48) | [PR #49](https://github.com/madlouse/tidal-lock/pull/49) 合并后为 7f4c4d01，见 [同版压力与回归测试](https://github.com/madlouse/tidal-lock/blob/26439435ca9b056172ac8113a492460ed487cbad/orca/I48-0e34f945/README.md) |
| 源码与构建 | 重新检出合并后的 main，校验 [345 项](release/sums.txt)、[311 条单元](release/unit.txt)、[HUD 与背包](release/hud.txt)，和候选产物逐字节相同 |
| 正式域名 | 从 [前版](release/pre-promote.json) 切到 [当前部署](release/live.json)。[预发布校验](release/pre-release.json)与 [正式域名逐项校验](release/verified.csv) 均命中 62 项，共 9,329,368 字节 |
| 硬件和测量 | Mac mini M4，macOS 27.0.1，16 GB，Chrome 159.0.8154.113，独立后台进程，实际 WebGL 使用 Apple M4 Metal。触屏为桌面模拟 |

## 自然网络

- [首次即完成贴图加载的自然对照](now/normal-auto-page/log.json)四局依次为 5913 / 574 / 555 / 533 ms。只有一次天空贴图请求。以点部署到游戏内生命值出现计时，包含公网下载、解码和 GPU 准备。
- [双人房间](pair/log.json)是同一台 Mac 上两个隔离的浏览器上下文。两端均只报告五项真实进度，倒计时前分别收到 8 和 8 次保持 180 秒的状态。另用 [公网房间协议](release/room.json) 实测共享开箱和房主断线，队友以 81 点生命、2 次击倒撤离，物资结算为 2030。
- [独立试射页](check/log.json)与本次构建一致，6 发样本完整。多配置与稳定性结论单独回填 [#12](https://github.com/madlouse/tidal-lock/issues/12)。

[房主视角](pair/host.jpg) · [队友视角](pair/guest.jpg) · [独立试射结算](check/result.jpg)

## 只在 QA 浏览器制造延迟

没有改站点或服务端。脚本用 Playwright 暂停本次浏览器的指定请求。故障组不能代表自然网络分布。[逐项数据](entry.csv) ｜ [12 次取消耗时](returns.csv)

- 首次行动程序等待时，第 8289 ms 采到继续等、重试和返回提示。键盘取消至大厅战绩可操作 41 ms。模拟 640×360 横屏触摸时，模型延迟时第 26628 ms 采到明确超时，原页重试 3111 ms 进场。程序与模型均单独延迟 35 秒，旧响应释放后仍只有一张战场画布。
- [连续取消](cycle/cancellations/log.json)在 Esc 和点击间交替，耗时 29–66 ms，第 13 次用 2973 ms 正常进场。退出后没有残留画布。此组单独计数，不能将监听器绝对值与普通局混用。
- [兼容分支重试](worker/worker-quick-desktop-worker/log.json)用 1319 ms。控制能力识别以覆盖该分支，实际仍由 M4 渲染。[先失败再恢复](new/field-error-desktop/log.json)及 [568×320 的共享脚本](new/core-retry-mini/log.json) 均同页重进。
- [暖启动](sky/warm-auto-page/log.json)在第二个天空请求起附加 13 秒延迟，实测只需一个请求。四次分别为 4189 / 585 / 570 / 547 ms。[首次天空请求悬挂](sky/late-auto-page/log.json)则在 753 ms 发出取消信号，三局耗时 2570 / 953 / 617 ms。第一局使用备用天空，第二局恢复正常资源，第三局复用，旧响应没有写入新场景。

![首次进场等待](new/game-escape-desktop/slow.jpg)
![横屏超时与重试](new/field-timeout-touch/expired.jpg)
![同一页重进恢复](new/field-timeout-touch/arrived.jpg)

[备用天空](sky/late-auto-page/raid-1.png) · [次局恢复](sky/late-auto-page/raid-2.png) · [重复进场](sky/warm-auto-page/raid-3.png)

## 全部自然进场样本

每组使用独立配置，四局连续返回重进。[按次记录](natural.csv)保留所有正式站尝试。未对任何一组加网络拦截。原断言要求四局都有贴图上传，且全程只有一个天空请求。

| 顺序 | 第 1 至 4 局 ms | 天空请求 | 首次回退 ms | 原断言 |
| --- | --- | --- | --- | --- |
| [now](earlier/now/normal-auto-page/log.json) | 3438 / 899 / 561 / 552 | 2 | 751 | 未通过 |
| [now_2](now/normal-auto-page/log.json) | 5913 / 574 / 555 / 533 | 1 | — | 通过 |
| [now_3](earlier/now_3/normal-auto-page/log.json) | 2129 / 595 / 561 / 549 | 1 | — | 通过 |

首次记录四局均出现生命值 100、唯一战场画布。可选贴图在 751 ms 发出取消信号，首局使用[备用天空](earlier/now/normal-auto-page/raid-1.png)，第 2 局[正常恢复](earlier/now/normal-auto-page/raid-2.png)，第 3、4 局复用。上传和释放各 3 次，原断言失败。单独计入 #45 的一秒内回退、后续恢复场景。原始断言保持不变。

## 进展与提示计时

[全部 6 次采样](deadline-clocks.csv)逐次保留脚本调用、页面点击、最后下载进展和重试提示。#44 要求无进展 10 秒内提示。额外观察从测试程序开始调用点击到程序采到按钮是否在 10 秒内。两种结果分别报告。

- 初次 640×360 模拟触摸等待定位器 9.7 秒后中止。准备阶段从[还剩 6 项](earlier/new/field-timeout-touch/preparing.jpg)变为[还剩 1 项，按钮已显示](earlier/new/field-timeout-touch/unexpected.jpg)，没有采到精确间隔。该轮按未通过保留。
- [初次 568×320 模拟](earlier/new/core-retry-mini/log.json)从调用点击起 10,148 ms 采到提示，超出附加上限。页面实际点击至按钮显示 9,849 ms，其中最后一次加载进展到提示 8,001 ms。原页重进只出现一张战场画布。

## 首次装备下载反复取消 · 正式站对照

新建独立浏览器配置，看到首个中距装备模型请求后用键盘或点击返回，重复 12 次，让第 13 次进场。两次均未在浏览器拦截网络请求。每轮返回后核对余额、战绩、画布、焦点及回收状态。

| 公网版本 | 请求 | 取消 | 完成 | 最后一次进场 | 返回大厅 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [9823079](baseline/natural2/log.json) | 78 | 72 | 6 | 22359 ms | 29–66 ms |
| [7f4c4d0](controls/natural48/log.json) | 23 | 17 | 6 | 2808 ms | 28–103 ms |

发起的装备请求数减少 70.5%。公网两次测量处于不同网络时段，单次时间差不能全部归因到代码，也不用于预测每位用户的进场速度。是否满足额外等待上限，按[同机固定模型延迟对照](https://github.com/madlouse/tidal-lock/blob/26439435ca9b056172ac8113a492460ed487cbad/orca/I48-0e34f945/bursts.csv)验收。[初次发现](https://github.com/madlouse/tidal-lock/blob/7f070c5c242fcdc16269a26506f42d27853c59d7/live/9823079/entry/README.md) · [请求明细](bursts.csv) · [补充采样方法](method/cycle-diag.mjs)

横屏首次下载时，最后一次有效进展到出现提示间隔 8004 ms，到明确超时间隔 25012 ms。

[第 12 次取消前](controls/natural48/pending-12.jpg) · [大厅复原](controls/natural48/home-12.jpg) · [最后一局](controls/natural48/match.jpg)

## 测量边界

原检查脚本、阈值和部署均未改动。首次自然样本未满足每局都上传天空的附加断言。四局都能操作，备用天空和次局恢复均保留。随后两组独立配置均通过单次下载断言，正文选取先完成的 now_2，与其余两组并列展示。首次的两条横屏附加检查分别中断和超过脚本点击起算上限。相同四项完整重跑 new_2 通过，前一组的失败及两项成功样本在 [首次记录](earlier/new/) 中保留。独立脚本的 10 秒墙钟检查与工单要求的无进展时间分开报告。

公网双人组没有主动延迟，五项准备与倒计时直接来自房间状态。固定延迟 9.5 秒的客人由合并前同版的本地房间验证。模拟触摸无法代替实体设备，进入耗时也不等于物理鼠标到屏幕的输入延迟。

目录中可运行 `python3 -B verify.py` 复算。公网切换只迁移域名，新旧部署之间无法迁移已经开始的房间。
