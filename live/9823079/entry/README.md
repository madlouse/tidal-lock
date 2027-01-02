# 《潮汐禁区》进场修复 · 正式站复验

[正式站](https://tidal-lock.vercel.app/) · [主线 98230797](https://github.com/madlouse/tidal-lock/commit/98230797f72a0320bd2c622410c77a2fc239c540) · [代码与站点对应记录](release.json) · [原始数据复算](verify.py)

## 发布追溯

| 项目 | 核验结果 |
| --- | --- |
| [首次进场 #44](https://github.com/madlouse/tidal-lock/issues/44) | [PR #46](https://github.com/madlouse/tidal-lock/pull/46) 合并后为 c0007264，见 [独立门禁与反例](https://github.com/madlouse/tidal-lock/blob/c65289ebb6f9fcecfe4e41b863dbb4c989fab077/orca/I44-b34df5ba/README.md) |
| [重复进场 #45](https://github.com/madlouse/tidal-lock/issues/45) | [PR #47](https://github.com/madlouse/tidal-lock/pull/47) 合并后为 98230797，见 [同版合并前实测](https://github.com/madlouse/tidal-lock/blob/8ae932e135414c3e996d99f96a23022ebd8f77ce/orca/I45-4b0e393d/README.md) |
| 源码与构建 | 重新检出合并后的 main，校验 [345 项](release/sums.txt)、[305 条单元](release/unit.txt)、[HUD 与背包](release/hud.txt)，和候选产物逐字节相同 |
| 正式域名 | 从 [前版](release/pre-promote.json) 切到 [当前部署](release/live.json)。[预发布校验](release/pre-release.json)与 [正式域名逐项校验](release/verified.csv) 均命中 62 项，共 9,328,760 字节 |
| 硬件和测量 | Mac mini M4，macOS 27.0.1，16 GB，Chrome 159.0.8154.113，独立后台进程，实际 WebGL 使用 Apple M4 Metal。触屏为桌面模拟 |

## 自然网络

- [无请求拦截的四次正式进场](now/normal-auto-page/log.json)依次为 2876 / 641 / 800 / 604 ms。只有一次天空贴图请求。以点部署到游戏内生命值出现计时，包含公网下载、解码和 GPU 准备。
- [双人房间](pair/log.json)是同一台 Mac 上两个隔离的浏览器上下文。两端均只报告五项真实进度，倒计时前分别收到 9 和 9 次保持 180 秒的状态。另用 [公网房间协议](release/room.json) 实测共享开箱和房主断线，队友以 42 点生命、2 次击倒撤离，物资结算为 720。
- [独立试射页](check/log.json)与本次构建一致，6 发样本完整。多配置与稳定性结论单独回填 [#12](https://github.com/madlouse/tidal-lock/issues/12)。

[房主视角](pair/host.jpg) · [队友视角](pair/guest.jpg) · [独立试射结算](check/result.jpg)

## 只在 QA 浏览器制造延迟

没有改站点或服务端。脚本用 Playwright 暂停本次浏览器的指定请求。故障组不能代表自然网络分布。[逐项数据](entry.csv) ｜ [12 次取消耗时](returns.csv)

- 首次行动程序等待时，第 8333 ms 采到继续等、重试和返回提示。键盘取消至大厅战绩可操作 44 ms。模拟 640×360 横屏触摸时，模型延迟时第 26577 ms 采到明确超时，原页重试 2437 ms 进场。程序与模型均单独延迟 35 秒，旧响应释放后仍只有一张战场画布。
- [连续取消](cycle/cancellations/log.json)在 Esc 和点击间交替，耗时 25–66 ms，第 13 次用 14978 ms 正常进场。退出后没有残留画布。此组单独计数，不能将监听器绝对值与普通局混用。
- [兼容分支重试](worker/worker-quick-desktop-worker/log.json)用 1317 ms。控制能力识别以覆盖该分支，实际仍由 M4 渲染。[先失败再恢复](new/field-error-desktop/log.json)及 [568×320 的共享脚本](new/core-retry-mini/log.json) 均同页重进。
- [暖启动](sky/warm-auto-page/log.json)在第二个天空请求起附加 13 秒延迟，实测只需一个请求。四次分别为 1916 / 570 / 574 / 541 ms。[首次天空请求悬挂](sky/late-auto-page/log.json)则在 751 ms 发出取消信号，三局耗时 4340 / 962 / 563 ms。第一局使用备用天空，第二局恢复正常资源，第三局复用，旧响应没有写入新场景。

![首次进场等待](new/game-escape-desktop/slow.jpg)
![横屏超时与重试](new/field-timeout-touch/expired.jpg)
![同一页重进恢复](new/field-timeout-touch/arrived.jpg)

[备用天空](sky/late-auto-page/raid-1.png) · [次局恢复](sky/late-auto-page/raid-2.png) · [重复进场](sky/warm-auto-page/raid-3.png)

## 额外发现 · 冷启动后连续快速取消

页面还没完成首局。看到第一条装备请求就交替按 Esc、点返回并打开战绩。每次确认余额、历史及旧画布，退出战绩后再次操作，最后一次让加载正常完成。两次自然公网对照没有路由拦截，额外记录浏览器网络时序。下面是压力测试，含每次返回后检查和回收的耗时。正常四局与这些样本分开看。

| 样本 | 条件 | 取消次数 | GLB 发起 / 取消 | 最终进场 ms |
| --- | --- | ---: | ---: | ---: |
| [pub1](controls/pub1/log.json) | 公网 · 拦截单模型 | 12 | 78 / 72 | 7669 |
| [pub2](controls/pub2/log.json) | 公网 · 拦截单模型 | 12 | 78 / 72 | 13713 |
| [natural1](controls/natural1/log.json) | 公网 · 无拦截，采集器断言失败 | 12 | 78 / 72 | 10124 |
| [natural2](controls/natural2/log.json) | 公网 · 无拦截 | 12 | 78 / 72 | 22359 |
| [loc1](controls/loc1/log.json) | 本地 · 仅中断指定模型 | 12 | 18 / 12 | 805 |
| [loc2](controls/loc2/log.json) | 本地 · 仅中断指定模型 | 12 | 18 / 12 | 781 |
| [cold](cold-burst/cold/log.json) | 本地 · 各模型延迟 900 ms，等待 0 ms 再取消 | 0 | 6 / 0 | 1848 |
| [once](cold-burst/once/log.json) | 本地 · 各模型延迟 900 ms，等待 200 ms 再取消 | 1 | 12 / 6 | 1680 |
| [fast](cold-burst/fast/log.json) | 本地 · 各模型延迟 900 ms，等待 0 ms 再取消 | 12 | 78 / 72 | 1636 |
| [short](cold-burst/short/log.json) | 本地 · 各模型延迟 900 ms，等待 250 ms 再取消 | 6 | 42 / 36 | 1637 |
| [slow](cold-burst/slow/log.json) | 本地 · 各模型延迟 1500 ms，等待 510 ms 再取消 | 4 | 30 / 24 | 2263 |
| [away](cold-burst/away/log.json) | 本地 · 各模型延迟 900 ms，等待 150 ms 再取消 | 2 | 18 / 12 | 1710 |

- [无拦截第 2 组](controls/natural2/log.json)最后一次点击后，用时 22359 ms。6 个模型的响应头用时 11360–11404 ms。客户端发出了 78 条模型请求，其中 72 条取消，不能由此推算实际传输字节或归因到某个网络节点。[取消前](controls/natural2/pending-12.jpg) · [返回大厅](controls/natural2/home-12.jpg) · [恢复进场](controls/natural2/match.jpg)
- 本地另用相同生产产物，给所有模型都加确定的响应延迟，按首个 GLB 请求计时。网络不排队时最后一局没有同幅变慢，重复请求数量仍可稳定复现。此问题出现在首次装备尚未就绪时，另行跟进。[逐组复算](bursts.csv)
- natural1 最初通过挂钩计数，未启用拦截时该计数为 0，脚本在退出后报错。保留原始记录与 [旧脚本](method/cycle-diag-v1.mjs)，改用浏览器实际的 Network 事件核对后重新运行 natural2。旧记录只作观察。

## 早期结果和采集修正

- [首次横屏样本](attempts/new/field-timeout-touch/log.json)的起点为调用自动点击。第 10257 ms 采到提示，未通过从发起点击算 10 秒的额外断言。期间剩余装备由 6 变为 1，本次没有记录最后进展时间，因此不能据此确认无进展时间。[当时画面](attempts/new/field-timeout-touch/slow.jpg)
- [第二轮](attempts/new_2/field-timeout-touch/log.json)监听按钮本身，点中内层文字时没捕获起点，三个延迟场景读到空时间并中止。保留两轮样本。首版在键盘或按钮退出后给同一请求重复登记了记录函数，同时间、同 URL 的两条日志不能算两次下载。首轮 Worker 样本也受此影响。[原采集脚本](method/public-entry-v1.mjs) · [中间版](method/public-entry-v2.mjs)
- [完整复验](new/field-timeout-touch/log.json)用按钮及子元素的点击捕获和页面内容变化复算，同时保留调用点击的计时断言。点击事件后 963 ms 剩 1 项，8965 ms 提示可重试，25971 ms 报超时。距最后一次有效进展各为 8002 和 25008 ms。[复验脚本](method/public-entry.mjs)

## 测量边界

本次为 2027-01-02 UTC 单机 Chrome 自动操作。WebKit 恢复、三档画面、离线、35 秒延迟的完整矩阵都在同内容的候选构建上验证。公网双人不注入本地 9.5 秒阻塞，脚本控制台只在本地计算的等待差值在公网显示为 NaN。公网改用双方的原始消息时间戳核对进度和倒计时。首次超时与已完成首局后的重复进入分别通过复验。冷启动连续取消时的请求放大仍需处理，两组网络不能用来单独推断原因。

目录中可运行 `python3 -B verify.py` 复算。公网切换只迁移域名，新旧部署之间无法迁移已经开始的房间。
