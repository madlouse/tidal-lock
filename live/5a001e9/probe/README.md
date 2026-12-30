# #12　主线程、镜头和撤离过程复测

2026-12-30 UTC · [5a001e9](https://github.com/madlouse/tidal-lock/tree/5a001e9558325f91237f9537ce74bec7a8d70a05) · 正式站 [潮汐禁区](https://tidal-lock.vercel.app/) · Mac mini M4，16 GB，macOS 27.0.1，Chrome 159.0.8154.113 有界面，1920 × 1080，120 Hz，DPR 1，WebGL2，ANGLE Metal M4。系统锁屏，标签页可见，静音，Playwright 通过键鼠操作。计时止于浏览器，未测物理输入到出光。[GPU](diagA/gpu.json) · [时间与系统告警记录](diagA/log.txt)。

**按 P2 跟进，工单原标题保留首报 P1。** 在 40 次同路线对照中，按 Q 与不按 Q 均有大于 50 毫秒的帧，未再次出现超过 100 毫秒的场景间隔。不能据此把治疗认定为原因，也不能排除原始异常。另开跟踪的 24 局中最长间隔 69.8 毫秒，发生在搜首箱阶段。这里的补测独立于[上线 30 轮试射和 49 局实战](https://github.com/madlouse/tidal-lock/blob/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/12/README.md)，不能重算或替换其中的峰值。

## 对照如何复跑

1. 使用同一个新 Chrome 进程和同一标签。选择侦察、第一人称、AR-30、默认巡逻、自动画质。按 E 搜首箱，朝原哨位开火，再右键偏左开火，40 局最终均打空 30 发。按 Shift + W 直冲，在距出口 13 米松 Shift，约 2 米时松 W 并记下时刻。
2. 每四局依次按 Q、不按、不按、按 Q，循环十组。未设置种子，比较同一套输入，保留各局 AI 行为和血量差异。2 个未治疗样本在标记时为满血。最后一段统计从标记到场景最后一次更新，持续 2860.9–2888.1 毫秒。另列原定的前 1450 毫秒，避免漏掉后半段动作。
3. 包扎持续 2 秒。以按键输入和 HUD 药包数量减少为独立证据。20 次按 Q 均消耗一包，HUD 读数变化在标记后 2003.0–2063.5 毫秒。对照组未消耗药包。原观察器读取了 SVG 的 HTML 隐藏属性，原始日志 `diag.shot` 的 treat/idle 和对应的 `svgChanges` 不用于这批结论。[初版采集](method/delivery/ship/diagnostic-original.mjs) · [修正后的采集](method/delivery/ship/diagnostic.mjs) · [统计脚本](method/delivery/ship/probe-table.py)。

| 组别 | 局数 | 场景有效秒数 | 更新次数/秒 | 间隔 P95 | 全局最大 | 距出口约 2 米后最大 |
|---|---:|---:|---:|---:|---:|---:|
| 按 Q | 20 | 324.24 | 119.97 | 10.1 ms | 92.5 ms | 92.5 ms |
| 不按 Q | 20 | 324.30 | 120.01 | 10.1 ms | 56.1 ms | 56.1 ms |
| 合计 | 40 | 648.54 | 119.99 | 10.1 ms | 92.5 ms | 92.5 ms |

[逐局统计](diagA/clock.csv) · [原始按键与帧间隔目录](diagA) · [两次超过 50 毫秒的原位对照](diagA/events50.csv) · [全部超过 100 毫秒的辅助时钟读数](diagA/other100.csv)。场景按可见画布相邻 framing 更新计数。P95 按原始间隔合并排序，频率以总间隔数除以有效时长。40 局都撤离，无页面隐藏或可见性切换。未调整采样起点、系统电源、刷新率、画质配置或动作时长。

## 必须区分的时间

- [先前第 35 局](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/12/soak/raid35.json)按 Q 后 76.2 与 247.0 毫秒开始的场景间隔分别为 123.9、120.4 毫秒。[时序](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/12/summary/stalls.csv)。没有同一时段的独立时钟，无法事后归因。
- [对照第 25 局](diagA/trial25.json)，按 Q 组。标记后 1835.8 毫秒开始，场景间隔 92.5，独立 rAF 间隔 95.0，页面定时器间隔 124.7，长任务 59，长动画帧 67.1，其记录到的游戏回调为 12 毫秒。它们有重叠，不能相加。药包从 2 变为 1，生命从 31 回到 81。[结算截图](diagA/trial25.jpg)。
- [对照第 26 局](diagA/trial26.json)，不按 Q 组。标记后 1212.3 毫秒开始，场景间隔 56.1，独立 rAF 间隔 57.7，页面定时器间隔 76 毫秒。时间窗前后各扩 25 毫秒也没有相应长任务记录。第 25、26 局上述两个窗口内，独立 Worker 和 Node 计时器均未记录 40 毫秒以上间隔。表格的 0 表示未越过观察阈值。[结算截图](diagA/trial26.jpg)。
- 第 26 局最后一次场景更新在 16252.7 毫秒。16255.4 毫秒起有一个 220 毫秒的长任务。主线程定时器间隔 269.8 毫秒，外部 rAF 间隔 241.5 毫秒，均跨到结算阶段。单列以免把结算误作射击停顿。
- 点击开始到取得场景读数 617–1292 毫秒，中位 648.5。进入过程中有跨入首帧的 456.7–815.6 毫秒长动画帧，中位 500.4。进场开销单列。脚本来源位置只能标出异步调用链，不能据此把全部时间归为某张贴图解码。原始表也包含这些加载读数。

## 镜头与视口

[按键到镜头状态](phase.csv) · [九轮独立镜头读数](camera.csv) · [直接进试射](phase1) · [先普通局再自动、精细、节能](phase2) · [先普通局再节能、自动、精细](phase3)。使用真实按下时间，记录相机矩阵、镜片、握持侧和视角。第二组自动档与证据上传少量重叠，故与正式基准分开。

- 九次换肩从按下 X 到首次观察到肩位变化为 14.1–16.3 毫秒，支撑手进度达到 99% 为 205.9–207.9 毫秒。这段切换内最长采样间隔 10.3 毫秒。第二组自动档在 X 后 516.4 毫秒才出现 54.1 毫秒外部观测间隔，场景内最大为 49.9 毫秒。切换已完成。
- V 切换视角首次变化 12.9–16.4 毫秒。换枪当前持枪标记在 189.4–200.5 毫秒更新。第二次 SR-5 举镜的视场角变化在 106.1–123.1 毫秒，镜片变化在 74.2–99.3 毫秒，该窗口最长观测间隔 10.4 毫秒。第一发后重新入镜为 1132.8–1140.6 毫秒。以上动作期间仍有场景更新。
- [八次反复进出](recovery/exits.json)依次自动两次、精细两次、节能两次、自动两次。V、X、换两把枪、射击，再放弃并返回。进场 496–1261 毫秒，中位 673.5。八次都观察到旧 WebGL 上下文丢失事件各一次，旧画布断开且大厅无残留游戏画布。不能据此推断整机显存完全回收。
- 已发布提交的本地组件验证覆盖[战斗](components/combat.log)、[低高画质场景](components/scene.log)、[音效](components/audio.log)、[自适应](components/adaptive.log)。画面状态回归见[单测](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/rules.log)和[资源测试](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/tests/arsenal.test.js)。这些检查与正式站整局计时分别记录。

## 单独开 Chrome 时间线的对照

另开进程，在同一标签沿原路线做六组 Q、无 Q、无 Q、Q。24 局均打空 30 发。23 次撤离，唯一一场[未撤离](diagB/trial03.json)是不治疗组第 3 局，19 米处狙击手在撤离完成前将玩家击倒。24 份时间线均未报告数据丢失。浏览器报告的 20,217,594 条事件中，保留 825 条符合下述规则的时长记录。前后两组的 64 局都以 1600 × 900 启动，自动档选精细，全程未检测到缓冲区大小变化，标签始终可见。无系统温度或性能告警。[时间及系统记录](diagB/log.txt)。

| 组别 | 场景有效时长 | 更新次数/秒 | 间隔 P95 | 全局最大 | 进圈标记后最大 | 药包消耗局数 |
|---|---:|---:|---:|---:|---:|---:|
| 按 Q | 194.84 s | 119.92 | 10.1 ms | 69.8 ms | 13.0 ms | 12/12 |
| 不按 Q | 195.15 s | 120.05 | 10.1 ms | 17.0 ms | 11.9 ms | 0/12 |
| 合计 | 389.99 s | 119.98 | 10.1 ms | 69.8 ms | 13.0 ms | 12/24 |

两次按下开火后的首个射击回执分别为 2.2–12.6 和 2.6–9.8 ms，48 个开火输入均有回执。按下后 1 秒内的场景间隔最大为 24 ms。撤离标记开始的 400 ms 内最长为 12.9 ms，2 秒内最长为 13.0 ms。12 次按 Q 后 18.2–27.3 ms 首次观察到包扎标记，持续 1974.9–2001.0 ms。未复现原先的 123.9 与 120.4 ms 停顿。

把游戏首个可见场景读数作为每局的 0。取结束时的 `performance.mark`，将时间线事件对齐到同一页面时钟。对话框显示后才截图。进入、场景更新、结算分别统计。跟踪开销客观存在，整批数字不并入无跟踪测试。

- [输入与首帧](diagB/trace-input.csv) · [进场、实战及离场峰值](diagB/traces.csv) · [逐局有效时长](diagB/clock.csv) · [辅助采样](diagB/other100.csv)。这里的 `lateKey` 为按 Q 的毫秒时刻，空值表示没有按。治疗的 SVG 改用 `hasAttribute('hidden')` 判断，与背包数量独立。HUD 每隔约 55 ms 读取一次，观察到的药包扣减可能落后于模拟结算。
- [至少 35 毫秒的窗口与重叠事件](diagB/overlap.csv)仅保留与间隔确实重叠的指定线程、指定事件的单次最长记录，含完整事件的开始时刻、墙钟历时及线程 CPU 用时，未裁切到交集。[窗口前后各 20 ms](diagB/trace-windows.csv)分别取主线程和其他线程的最长五条。[独立时钟](diagB/events50.csv)的关联窗口向前、向后各扩 25 毫秒。读取队列的时刻不是场景实际显示的时刻。
- [第 4 局](diagB/trial04.json)正在按 E 搜首箱，238.2–308.0 ms 的场景间隔为 69.8 ms，开始时距首轮按下开火还差 972.9 ms。独立 rAF 间隔为 66 ms，主线程定时器间隔 83 ms，长任务 58 ms，长动画帧 62.3 ms。独立 Worker 和 Node 在这个时间窗内未记录到 40 ms 以上的间隔。[当局结算](diagB/trial04.jpg)。
- [同期记录](diagB/trial04-timing.txt)显示页面线程单个任务从 234.07 ms 开始，历时 58.65 ms，线程 CPU 为 10.68 ms。最长动画回调历时 24.04 ms，线程 CPU 为 4.68 ms。GPU 进程主线程上的一次 WebGL 事件历时 9.61 ms，线程 CPU 为 1.89 ms。浏览器进程的历时与线程实际占用有差距，存在等待或调度的可能。GPU 进程线程记录不能衡量硬件完成绘制的时间，事件有嵌套，不能累加。没有同一原始长帧的系统调度与 GPU 完成时间，不能把原因锁定到某个渲染函数、调度器或资源。
- 点击开始至场景可读 606–1932 ms，中位 690.5 ms。各局首帧前开始的最长主线程事件均为 `BlinkScheduler_PerformMicrotaskCheckpoint`，历时 454.72–690.40 ms，对应线程 CPU 262.99–403.24 ms。首帧前另有 `WaitForToken`，各局最长一次为 20.40–27.75 ms。进场和实战是两件事。仅有微任务或调用栈名称无法确定具体初始化资源。

[独立跟踪入口](method/delivery/ship/diag-trace.mjs) · [Chrome 采集与字段提取](method/delivery/ship/trace-page.mjs) · [时间线统计](method/delivery/ship/trace-stat.py) · [重叠判断](method/delivery/ship/trace-match.py)。原始 Chrome 追踪只在内存中解压，公开材料为每局的 `trialNN-timing.txt`，内容是 JSON。仅保存完整时长型事件的开始、历时、线程 CPU、线程角色及事件名。未保存 Chrome 原始参数、页面内容或跨应用记录。页面线程常规最短时长 10 ms，合成和 GPU 等线程为 25 ms。场景间隔 ≥35 ms 前后 20 ms 内分别降到 0.4 与 2 ms。区间限于首帧前 1.5 秒至结束标记。字段为空或表内峰值为 0 表示没有达到保留条件的记录。

### 复跑

在单独目录下复制 [method](method) 的内容，使用 Node 22.23.1、Playwright 1.66.1、Python 3 与装有 Chrome 的 macOS。运行前核对站点仍是同一版本。用新目录输出，两组依次运行。首组使用修正后的采集脚本。要逐行对比历史布尔字段时可查看 `diagnostic-original.mjs`。本机用 `pmset -g therm` 查询告警，不更改设置。

```sh
node delivery/ship/diagnostic.mjs prod ship-live/diagA 40
node delivery/ship/diag-trace.mjs prod ship-live/diagB 24
for name in diagA diagB
do
  python3 delivery/ship/diag.py "prod/ship-live/$name"
  python3 delivery/ship/probe-table.py "prod/ship-live/$name"
done
python3 delivery/ship/trace-stat.py prod/ship-live/diagB
python3 delivery/ship/trace-match.py prod/ship-live/diagB
```

### 下一次判定

暂不改治疗时长、画质、采样边界或系统设置。继续在原三档试射及普通局交替验证。出现超过 100 毫秒的场景间隔时，优先比对同一帧的页面长任务、动画回调、合成队列、线程 CPU 和绘制确认。须保留所有异常及真实入局时间。检查退出后的画布和 WebGL 上下文，不能以无追踪与有追踪样本的均值抵消单次停顿。
