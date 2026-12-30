# 《潮汐禁区》退出行动后的画布回收实测

[工单 #40](https://github.com/madlouse/tidal-lock/issues/40) · [旧版现场](https://github.com/madlouse/tidal-lock/blob/62c9a4fc93179cb63e9db7b596cc01c1ff108603/live/c4329b1/canvases/README.md) · [#12 偶发停顿](https://github.com/madlouse/tidal-lock/issues/12) · [当前正式站验收](https://github.com/madlouse/tidal-lock/blob/b77bde9c725d6a8b21c6910bfe09ca44379e7029/live/c4329b1/report/README.md)

**本地候选版通过回收验收。** 在独立浏览器里反复进出单人行动，同样的 72 次封锁行动提前退出，旧版留下 72 张战场画布，候选版留下 0 张。另两组 8 次和 12 次默认进退在候选版也均为 0。长局数据见下。三档固定试射出现一次 124 ms 的活动场景间隔，已保留完整窗口。#12 继续跟踪。本项未合并、未部署，不改变正式站评分。

| 版本 | 对应代码 | 生产构建 |
| --- | --- | --- |
| 正式站基线 | [c4329b1](https://github.com/madlouse/tidal-lock/commit/c4329b19dffee84de047e5730a7da509bb246fb8) | [59 个文件的 SHA-256](gates/integrated.json)，9,309,788 字节 |
| 本地候选 | [1739bdd](https://github.com/madlouse/tidal-lock/commit/1739bdda6b652b6bccaa262cc73f46c7764caee5) | [59 个文件的 SHA-256](gates/spritefix.json)，9,310,064 字节。50 个文件哈希不变 |

2026-12-30 UTC。Mac mini，Apple M4 十核 GPU，16 GB，macOS 27.0.1（26A434），交流电，关闭低电量模式。主要测量在有界面 Chrome 159.0.8154.113 独立配置完成，WebGL2 / ANGLE Metal Apple M4，1920 × 1080、DPR 1、120 Hz。系统锁屏，页面可见且持焦，Playwright 驱动键鼠。逐段记录[渲染器和首屏版本](control/fixEight/version.json)及[系统状态](control/fixLong/status.json)。自动档本机一般为 1600 × 900。视口和绘制缓冲尺寸分开记录。

## 为什么退场后还留着画布

Three.js r180 的默认精灵共用一个几何体。每个画过它的渲染器都会在该对象上注册清理回调。原代码为了保护默认几何体跳过了所有精灵。8 局对照在全局几何体的监听器中找到了 [8 条通向过往 WebGL 上下文的路径](control/oldEight/heap-summary.json)。画布已经从文档移除，仍能被这些对象引用。

[改动](https://github.com/madlouse/tidal-lock/compare/c4329b19dffee84de047e5730a7da509bb246fb8...1739bdda6b652b6bccaa262cc73f46c7764caee5)让每局枪口焰、烟雾、瞄准镜反光及预热副本共同使用一份本局几何体。退场按对象去重释放，保留引擎默认资源和另一场景。未改渲染顺序、材质、模型、操作、数值和联机逻辑。未在产品中加入主动回收、追踪或录制。

## 进退与堆证据

独立进程，同标签单人行动。等弹药 HUD 与画布就绪，Esc → 放弃 → 确认 → 返回大厅。默认组直接进局，72 局组每局先配置封锁和步枪，视角按越肩、第一、第一、越肩循环。首次进局前、第 4 局、满 12 局的各倍数及最后一局回厅后，两次主动回收各等 190 ms，中间再空闲 3650 ms。取第二次回收后的值。此阶段没有游戏内插桩、试射采样或性能追踪。

| 版本与路径 | 总局数 | 第 4 局到末局的节点总数 | 末次脱离文档的战场画布 | 回收后原生 WebGL2 上下文 |
| --- | ---: | ---: | ---: | ---: |
| [旧版本地默认](control/oldEight/counts.json) | 8 | 263 → 267 | [8](control/oldEight/detached.json) | [8](control/oldEight/heap-summary.json) |
| [候选默认](control/fixEight/counts.json) | 8 | 259 → 259 | [0](control/fixEight/detached.json) | [0](control/fixEight/heap-summary.json) |
| [候选默认](control/fixTwelve/counts.json) | 12 | 259 → 259 | [0](control/fixTwelve/detached.json) | 未采堆 |
| [旧版本地封锁](control/oldLong/counts.json) | 72 | 266 → 334 | [72](control/oldLong/detached.json) | 未采堆 |
| [候选封锁](control/fixLong/counts.json) | 72 | 262 → 262 | [0](control/fixLong/detached.json) | 未采堆 |

![相同 72 次进退后，两版旧画布与节点对照](control/recovery.svg)

[各检查点 CSV](control/checkpoints.csv)。五组检查点均有 153 个连接中的页面元素、43 个 JS 监听器。旧版本地 72 局组 JS 已用堆从 10.122 增至 14.717 MiB，候选从 9.645 增至 10.766 MiB。[旧版正式站](https://github.com/madlouse/tidal-lock/blob/62c9a4fc93179cb63e9db7b596cc01c1ff108603/live/c4329b1/canvases/README.md)的 72 局组节点 266 → 334，JS 已用堆 10.109 → 14.644 MiB。原生上下文数据来自 8 局组枚举节点前的堆快照。未采堆的组只计脱离文档的节点，未测物理显存。结果只证明本次调用链和局数下的回收。

[候选第 72 局退场](control/fixLong/result.jpg) · [返回大厅](control/fixLong/lobby.jpg) · [逐局记录](control/fixLong/rounds.json) · [对照脚本](method/compare.mjs) · [堆路径提取](method/graph.mjs)

## 同输入画面与特效

在两个工作树的原有 `tests/combat.html` 上，用相同输入、30 帧时间线、1280 × 720，分别查看 pressure、boarding 和 lookout 中的 31 个时刻。精细、默认、低三档各跑一次。额外重复两次旧版测量自然差异。画面对比与性能计时分别进行。

| 画面对照 | 完全相同 | 变化像素 / 总像素 | 单通道最大差 |
| --- | ---: | ---: | ---: |
| [旧版与候选](visual/paired/pixel.csv) | 51 / 93 对 | 156 / 85,708,800 | 2 / 255 |
| [旧版与旧版](visual/oldControl/pixel.csv) | 46 / 93 对 | 234 / 85,708,800 | 2 / 255 |

[旧版场景数据](visual/integrated-markers.json)与[候选场景数据](visual/spritefix-markers.json)的 62 次散列对照一致。投影中心在视野内、透明度大于零的枪口焰、烟雾、镜面反光分别有 16、50、22 帧。另在本地测试页用 [WebGL2 查询](method/depth.mjs)复查 14 个时刻 × 精细与低两档。[28 对查询](visual/depth.json)全相同，三类效果分别有 14、26、16 组至少一个样本通过测试且材质透明度大于零。这只验证绘制与遮挡，未测人眼辨识率。下图为便于查看的 JPEG，像素统计基于原始无损图。

| 同时刻 | 旧版 | 候选 |
| --- | --- | --- |
| pressure 29 | ![旧版交火](visual/base-pressure-29.jpg) | ![候选交火](visual/fix-pressure-29.jpg) |
| pressure 51 | [旧版](visual/base-pressure-51.jpg) | [候选](visual/fix-pressure-51.jpg) |
| boarding 43 | [旧版](visual/base-boarding-43.jpg) | [候选](visual/fix-boarding-43.jpg) |
| lookout 33 | [旧版](visual/base-lookout-33.jpg) | [候选](visual/fix-lookout-33.jpg) |

## 27 轮候选版固定试射

三次独立 Chrome 启动，各先进入一次普通行动，再按自动、精细、节能各连续三轮。每轮记录六次开火及一次换肩。[普通局首次进入](bench/stats/entries.csv)耗时 1065、1168、1043 ms。固定试射有效时长共 494.301 秒。每轮场景更新最低 118.595 次/秒，单轮最慢 P95 为 11.0 ms，全部达到每秒至少 60 次和 P95 不超过 25 ms 的要求。

| 画质 | 场景更新 / 秒 | 场景 P95 | 最大间隔 | 超过 100 ms | 开火回执 P95 | 绘制确认 P95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 自动 | 119.891 | 10.4 | 124 | 1 | 11.3 | 21.3 |
| 精细 | 120.059 | 10.3 | 20 | 0 | 10.3 | 20.1 |
| 节能 | 120.079 | 10.7 | 20 | 0 | 10.3 | 16.7 |
| 合并 | 120.01 | 10.5 | 124 | 1 | 10.7 | 19.7 |

时间列均为 ms。P95 以本组全部样本排序后取第 95 百分位。162 次开火回执最长 12 ms，绘制确认最长 26.6 ms。27 次换肩在 12.3–16.5 ms 内记录到另一侧，进度到 99% 用时 205.3–209.3 ms，切换中场景间隔最长 10.5 ms。超过 100 ms 的 135 次动作回执包含 81 次举镜和 54 次换枪，均包含动画时长。复查这些动作窗口时，最长场景间隔 16.1 ms。开火回执取按下到游戏首次提交相应射击帧，绘制确认还含等待 WebGL 同步查询的时间。未测显示器出光。

[逐轮](bench/stats/rounds.csv) · [分档](bench/stats/groups.csv) · [输入](bench/stats/input.csv) · [动作超过 100 ms](bench/stats/gt100.csv) · [肩位过渡](bench/stats/camera.csv) · [自动首轮截图](bench/data/fixColdA/result0.jpg) · [节能末轮截图](bench/data/fixColdA/result8.jpg)

### 124 ms 停顿保留为独立异常

[进程 A 自动第三轮](bench/data/fixColdA/auto-2.json)的活动时间 3846.9–3970.9 ms 出现一个 124 ms 间隔，相邻还有 34 和 55.3 ms。该间隔开始时距第二次按下开火 1017.7 ms，结束后再过 82.6 ms 才按下右转。换肩在更后面。同一时段[独立的相机轮询](bench/data/fixColdA/camera-03.json)记录 139.8 和 70.7 ms，[浏览器长动画帧](bench/stats/correlated.csv)有 63.8、65.8、67 ms 与之交叠。三种时钟不能相加或按次数重复计为多个停顿。B 和 C 进程同轮整轮最长分别为 13.5、14.2 ms。

不能据此把长帧归因于开火、换肩或旧画布。与[正式站第 69 局的 138.6 ms](https://github.com/madlouse/tidal-lock/blob/cebb0de2743cc5e9705b6e88e8b823d11e63ed05/live/c4329b1/sustained/README.md)分开记录，复查也可参考[正式站封锁 72 局](https://github.com/madlouse/tidal-lock/blob/a734d0b33f4437acb8344c8cbce7efdbde57512a/live/c4329b1/lockdown/README.md)。

## 六个新进程交叉追踪

另起进程，顺序为旧 A → 新 A → 新 B → 旧 B → 旧 C → 新 C，每个进程仍先进入一次普通行动，再在自动档重复三轮。共 18 轮 108 次开火，额外引入了 Chrome 追踪，不与上面 27 轮混算。每轮用 6 个开火事件对齐页内时钟，标记偏移极差最大 0.7 ms。每轮首末标记与浏览器追踪的时钟偏移变化最大 0.105 ms。无追踪丢失报告。

| 本地构建 | 场景间隔数 | P95 | 场景最长 | 第三轮 3750–4100 ms 内最长 | 开火回执最长 | 绘制确认最长 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 旧版 | 19,757 | 10.5 | 124.5 | 11.4 | 13.0 | 30.2 |
| 候选 | 19,778 | 10.7 | 33.5 | 14.8 | 11.9 | 26.7 |

[90 条超过 100 ms 的动作回执](traced/stats/over100.csv)包括 54 次举镜和 36 次换枪，动作窗口中最长场景间隔 28 ms。两版在第三轮所查时段各有 129 个与窗口相交的场景间隔，均未复现最初 124 ms。其它位置有以下两段值得看。

- [旧版 C 第三轮](traced/data/baseC/auto-3.json)的场景间隔先是 55.1 ms，随后在 9308.8–9433.3 ms 为 **124.5 ms**。按 X 的时间约为 9088.5 ms，下一枪约在 9821 ms。重合的显示链路回调最长 9.703 ms，合成提交与 GPU 缓冲交换调用的起点间隔分别达到 109.268、101.928 ms。同一时段页面动画回调间隔 148.8 ms，页面 10 ms 计时器间隔 188.8 ms，独立 Worker 与驱动端均未记录到至少 35 ms 的计时器间隔。[页面记录](traced/data/baseC/details-3.json) · [线程记录](traced/data/baseC/times-3.json)
- [候选 A 第二轮](traced/data/fixA/auto-2.json)在 7085.3–7150.4 ms 连续出现 33.5 和 31.6 ms。同期合成 52.829 ms、GPU 缓冲交换 53.786 ms。候选的追踪组无超过 100 ms 的场景间隔。

![旧版交叉追踪中同一时段的场景、页面、合成和显示回调](traced/timing.svg)

旧 C 主线程有一次 110.264 ms 的任务跨过上述停顿，线程 CPU 时间为 23.6 ms，内含动画、样式与绘制工作。CPU 时间不能解释全部墙钟耗时。记录支持页面与合成环节同时变慢，无法由此认定是哪一段代码或 GPU 本身造成了停顿。同一次停顿跨多个通道呈现，只计一次场景异常。原始候选异常在按 X 之前，旧版异常在按 X 之后，仍无法认定换肩或资源回收是触发条件。

[每轮](traced/stats/runs.csv) · [分通道与所查时段](traced/stats/groups.csv) · [超过 25 ms 的间隔](traced/stats/alerts.csv) · [重叠线程任务](traced/stats/related.csv) · [采集方式](method/rig/traces.mjs) · [时钟与筛选](method/rig/timing.mjs)

## 普通局鼠标首枪与热态对照

另起六个独立 Chrome 进程，仍交替测试两个版本。每进程连续四局标准难度，步枪、第一人称，HUD 出现后约 1.15 秒以鼠标左键点射，再按 V 和 X，确认肩位转换后返回大厅。未主动回收。两版各 3 次冷首发、9 次同页重入首发。下表均以毫秒计。

| 本地构建 | 各次冷首发回执 | 重入首发回执范围 | 12 次首发窗口最长间隔 | 12 次换肩窗口最长间隔 |
| --- | --- | --- | ---: | ---: |
| 旧版 | 8.2、10.2、8.1 | 6.2–9.6 | 11.6 | 10.5 |
| 候选 | 9.9、10、10.2 | 6–8.7 | 10.5 | 10.5 |

窗口取动作前 18 ms 到动作后 500 ms。每次换肩后读取实际视角和肩位进度。仅有[两个间隔超过 25 ms](mouse/stats/alerts.csv)，分别是旧 A 和候选 C 首局的第一个场景间隔，分别为 28.3、28.7 ms，均发生在开火前。系统锁屏，24 局结束采样时均未观察到原生指针锁定。鼠标事件由 Playwright 驱动，不能替代真人自由转身和点击手感。

两版各自的 C 进程完成四局后，在同一进程进入固定试射页，依次测自动、精细、节能各一轮。旧版三轮最长场景间隔 15.4 ms，候选 14.2 ms，候选 18 次开火回执最长 11.9 ms，绘制确认最长 18.5 ms。[热态动作超过 100 ms](mouse/stats/over100.csv)包含 18 次举镜、12 次换枪，过程中最长场景间隔 11.7 ms。这里的预热时长短于正式站的 50 局，不直接比较故障率。

[普通局首枪](mouse/stats/ordinary.csv) · [冷入与重入](mouse/stats/summary.csv) · [热态三档](mouse/stats/warm.csv) · [热态每次输入](mouse/stats/actions.csv) · [普通局越肩](mouse/data/fixC/shoulder.jpg) · [热态节能档](mouse/data/fixC/warm-low.jpg)

## 单标签连续实战与自然结算

候选同一页面连续 **151 局、1811.129 秒有效战斗**。标准、封锁、侦察循环。每档连续两局，首局分两次开火再推进，次局不开火直冲。每六局切换第一人称与越肩，部分越肩局按 X 换边。按正常流程撤离或阵亡，回到大厅后再部署。实际用时 33.0 分钟。只计 HUD 就绪到结算前的场景更新，排除大厅、部署及结算停留。普通行动记录每次采样观察到的新场景，开火回执由页面射击标记变化确认。未采 WebGL 计时查询，首尾截图均在结算后获取。

| 分组 | 局数 | 有效秒数 | 场景更新 / 秒 | P95 毫秒 | 最长毫秒 | 超过 100 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 总计 | 151 | 1811.129 | 120.06 | 10.1 | 24.5 | 0 |
| 第一人称 | 78 | 944.306 | 120.062 | 10.1 | 24.5 | 0 |
| 越肩 | 73 | 866.823 | 120.058 | 10.1 | 21.9 | 0 |
| 0–10 分钟入局 | 52 | 606.18 | 120.047 | 10.1 | 24.5 | 0 |
| 10–20 分钟入局 | 49 | 594.772 | 120.068 | 10 | 21.2 | 0 |
| 20 分钟后入局 | 50 | 610.177 | 120.065 | 10.1 | 21.9 | 0 |

视角和时间是两种分组方式，各自覆盖整批，跨时间段的整局按开始时刻归类。217,444 个间隔中有 0 个大于 25 ms。最低单局场景更新 119.708 次/秒，单局 P95 最高 10.3 ms。入局中位数 609 ms，P95 714 ms。共 152 次按下开火，152 次首发回执，P95 9.9 ms，最慢 11.8 ms。加上页面事件排队后为 11.1 和 13.8 ms。37 次换肩均在 HUD 观察到另一侧。换肩按下前 25 ms 至按下后 520 ms 之间最大场景间隔 18.4 ms。

逐局确认画布离开页面、上下文丢失且大厅无残留战场元素。计时中不主动回收，整批结束后两次回收，再用浏览器检查脱离文档的旧画布，结果 **0 张**。此时节点 738，监听器 202。此组有页面观测器，节点总数不与无观测器的提前退出组混算。全部 32 个系统检查点处于锁屏，入局到退场页面保持可见且持焦，页面错误 0 次。

[按局复算](active/stats/rounds.csv) · [分组](active/stats/groups.csv) · [动作](active/stats/controls.csv) · [逐局退场](active/stats/releases.csv) · [结束后回收](active/data/after.json) · [脱离文档的节点](active/data/detached.json) · [首局结算](active/data/first-result.jpg) · [最后一局](active/data/last-result.jpg) · [逐帧原始数据](active/data/trials) · [方法](method/active/endurance.mjs)

### 为什么 151 局后还有 67 个脱离文档的 DIV

半小时组的原始结果保留了 67 个无 ID、各含两个子元素的 DIV，不能把页面里没有战场元素等同于所有节点都被回收。检查[外部测试脚本](method/active/endurance.mjs)发现，等待接近出口时，若已阵亡，等待函数可能直接返回“返回大厅”按钮。Playwright 会为它保留引用。本批正好有 67 局在使用 Q 前结束，均未撤离。

- 在同一候选版[另跑 12 局](handles/ordinary.csv)，显式记录并保留原表达式的返回值。3 局在按 Q 前结束，均返回 [back 按钮](handles/refs.json)，同一按钮可能被两次等待取到。父容器均为 `DIV.planActions.finalActions`，子元素为 again 和 back。按局分批释放测试端引用，期间不操作游戏。脱离页面的容器 [3 → 2 → 0](handles/checks.json)，监听器 74 → 72 → 68，节点数 285 → 278 → 264。
- 再用独立进程[测试 12 局](handles/boolean/ordinary.csv)，把等待函数改为只返回布尔值。4 局在按 Q 前结束。回收后为 [0 个脱离页面的根节点，264 个节点、68 个监听器](handles/boolean/checks.json)。两次对照的游戏版本一致。[保留与释放](method/active/handles.mjs) · [布尔返回](method/active/control.mjs)

该对照验证了测试工具自身可以留下这些容器。半小时原始样本未保留每个 DIV 的类名，无法逐个追溯。没有将这 67 个 DIV 算作 67 张旧画布，也未从原始计数中扣除。两次诊断只用于回收对照，不合入实战性能统计。

### 与早先第 69 局对照

[用相同 HUD 条件重查](active/scenes/coverage.csv)，先复算[正式站原始第 69 局](active/data/release-069.json)，确认 W 后 4007.7 ms 的 138.6 ms 异常。候选 25 局符合封锁、开两轮火再推进的路线，18 局仍在该时间点内。本次第 69 局在 W 后 3947.8 ms 结束，有效记录比原停顿起点早 59.9 ms。

3 局出现[空弹匣、1–20 HP、距出口 30–42 米、多人锁定和身后脚步](active/scenes/states.csv)，计 21 个间隔，最长 9.9 ms。同时满足右肩、11 HP、37 米的间隔有 0 个。采用间隔开始前最近一次 HUD 记录，普通对局没有固定守卫种子。不能把相近状态或相同局号视作同一场战斗。

### 系统换页

[宿主机计数](active/data/counters.csv)约每 250 ms 记录一次，只取系统级累计值的变化和内存压力编号。按场景间隔终点所在采样段分组，[有换入记录的 20440 个间隔](host/stats/host.csv)最长 21.2 ms，有换出的 91 个间隔最长 12.2 ms。换入与换出可重合。计数没有区分应用，也未在先前 124、124.5 或 138.6 ms 的批次同步采集，因此无法把这些停顿归因于换页。[读取](method/active/pressure.c) · [对齐](method/active/pressure-stats.py) · [采样精度](host/summary.txt)

## 工程与浏览器回归

在两套不同画质的场景上走实际预热与退出流程。给旧代码加同一个测试，先观察[预期一次释放、实际零次](gates/red.txt)。修复后[新测试通过](gates/green.txt)，释放第一套时另一套仍可更新与预热，第二套退出后各释放一次，默认精灵未被销毁。

- [Orca Kit 回执摘要](gates/orca.json)对应候选提交，17 项检查含 9 个命令。严格四个路径，无扩围。 [本地命令记录](gates/local.json) · [定向 41 项](gates/step3.txt) · [全量 283 项](gates/step8.txt) · [准星 2904 帧](gates/step4.txt) · [模型](gates/step5.txt) · [清单 343 文件](gates/step6.txt) · [构建](gates/step9.txt)
- 单进程串行 Playwright，[Chrome 52/52](gates/chrome40.txt)，[WebKit 选测 12/12](gates/wk40.txt)。使用主线已有的浏览器套件，未混入 #38、#39。包含双端拾取、结算与重置、横屏及背包、模型损坏后重试。这里的无头浏览器只做功能验证，触屏仿真未覆盖实体 iPhone 或 iPad。[瞄准射击](gates/full-shot.png) · [移动视口狙击镜](gates/shift-mobile-scope.png)

## 复查

将本目录完整取出，使用 Python 3.11 或更新版本。运行 `python3 method/verify.py` 校验[文件摘要](checksums.json)、进退计数、堆路径摘要、图像对照结果、GPU 查询及浏览器门槛，并从原始时间序列重新计算试射、交叉追踪和长局 CSV。[本次离线校验输出](verification.txt)。清单不包含 README、清单自身和输出文件。保留逐帧哈希、差异统计、代表性截图、选定路径和时间序列，不包含无筛选的堆快照或进程级追踪，离线校验不会从 JPEG 反推原图差值。

**重跑进退对照**　准备相同锁文件依赖、两个独立生产构建和本机回环预览。旧版 4292，候选 4291。可在副本的 `method` 目录执行下列命令，确保可解析项目版本的 Playwright。探针需要使用空闲且已锁屏的 Mac，独立启动 Chrome，若已存在同名数据请换新标签。

```sh
base=$(curl -fsS http://127.0.0.1:4292/ | shasum -a 256 | cut -d' ' -f1)
fix=$(curl -fsS http://127.0.0.1:4291/ | shasum -a 256 | cut -d' ' -f1)
node compare.mjs oldEight 8 plain 4292 "$base" heap
node compare.mjs fixEight 8 plain 4291 "$fix" heap
node compare.mjs fixTwelve 12 plain 4291 "$fix" nodes
node compare.mjs oldLong 72 plan 4292 "$base" nodes
node compare.mjs fixLong 72 plan 4291 "$fix" nodes
```

正式发布后仍需在新部署上按同样条件复测。独立对照、冷启动、带追踪和普通行动分组统计，不合并推算故障率。
