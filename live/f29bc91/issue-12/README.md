# 潮汐禁区 · #12 正式站复验

2027-01-01 UTC · [正式站](https://tidal-lock.vercel.app/) · [正式提交 f29bc91](https://github.com/madlouse/tidal-lock/commit/f29bc9115c3d1396dce90b9ea45ea24166c61a26) · [评审条件](https://github.com/madlouse/tidal-lock/issues/12) · [设备](intro/machine.json)

**继续开放，按 P2 跟进。** 三档常规试射和半小时实战的场景更新速度、P95 均达标。常规试射没有超过 100 毫秒的开火回执或绘制确认。正式站回到大厅后仍能找到旧战场画布，另一次带浏览器追踪的试射出现两处超过 100 毫秒的间隔。不能确认两类问题有相同原因。

## 生产样本与限制

Mac mini M4，16 GB，macOS 27.0.1，Chrome 159.0.8154.113 有界面，ANGLE Metal，1920×1080、120 Hz。全程系统锁屏，没有改变系统状态。记录了标签可见性和焦点。所有按键、触控和鼠标输入来自浏览器测试。绘制确认还包括浏览器轮询 GPU 完成信号的等待，无法代表实体按键到显示器发光的时间。

Vercel 正式域名指向 f29bc91。[12:43 开始](intro/public-start.json)和 [13:42 结束](intro/public-end.json)两次读取均为 59/59，9,312,630 字节，逐个 SHA-256 与[本机构建](compare/exact/builds.json)相同。[部署摘要](intro/release.json)

## 玩家最先感受到什么

三个新 Chrome 配置，各从大厅进一次普通局，接着在设备检查页依次完成自动、精细、节能各 3 轮。计入全部局内间隔，单列进场等待。

| 正式站 | 轮次 | 场景更新/秒 | 间隔 P95 | 最长间隔 | 开火回执 P95 / 最长 | 绘制确认 P95 / 最长 |
|---|---:|---:|---:|---:|---:|---:|
| [试射](rig/groups.csv) | 27 | 120.016 | 10.4 | 58.6 | 10.1 / 56.8 | 20.9 / 77.8 |
| [连续实战](field/groups.csv) | 145 | 120.030 | 10.2 | 97.3 | 10.1 / 11.7 | 未采集 |

时间单位为毫秒。试射 59,323 个更新间隔、162 次按下开火，实战 216,072 个间隔、146 次开火按下，均收到回执。按下次数与自动连发的子弹数分开。实战为同标签普通对局，依次轮换难度、人称、换肩和两种中路打法。累计有效行动 1,800.149 秒，战斗中未主动回收，也未开 Chrome 合成追踪。外部计数器累计耗时占 0.63%，最长单次取样 57.61 毫秒，存在测量影响。[输入回执](field/controls.csv) · [采集开销](field/paging/sample.json) · [12 个超过 25 ms 的间隔](field/timeline.csv) · [最慢第 27 局](field/round-027-window.csv) · [第 145 局结算](field/raw/last-result.jpg) · [实战后热态](field/warm.csv)

### 第一枪、换肩和举镜

三个配置首次进场的外部计时为 9,434、3,442、3,061 毫秒。首轮首发的绘制确认分别是 19.9、19.0、25.7 毫秒。另开三个新配置，在普通入口每个配置做 4 次鼠标首发。按浏览器页面时钟，首次点击到第一次观察到可用画面状态分别为 1,632.5、1,456.3、9,423.6 毫秒。C 组最后一个角色模型在第 7,066.7 毫秒收完，最长主线程加载任务 654 毫秒。不能把进场全部等待算在 GPU 上。

[试射进场](rig/entries.csv) · [逐轮](rig/rounds.csv) · [全部超 25 ms 样本](rig/alerts.csv) · [普通局入场](mouse/start.csv) · [资源](mouse/requests.csv) · [普通局 12 次首发](mouse/ordinary.csv) · [热态三档](mouse/warm.csv)

![B 组第二轮的第一枪](rig/first-shot.svg)

最慢一枪发生在 [B 组第 2 轮](rig/source/fixColdB/auto-1.json)的第一发。1,231.7 毫秒按下，扣弹用 18.0 毫秒，回执 56.8，绘制确认 77.8。此前与紧随其后的场景间隔为 33.4、58.6。独立镜头采样最长间隔 63.4。Chrome 长动画帧持续 72.3，起于独立监听按键前 34.5 毫秒。相关时段有重叠，不能全部归给开火。[全部窗口](rig/windows.json) · [对齐结果](rig/aligned.csv)

- [换肩方向](rig/camera.csv)在 14.0–17.4 毫秒开始变化，达到 99% 用 205.3–209.0 毫秒。试射中 [81 次举镜和 54 次换枪](rig/slow-actions.csv)的动作完成时间都超过 100 毫秒，动作窗口内最大更新间隔分别为 21.3、12.3 毫秒。这里 swap 指换枪。另列[普通局热态](mouse/over100.csv)、[实战后试射](field/warm-input.csv)、[追踪对照](signals/long-actions.csv)。
- 普通局按下左键到回执最长 10.9 毫秒，按浏览器事件创建计最长 12.1 毫秒。原生指针锁定 12 次被拒。[有界面](pointer/window/observation.json)另试 F 和重试，仍被拒，右键拖动、方向键、换肩、开镜、开火均可用。[左肩截图](pointer/window/left.jpg) · [无界面 Chrome](pointer/headless/observation.json)可锁定并在暂停后重新锁定。解锁后的真人鼠标手感未验证。

第 27 局两次相邻间隔为 28.9、97.3 毫秒，合计 126.2 毫秒，当中仍有画面更新。这类慢帧在[连续间隔表](field/bursts.csv)单列，没有改变 100 毫秒的单次判据。

[所有计时分组](intro/timing-groups.csv)覆盖正式站、同版本机、候选和额外对照。[每笔超过 100 毫秒的记录](intro/over-100.csv)共 575 笔，含 570 笔举镜或换枪完成时间、3 个场景间隔、2 个浏览器调用间隔。开火回执和绘制确认没有超过 100 毫秒。各通道会重叠。source 列保留完整测试包中的记录名，当前公开摘录的实战数据按每 20 局合存为一个 NDJSON 文件。

## 正式站带追踪试射的两次超限

另开独立配置，每组 3 个配置各 3 轮。自动档，1600×900 缓冲。下表按各自间隔池计算，未并入主样本。

| 对照 | 样本数 | P95 | 最长 | 超过 100 毫秒 |
|---|---:|---:|---:|---:|
| 合成和交换追踪，试射 | 19,715 | 10.4 | 151.0 | 2 |
| 仅开启时间标记追踪，试射 | 19,783 | 10.7 | 16.6 | 0 |
| 合成和交换追踪，简单 WebGL2 清屏和移动色块 | 19,776 | 10.3 | 42.8 | 0 |

前两行是游戏场景更新，最后一行是独立页面动画回调。两组试射合计 108 次开火按下，回执最长 11.7 毫秒，绘制确认最长 32.5 毫秒。[每轮](signals/trials.csv) · [通道汇总](signals/summary.csv) · [所有超限](signals/intervals.csv) · [逐次开火](signals/shot.csv) · [时钟核对](signals/clock-check.csv)

1. [A 组第 1 轮](signals/readings/gameA-1.json)，松开瞄准前 3,563.2–3,671.6 毫秒，间隔 108.4。计划在 3,595.1 毫秒派发松开右键，实际在 3,672.5 毫秒派发，晚 77.4。648 个预设事件中仅这次晚于 25 毫秒。这是派发前的等待，不能当作玩家松手后的延迟。[结算截图](signals/images/gameA-1.jpg) · [时序图](signals/ads.svg) · [输入计划与实际派发](signals/schedule.csv)
2. [C 组第 2 轮](signals/readings/gameC-2.json)，持续按住 A 横移，连续三个场景间隔为 26.8、151.0、94.6。峰值在 7,552.0–7,703.0 毫秒。同窗合成绘制、GPU 缓冲交换调用的最大间隔为 164.502、153.326。显示回调继续，不能证明屏幕已有新画面。三个间隔互相重叠，不可相加。[结算截图](signals/images/gameC-2.jpg)

![按 A 横移时的停顿](signals/strafe.svg)

在这 27 轮正式站与独立页面对照中，只有开启较多 Chrome 追踪类别的游戏组出现了这两次超限。渲染进程短时内存调入也有反例。C 组第 2 轮的 9,232–9,342 毫秒窗口调入 126 页，重叠场景间隔最长仅 11.3 毫秒。[反例原值](signals/high-pages.csv)。保留测量影响和系统负载两种可能。

## 资源回收与本机修复对照

普通入口，看到战场后按 Esc、放弃、确认、回大厅。同标签重复 12 次。另开进程跑 8 次，先在内存分析堆，再枚举脱离节点。每个检查点回收两次，中间空闲约 3.65 秒。只按带 world 标识的画布根计数。

| 版本 | 12 次默认 | 8 次堆检查 | 12 局自然结算 | 连续实战结束 |
|---|---:|---:|---:|---:|
| 正式站 f29bc91 | 12 | 8 | 另测本地同版 | 145 / 145 局 |
| 同版的本机构建 | 12 | 8 | 12 | 未重复 |
| 含 #41 本地候选 | 0 | 0 | 0 | 0 / 146 局 |

- 正式站和本机基线的 8 个画布都能沿事件表、dispose 回调找到旧 WebGL2RenderingContext。页面监听器数不包含这些普通对象回调。145 局中每次退出都收到上下文丢失通知，末尾仍有 [145 个旧战场和 52 个无标识画布](field/raw/detached.json)。无标识画布另列。
- 候选 72 次带配置进退，第 4 局和第 72 局回收后节点均为 262，监听器均为 43。JS 堆已用量仍从 10,133,772 增至 11,304,344 字节，无法据此宣称一切内存恒定。[七组 132 次进退](memory/returns.csv) · [过程](memory/nodes.csv) · [正式站第 12 次](memory/publicTwelve/exit-12.jpg) · [候选第 72 次](memory/togetherLong/exit-72.jpg)
- 自然结算对照在战斗中未安装页面监听器，局末才检查堆。[基线](natural/baseCentered/canvas-paths.json)另有 3 个无标识的 1536×1536 画布，路径经过 map、source、data。[候选](natural/togetherCentered/canvas-paths.json)为 0。这不能解释正式站全部 52 个无标识画布。首个驱动没有在点击出发后归位鼠标，[第 7 局超时](natural/baseClean/interrupted.txt)。另开两组从头复跑，鼠标起点固定，各自完成 12 局。后续复现了偏离路线，没有再复现该超时。

### 本地候选，未计入线上结果

在 f29bc91 上叠加 [#38](https://github.com/madlouse/tidal-lock/pull/38)、[#39](https://github.com/madlouse/tidal-lock/pull/39) 和 [#41](https://github.com/madlouse/tidal-lock/pull/41)，对应提交为 85119f4、cb75f62、1739bdd。前两项只改测试和校验清单，运行时代码与只叠加 #41 的版本一致。[版本对照](intro/local-trees.json)

| 本机三档试射 | 轮次 | 场景更新/秒 | P95 | 最长 | 最长开火回执 | 最长绘制确认 |
|---|---:|---:|---:|---:|---:|---:|
| [正式版构建](compare/exact/rig/groups.csv) | 27 | 120.063 | 10.6 | 45.0 | 12.1 | 30.1 |
| [候选构建](compare/together/rig/groups.csv) | 27 | 120.054 | 10.3 | 26.0 | 12.5 | 36.7 |

候选半小时有效实战 1,800.247 秒，每秒 120.037 次更新，P95 为 10.1 毫秒，最长 110.7 毫秒，超过 100 毫秒有 1 个。第 89 局 5,833.3–5,944.0 毫秒，间隔 110.7 毫秒。[长间隔](compare/together/field/timeline.csv) · [逐局](compare/together/field/rounds.csv) · [回收](compare/together/field/retention-gate.json) · [热态](compare/together/field/warm.csv)

第 89 局为侦察难度、第一人称。搜箱后先腰射、再举镜射击，弹匣打空，按住 Shift 和 W 前往撤离点。第 4,306.9 毫秒按下 W 后，隔了 1,526.4 毫秒才开始这次停顿。生命 92，界面仍提示通信兵呼援。Chrome 同时记录 108 毫秒长任务和 98.4 毫秒长动画帧，后者有一个 45.4 毫秒的脚本回调。这些时段互相重叠，均未定位到具体游戏函数。[现场](compare/together/field/round-089-window.csv) · [浏览器](compare/together/field/tasks.csv) · [输入和逐帧](compare/together/field/runs/081-100.ndjson)

![第 89 局移动中的长间隔](compare/together/field/moving.svg)

再用两次实战的所有局回查开火推进后第 5.7–6.2 秒。完整覆盖窗口的正式站 73 局、候选 73 局中，分别有 0 和 1 局超过 25 毫秒。时间窗按已经看到的异常选定，局面随机，无法据此确定因果。[正式](field/landmarks.csv) · [候选](compare/together/field/landmarks.csv)

[原系统计数器时钟检查失败](compare/together/field/paging/clock-review.json)，末次偏差 −17.3 毫秒，超过预定的 12 毫秒。场景间隔与长任务都使用浏览器同一时钟。另以各局起点[重新估计](compare/together/field/paging/localized.csv)并将对齐点前后各平移 24 毫秒做敏感性检查，第 89 局停顿附近，渲染进程的内存调入计数增量为 358–431 页，GPU 进程为 153–201 页。不同起止点的采样覆盖了比帧更宽的窗口，不能把所有调入都算在这一帧上。[时钟敏感性](compare/together/field/paging/extended-offsets.csv) · [外部采样开销](compare/together/field/paging/sample.json) · [全时段分组](compare/together/field/paging/buckets-all.csv)

另有一处连续慢帧。第 131 局侦察，第三人称换至左肩，按住 W 前进。6,593.8–6,807.5 毫秒内场景更新三次，间隔依次为 **39.9、90.1、83.7 毫秒**，合计 213.7 毫秒。单条均未超过 100 毫秒，期间仍有更新。同期记录两个长任务，分别为 97、64 毫秒。只合并相邻且都超过 25 毫秒的间隔，另列[正式站](field/bursts.csv)和[候选](compare/together/field/bursts.csv)的所有组合，保留原门槛。[第 131 局画面提示](compare/together/field/round-131-window.csv) · [输入和逐帧](compare/together/field/runs/121-140.ndjson)

第 89 和 131 局都在侦察开火后前进。回查相同打法在 5.5–7.0 秒的所有完整窗口，[正式站](field/scout.csv) 24 局中有 0 局超过 25 毫秒，[候选](compare/together/field/scout.csv) 24 局中有 2 局。此为事后核对，不能归因于呼援或某个视角。

两版各做 12 次鼠标普通局。第一次加载数据筛选器只接受 HTTPS，漏掉本机 HTTP 的资源时序。开火与相机数据保留。[基线](compare/exact/recheck/start.csv)和[候选](compare/together/recheck/start.csv)分别另开三个配置补跑 12 次，单独记录。

[正式版](prime/published.json)和[候选](prime/combined.json)分别在 DPR 1、2 及两档画质下做 32 次预热状态检查，含 16 次有意触发的绘制异常，另查 4 次创建场景。视口和阴影状态均恢复。93 对同输入截图中，47 对逐像素一致，合计 202 个像素有差异，最大通道差 2/255。28 对枪口焰、烟雾、狙击镜反光的遮挡查询一致。[差异表](effects/pixel.csv) · [查询](effects/depth.json) · [基线](effects/base-fine-pressure/29.jpg) · [候选](effects/fix-fine-pressure/29.jpg)

## 处理顺序与复验

优先复测 [#40](https://github.com/madlouse/tidal-lock/issues/40) 的按局释放。部署后按相同顺序核对 12、8、72 次进退和半小时实战。旧战场需为 0，72 次组第 4 次至末次节点增加不超过 5，监听器不逐局增加。再对齐带追踪和只记录时间标记的首枪、举镜、换肩、换枪、横移时段。普通局首发和正式站均需重测。维持每秒场景更新至少 60 次、P95 不高于 25 毫秒，逐条披露超过 100 毫秒的间隔、回执或绘制确认。

## 离线核对

保留本目录结构，在本目录运行 `python3 -B verify.py`，只使用 Python 3.10 及以上的标准库。[校验表](SHA256SUMS)与[复算代码](verify.py)验证文件摘要、三组试射、两轮长测、回收、浏览器分时及输入调度。代码通过表示证据可复算，不能代替产品验收。该目录只含节选，不含原始堆快照、整段浏览器追踪或游戏代码。
