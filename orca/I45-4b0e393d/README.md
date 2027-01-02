# #45 · 重进不会再被同一张天空贴图拖住

本地 Mac mini M4 · macOS 27.0.1 26A434 · 16 GB · Chrome 159.0.8154.113 · Playwright 1.66.1 · WebKit 27.2。独立后台浏览器，Chrome 通过 ANGLE Metal 驱动 M4。当前结果覆盖 [工单 45](https://github.com/madlouse/tidal-lock/issues/45) 的[提交 4b0e393d](https://github.com/madlouse/tidal-lock/commit/4b0e393d70337a032483927f5716fd944ef615e9)。生产网络和 #12 多配置长跑需独立取证。

## 反例与对照

本机通过 HTTP 服务发送 [同一构建的 62 项文件](manifest.json)，响应禁用 HTTP 缓存。暖启动组从第二次请求起把天空贴图延迟 13 秒，正常组没有延迟。以同浏览器、同质量、同渲染路径和同序号计算差值。下表为从点部署到场景可用的毫秒数。

| 路径 | 依次四局 | 请求次数 |
| --- | --- | --- |
| [修复前的主线](before/old-auto-page/log.json) · 自动 | 1051 / 13726 / 13646 / 13683 | 4 |
| 自动对照 | 987 / 607 / 594 / 568 | 1 |
| 自动延迟 | 949 / 623 / 641 / 561 | 1 |
| 精细延迟 | 797 / 582 / 571 / 546 | 1 |
| 节能延迟 | 603 / 433 / 430 / 423 | 1 |
| WebKit 自动延迟 | 941 / 691 / 637 / 643 | 1 |

- [26 组、92 局](cases.csv) 中的 21 对重进，最大额外耗时 47 ms。主线程和 Worker 各局只共享 137252 字节的 WebP 数据，位图由每局单独创建。Worker 测试在浏览器内控制能力检测以选择对应分支，未测独立低配机器。
- [首次 13 秒无响应](sky/late-auto-page/log.json)切到程序生成的地平线。五组服务器观测断开用时 752–756 ms。Worker 分支的浏览器页面无法直接采集线程内部的取消信号，使用同一服务器的断开时刻。750 ms 限制的是可选资源下载和解码，未限制整局进场总耗时。另测 [503](sky/error-auto-page/log.json)、[损坏文件](sky/corrupt-auto-page/log.json)、[断网](sky/closed-auto-page/log.json)、[延迟解码](sky/slowdecode-auto-page/log.json) 和 [Worker 回退](worker/late-auto-worker/log.json)。解码后人为延迟 2.7 秒才返回的位图已关闭，未上传到下一局。直接断开 socket 还观测到浏览器内部重试，[单列为网络行为](sky/drop-auto-page/log.json)。
- [区域差异](pixels.csv) 为 1280×720 同一出生点原始截图的 RGB 平均绝对差。18 对复用与 8 对恢复的天空区域差值均为 0。切到备用天空的 8 对均有变化。枪身受待机呼吸影响，局部差异有保留。仓库只附代表图，其余原图保留在本机。

[自动基线](sky/normal-auto-page/raid-2.png) · [自动复用](sky/warm-auto-page/raid-2.png) · [精细](sky/warm-high-page/raid-2.png) · [节能](sky/warm-low-page/raid-2.png) · [Worker](worker/warm-auto-worker/raid-2.png)

![超时当局备用天空](sky/late-auto-page/raid-1.png)

![下一局恢复](sky/late-auto-page/raid-2.png)

## 已取消的 Worker 脚本

- 只让首个 Worker 等待 35 秒，[前一候选版](before/worker-reentry/log.json)取消后重进用时 20951 ms。剥离游戏后，[同一脚本小样](before/worker-sample.json)原地址需要 20029 ms，备用地址 5 ms。页面未等到第一条回复时才切换地址，恢复后沿用刚成功的地址。总共只有两个地址。
- 同版 [兼容路径正常首局](worker/normal-auto-worker/log.json) 1063 ms。延迟、取消、重进，独立检查 830 ms，整合复跑 815 ms。两次都在第 35 秒后保持单一场景。开发服务器的 Chrome 与 WebKit 都复验过。
- [从文件打开并断网](offline-worker/log.json)，第一轮检查将全部 Worker 当成渲染线程，误把 4 个当成应有 3 个，[失败保留](before/offline-total.json)。重新逐个核对初始化消息，3 个渲染线程、1 个音效线程都已关闭。三局均无外部请求。

## 首次进场整合回归

同一构建也复跑 [14 组共享脚本恢复](quick/)、[13 组慢加载与故障](safe/)、[3 组独立 WebKit 重试](serial/)及 [12 次取消再进](cycle/cancellations/log.json)。[各项时间](recovery.csv) 与 [取消记录](returns.csv) 逐行保留。旧请求返回后新局仍只有一张战场画布。详见 [首次进场验收](https://github.com/madlouse/tidal-lock/issues/44)。

## 资源与帧时间

- [空白配置连续 72 局](memory/rounds.json)。第一、三人称各 36 局。页面只请求一次天空资源。首局 791 ms，71 次重进中位 575 ms，最长 822 ms。[回收后](memory/counts.json)初始大厅 39 个监听器，第 4 至 72 局均为 43 个，JS 已用堆在第 4 和第 72 局分别为 9.69 和 10.80 MiB。[结束快照](memory/detached.json)没有脱离文档的节点。该组没有给游戏内对象加探针。
- [三档试射各三轮](rig-stats/rounds.csv)每秒更新 60.095 次，帧间隔 P95 18.1 ms，最长 32.4 ms。[换肩动作期间](rig-stats/camera.csv)最大间隔 18.8 ms。54 发回执和绘制确认最慢为 18.4 和 32.4 ms。[全部超 100 ms 的记录](rig-stats/gt100.csv)为 27 次举镜及 18 次换枪的动作回执。[精细档第 2 轮](rig/high-4.json)在狙击举镜完成后、下一枪之前有 32.4、26.1、25.7 ms 的间隔，三项均保留。这些是游戏内指标，不能代替屏幕到眼睛的延迟测量。
- [Orca Kit](checks.json) 的 14 条命令及 21 个检查全部通过。另有 [单元 305](method/unit.txt) / [Chrome 56](method/e2e.txt) / [WebKit 5](method/recovery.txt) / [单文件](method/offline.txt) / [试射导出](hosted/log.json) / [双人](pair/log.json)。第二端人为等待 9504 ms，两端均保持准备阶段，倒计时与共享结算通过。

复核可在此目录执行 `python3 -B verify.py`，校验门禁、构建、实测数据、文件哈希及主要指标。原始表、[采集程序](method/)和[汇总](results.json)可单独审阅。部署和真实公网房间的结论另见原工单。
