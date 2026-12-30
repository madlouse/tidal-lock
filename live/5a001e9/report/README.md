# 潮汐禁区 · 5a001e9 正式版验收

## 正式版 8.8 / 10

五项需求已上线。默认单人开局能先搜箱再选择交火方向，双人房里能看到守卫分头推进，整理背包不会改变物资归属。**还不能签收 9 分**。封锁难度外环的避战收益仍然过高，实战里捕获两次超过 100 毫秒的长帧，实体触屏与独立玩家体验也缺实证。此前两轮得分为 8.0、8.6。

| [项目评分量表](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/docs/08-combat.md) | 得分 | 判断依据 |
|---|---:|---|
| 射击手感与命中 | 2.30 / 2.5 | SM-36 连发短促，AR-30 的枪口抬升、弹着和命中标记容易连起来看。SR-5 射后的枪机动作与声音可读。背光处握把和手套仍容易混在一起。 |
| 镜头与精确操控 | 1.85 / 2 | 第一人称、越肩、贴墙回收和左右换肩能连贯完成。锁屏下按 F 两次收到 WrongDocumentError，未恢复原生指针捕获，实际右键拖动和键盘仍可用。 |
| 敌我识别与行动 | 1.80 / 2 | 开局有观察时间，行进后有脚步方向提示，也能看到压近和两翼包抄。远处逆光下仍较依赖镜内标签判断兵种。 |
| 战术选择与挑战 | 1.65 / 2 | 主路可以借矮墙反击，反狙成功后仍要处理近身威胁。沿护栏取两箱后常能在不还击的情况下撤离，削弱高难度的路线选择。 |
| 完整度与可达性 | 1.20 / 1.5 | 转屏会释放移动和射击，背包交换与双端结算一致。首次回归保留一次阵亡失败。原生移动设备、外部试玩及偶发停顿仍待补证。 |

## 已上线的五项变化

- [#19 横屏交互](https://github.com/madlouse/tidal-lock/issues/19#issuecomment-8215328325)　触屏竖屏时提示转向，点击后尝试全屏和横屏锁定。WebKit 模拟环境缺少方向锁，手动旋转仍可继续。568、844、1180 像素宽的横屏都测试了双指移动开火、竖转横和暂停。30 发降至 25，旋转中保持 25，重新按才降到 24。
- [#20 场景扩建](https://github.com/madlouse/tidal-lock/issues/20#issuecomment-8215329318)　地图由 84 × 84 米扩成 96 × 96 米，补给从 10 处增至 12 处。封锁两岸各取两件，东岸带出 1,280，西岸 2,040。两局都用了 27 秒，刷新后账目相符。
- [#21 行进遭遇](https://github.com/madlouse/tidal-lock/issues/21#issuecomment-8215330316)　六次普通进场先停约 3 秒，均为 100 HP，无接敌提示。按住 Shift + W 后约 1.23–1.56 秒出现方向提示。警报、步枪点射和侧翼接近可以同时发生。
- [#22 双人守卫](https://github.com/madlouse/tidal-lock/issues/22#issuecomment-8215331276)　单人六名，双人八名，标准难度下支援距离从 39 米增至 43 米，基础伤害不变。两间公网房两端各自的编组编号一致。另一次房主掉线，访客击倒两名，余 87 HP，13.47 秒撤离。
- [#23 整理背包](https://github.com/madlouse/tidal-lock/issues/23#issuecomment-8215332226)　可选两格交换，能按价值降序排列，本局关包重开顺序保留。双人整理期间继续计时，两局分别入库 760 和 940。另一端均为零，未重复入账。

## 枪战与路线

一场完整试射中，SM-36 两发、AR-30 两发、SR-5 一发，5 发全中，4.63 秒清三靶。复听了游戏内数字音频，未测外放或耳机定位。冲锋枪双发间隔短，步枪声音较厚，狙击枪有明显低频和机件尾音。枪身上沿和湿地高光能区分轮廓，贴近敌人时肩甲、面罩和枪口动作清楚。中远距离遇到背光时，先看枪形和镜面反光更可靠。

正式站标准四局沿中路借墙、不射击，撤离两次。封锁六局仅看镜内标识找 38 或 44 米远哨，都能单发头部击倒。换回步枪后有三局成功，另外三局分别被 12、15、6 米处的巡卫击倒。固定路线对照里，标准贴墙可撤离 52/100，直冲为 32/100。封锁两条中路都为 0/100，[沿护栏取两箱却能撤离 193/200](https://github.com/madlouse/tidal-lock/blob/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/README.md)。

> **P2 · [#31 外环平衡](https://github.com/madlouse/tidal-lock/issues/31)**　默认巡逻、封锁、AR-30，取首箱后退到南侧通道，横移至海边护栏，沿岸搜一箱再到对岸撤离。全程不开枪，进圈按 Q。试修让部分现有突击手从开局就沿岸巡逻，让玩家能看到巡逻并选择绕行。验收要求原批次撤离低于 90%，两侧仍能避战，保留规避成功与反例。

[独立试修 PR](https://github.com/madlouse/tidal-lock/pull/32) 在本地通过验证，**未合并、未发布，不计入正式版评分**。首批同种子同输入由 193/200 降为 136/200。三批共 300 个种子，每批两岸、两种走法、两档难度、30 与 60 Hz，新旧版本共 9,600 局。以 60 Hz 封锁为例，直跑由 572/600 降为 397/600，改走堆箱内侧达到 451/600。相同种子中有 107 次转败为胜，也有 53 次相反。30 Hz 直跑由 579/600 降为 399/600。移动脚本只读取自己的位置决定方向，实测结果只代表这些打法。

[试修版本地 Chrome 的八次随机尝试](https://github.com/madlouse/tidal-lock/blob/e40de0fb3fc6d61b75bc4d1adaa241f504ef3401/orca/I31-d981bba/README.md)里，护栏成功 3/4，内侧成功 1/4，与配对仿真均值的方向相反。两次在第二箱前阵亡，物品数量断言失败。首次阵亡只记录到 0 HP，未采到完整结算，仓库检查只涵盖其余七局。这些样本不能估算真人胜率。Orca Kit 校验、本地 267 项规则和 52 个 Chrome 用例通过。GitHub 未列出 CI 检查。

[按 16 毫秒模拟步长再做的 4,000 局对照](https://github.com/madlouse/tidal-lock/blob/8f0c80469dde10dadf042d30b3a2cf1f7edb499c/orca/I31-d981bba/cadence/README.md)保留原有 100 个种子，在第一箱后额外等 0、0.512、1.536、3.072、6 秒。每种节奏 200 次沿护栏直跑，正式版规则下撤离 188–193 次，试修版本 133–137 次。试修中改走内侧为 150–159 次。西岸的绕行收益更明显。东岸等待 1.536 秒时两条路都为 74/100，只有 10 局转败为胜，同时另有 10 局转胜为败。游戏逻辑定时器和屏幕刷新是两种读数。

## 帧率与延迟

Mac mini，Apple M4 十核 GPU，16 GB，macOS 27.0.1（26A434）。Chrome 159.0.8154.113 有界面模式，WebGL2，ANGLE Metal M4。页面 1920 × 1080，DPR 1，120 Hz，接交流电。系统锁屏，测试标签可见。Playwright 输入，静音。以画面状态更新计算场景更新频率。输入计时止于浏览器回执或 GPU 绘制确认，未测手指按下到屏幕出光的延迟。

| 正式站样本 | 实测 | 最慢情况 |
|---|---|---|
| 新配置 3 组，三档各 3 轮，再热测 3 轮 | 30 轮 180 发，场景每秒更新 120.06 次，间隔 P95 为 10.6 ms | 最长间隔 55.1 ms，无超过 100 ms 的帧 |
| 按下到反馈 | 开火回执中位 8.5、P95 10.4 ms，GPU 确认中位 16.6、P95 19.5 ms | 回执 17.4 ms，GPU 确认 33.8 ms。另三局普通鼠标首发为 11.1、8.9、11.0 ms |
| [连续实战 49 局](https://github.com/madlouse/tidal-lock/blob/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/12/README.md) | 有效场景运行 613.19 秒，119.99 次/秒，间隔 P95 10.1 ms | 第 35 局出现 123.9 和 120.4 ms。最慢单局仍有 117.64 次/秒 |
| 额外镜头和退出检查 | 9 次换肩首次状态变化 14.1–16.3 ms，支撑手达到 99% 用时 205.9–207.9 ms | 换肩动作内最大间隔 10.3 ms。8 次进场耗时 496–1261 ms，离场后均无旧画布 |
| 侦察同路线 40 局 | 按 Q 及不按 Q 各 20 局，累计 648.54 秒，119.99 次/秒，间隔 P95 10.1 ms | 按 Q 组 92.5 ms，未按组 56.1 ms。另有主线程计时器间隔 124.7 ms |

> **P2 · [#12 偶发停顿](https://github.com/madlouse/tidal-lock/issues/12#issuecomment-8215824890)**　侦察、第一人称、默认巡逻，搜首箱，朝旧哨位打空 AR-30，进入撤离圈约 2 米处按 Q。第 35 局两次长帧在按下后 76.2 与 247.0 ms 开始。试射首枪回执和换枪后绘制延迟的原始症状在本轮未重现。40 局对照中两组都发生过较短停顿，现有证据不足以归因于治疗。保留开放，继续按输入、场景帧、主线程与 GPU 分开定位。

[另启 Chrome 时间线的 24 局](https://github.com/madlouse/tidal-lock/blob/9c1c6add33f0d15405e380d119227e8fe2898023/live/5a001e9/probe/README.md)共 389.99 秒，场景每秒更新 119.98 次，间隔 P95 为 10.1 ms。12 局按 Q 并消耗药包，12 局未按。23 局撤离，1 局未按 Q 在圈内阵亡。标记进入撤离圈约 2 米后最长间隔为 13.0 ms。

全局最长的 69.8 ms 出现在第 4 局搜首箱时，距首次开火还有 972.9 ms。同期页面任务历时 58.65 ms，线程实际占用 10.68 ms。这次跟踪没有捕获此前第 35 局的两次异常，无法据此归因。进场的初始化与离场结算均单列。

[独立的 Chrome 合成记录](https://github.com/madlouse/tidal-lock/blob/0355f018aed317db6cb8b62c2334b0af14b1589b/live/5a001e9/pulse/README.md)覆盖自动、精细、节能各三轮。场景每秒更新 119.96 次，GPU 进程每秒交换缓冲 119.91 次，间隔 P95 为 10.2 ms。节能首轮有 2,197 次显示刷新回调，实际只记录到 2,182 次合成提交。AR-30 举枪后、第二枪前的一段，场景间隔达到 74.8 ms，合成间隔 88.0 ms，交换缓冲间隔 59.5 ms。这三项会重叠。这批仍未捕获超过 100 ms 的间隔。

## 发布记录与限制

[#25](https://github.com/madlouse/tidal-lock/pull/25)、[#26](https://github.com/madlouse/tidal-lock/pull/26)、[#27](https://github.com/madlouse/tidal-lock/pull/27)、[#28](https://github.com/madlouse/tidal-lock/pull/28)、[#29](https://github.com/madlouse/tidal-lock/pull/29) 已按序合入 main。合并后运行 265 项规则测试，校验 339 个文件。2026-12-30 07:38:50 UTC 统一切换正式域名，部署 `dpl_DxNBEbksqdS6DTNiP8zfD5fk7Wsj`。[正式域名下 58 个文件](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/live-release.log)与构建内容一致。房间无法跨部署迁移。外环试修后未再次切换。

[正式站交互记录](https://github.com/madlouse/tidal-lock/blob/d122c5a5b42d5cbf1ae8d23835cf886c3d942897/live/5a001e9/qa/README.md)中，Chrome 整套首轮 51/52。固定哨标准局的 1180 × 820 触屏用例在包扎结束前被击倒，脚本仍等待进入撤离圈，随后超时。保留失败原图。原样定向复跑 5/5、整套再跑 52/52，WebKit 专项 8/8。macOS Safari 远程自动化关闭，锁屏下界面也不能接收操作。未改动系统设置。触控和方向通过浏览器模拟，未覆盖真实 iPhone、iPad 或外部玩家的主观评分。

**[下次实机复测](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/docs/10-devices.md)**　锁屏解除后的原生鼠标捕获和 Safari 实操，实体手机与平板横竖切换、持续实战及低电量表现，独立试玩者对跟枪、举镜、近身转向、移动射击和布局的反馈，仍需各自留证。

## 证据索引

[正式站基准与原始帧](https://github.com/madlouse/tidal-lock/blob/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/12/README.md) · [五项功能与失败记录](https://github.com/madlouse/tidal-lock/blob/d122c5a5b42d5cbf1ae8d23835cf886c3d942897/live/5a001e9/qa/README.md) · [外环路线复现](https://github.com/madlouse/tidal-lock/blob/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/README.md) · [五次合并](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/merge.json) · [生产文件与联机](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/live-release.log) · [补充诊断](https://github.com/madlouse/tidal-lock/issues/12#issuecomment-8215824890) · [平衡试修 PR](https://github.com/madlouse/tidal-lock/pull/32) · [合成与交换缓冲](https://github.com/madlouse/tidal-lock/blob/0355f018aed317db6cb8b62c2334b0af14b1589b/live/5a001e9/pulse/README.md) · [时间线与逐次输入](https://github.com/madlouse/tidal-lock/blob/9c1c6add33f0d15405e380d119227e8fe2898023/live/5a001e9/probe/README.md) · [试修与实机反例](https://github.com/madlouse/tidal-lock/blob/e40de0fb3fc6d61b75bc4d1adaa241f504ef3401/orca/I31-d981bba/README.md) · [试修出发时间对照](https://github.com/madlouse/tidal-lock/blob/8f0c80469dde10dadf042d30b3a2cf1f7edb499c/orca/I31-d981bba/cadence/README.md)

## 正式版实战截图

1. [横屏双指操作，移动中开火](../qa/rotate/device-844-firing.jpg)
2. [转竖后释放输入，保留弹量](../qa/rotate/device-844-portrait.jpg)
3. [平板尺寸首轮阵亡，未带出 1,660](../qa/journeys/chrome-fail-1.png)
4. [同一触控用例原样复测，成功带出](../qa/journeys/touch-brought-back-1180.png)
5. [搜首箱后原地观察](../qa/patrol/quiet.jpg)
6. [主路推进，近身与远端同时出现敌人](../qa/visual/rush5.jpg)
7. [右肩观察枪线](../qa/visual/right.jpg)
8. [同场换左肩](../qa/visual/left.jpg)
9. [AR-30 命中反馈](../qa/visual/ar-hit.jpg)
10. [SR-5 复进与抛壳](../qa/visual/sr-cycle.jpg)
11. [封锁，镜内识别 38 米处狙击手](../qa/counter/target-1.jpg)
12. [击倒远哨后被 6 米处巡卫反击](../qa/counter/end-6.jpg)
13. [SM、AR、SR 三靶试射](../qa/sound/results.jpg)
14. [两翼推进与掩体关系](../qa/journeys/guard-pincer.png)
15. [东岸新增物资箱](../balance/east/new-east-open.jpg)
16. [西岸零开火带出两件](../balance/west/finish.jpg)
17. [667 × 320 触控选取与键盘交换](../qa/journeys/pack.png)
18. [双人交换物资，计时继续](../qa/duo2/rival-sorted.jpg)

[正式版三种枪械数字音频](../qa/sound/trial.webm) · [本地试修实战反例与截图](https://github.com/madlouse/tidal-lock/blob/e40de0fb3fc6d61b75bc4d1adaa241f504ef3401/orca/I31-d981bba/README.md) · [出发时机复测回填](https://github.com/madlouse/tidal-lock/issues/31#issuecomment-8215848897)
