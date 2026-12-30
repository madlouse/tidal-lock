# #12 · c4329b1 正式站与本地构建复核

[正式域名](https://tidal-lock.vercel.app/) · [提交 c4329b1](https://github.com/madlouse/tidal-lock/commit/c4329b19dffee84de047e5730a7da509bb246fb8) · [发布与浏览器首轮失败原文](https://github.com/madlouse/tidal-lock/blob/c1f72db680bf9cb9dfc26b2262d9610aff765892/live/c4329b1/release/README.md)。2026-12-30 UTC。Mac mini M4，10 核 GPU、16 GB、macOS 27.0.1 (26A434)，Chrome 159.0.8154.113，ANGLE Metal，1920 × 1080，DPR 1，120 Hz，交流电，低电量模式关闭。

**每轮更新率与 P95 均过门槛。** 本批没有超过 100 ms 的场景间隔、转向、开火回执和绘制确认。 [历史记录](https://github.com/madlouse/tidal-lock/issues/12#issuecomment-8214397117)仍保留 5a001e9 第 35 局的 123.9 和 120.4 ms，上一批 64 局追加观察未复现。此次 #34、#33 的内容为设计检索和通信兵，没有专门修改 #12 的计时或渲染逻辑。

## 范围与顺序

- 主机锁屏。Chrome 有界面且静音，输入由 Playwright 驱动。本批 83 段场景中，观测到的隐藏或失焦记录共 0 条。主组没有并跑其他回归、录屏或启动性能追踪。附加的只读监听记录按键、可见性及浏览器长任务。普通局按页面内相同时基对齐，固定试射按每轮六次开火时间差中位数对齐，单轮偏差极差最大 0.9 ms。
- 全新 Chrome 进程和配置各开三套。首次普通行动从点击到 HUD 耗时 1451、2904、1519 ms。约 0.7 秒后在同一标签页打开[检查页](https://tidal-lock.vercel.app/check.html)，自动、精细、节能各三轮。自动首发原始样本为[第一组](cold1/auto-0.json)、[第二组](cold2/auto-0.json)和[第三组](cold3/auto-0.json)。第一组截图见[自动](cold1/result0.jpg)与[节能](cold1/result8.jpg)。
- 独立三次鼠标普通局，左键首发回执分别为 9.8、8.4、10.2 ms，另测右键、转向、换视角、换肩、换枪、边走边开火。未在普通局启用固定靶场的 GPU 探针。[逐次](summary/mouse.csv) · [鼠标原始输入](first1/run.json)
- 同一进程持续进入标准、封锁与侦察各两局，循环至实际场景时间超过 600 秒。每档第一局朝旧哨位预瞄，第二局搜完直接冲。默认巡逻，实际对手会移动。到达撤离圈尝试按 Q。继续同进程跑自动档三轮热机试射。[最后一轮](soak/result2.jpg)
- 本地独立 9 轮使用字节一致的生产构建，单列换肩与镜头观测。每一条固定试射基线都与正式版入口摘要一致，112 条页面、脚本及样式请求摘要与部署清单逐一匹配。[资源摘要](summary/resources.csv) · [系统与锁屏状态](summary/devices.txt) · [渲染器](cold1/gpu.json) · [各次进入](summary/profiles.csv)

## 场景更新

更新率按场景变化次数除以该组累计活动时间。P95 合并该组全部帧间隔后取百分位，另外保留各轮中最高的 P95。场景更新、HUD 扣弹、浏览器回执、GPU 绘制确认和显示器出光属于不同观测点。没有测量最后一项或物理输入链路。

| 组别 | 轮数 | 活动秒 | 平均次/秒 | 最低单轮 | P95 ms | 单轮最高 P95 | 最长 ms | 超 100 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 固定试射合计 | 30 | 549.19 | 120.06 | 119.8 | 10.4 | 10.9 | 43.8 | 0 |
| 新配置 · 自动 | 9 | 164.77 | 120.03 | 119.8 | 10.3 | 10.9 | 43.8 | 0 |
| 新配置 · 精细 | 9 | 164.75 | 120.06 | 119.97 | 10.4 | 10.8 | 23.9 | 0 |
| 新配置 · 节能 | 9 | 164.75 | 120.1 | 120.06 | 10.5 | 10.8 | 16.3 | 0 |
| 热态 · 自动 | 3 | 54.92 | 120.07 | 120.07 | 10.3 | 10.6 | 13.2 | 0 |
| 普通局鼠标 | 3 | 24.7 | 120.1 | 120.06 | 9.9 | 10 | 10.5 | 0 |
| 连续实战 | 50 | 606.73 | 120.07 | 119.9 | 10 | 10.3 | 25.5 | 0 |

[分组](summary/groups.csv) · [试射明细](summary/fixed.csv) · [实战和结算](summary/raids.csv) · [各难度输入](summary/results.csv)。侦察 16/16，标准 5/18，封锁 0/16 撤离。这里重放的是同一组操作，不能当作真人胜率。

## 输入与绘制

时间单位为毫秒。每格依次为中位数、P95、最大值。按键到开火回执包含到页面收到首张射击反馈帧的时间，绘制确认从同一次按下起算，两列不能相加。

| 样本 | 发数 | 扣弹 | 开火回执 | 绘制确认 |
|---|---:|---:|---:|---:|
| 新配置 | 162 | 0.4 / 0.9 / 4 | 8.4 / 10.4 / 11.7 | 16.35 / 20.9 / 60.6 |
| 三组首次自动档 | 3 | 1.6 / 4 / 4 | 9.1 / 9.6 / 9.6 | 22.3 / 24.8 / 24.8 |
| 热态 | 18 | 0.4 / 1.3 / 1.3 | 8.8 / 11.6 / 11.6 | 17.25 / 21.9 / 21.9 |
| 全部正式站固定试射 | 180 | 0.4 / 0.9 / 4 | 8.45 / 10.5 / 11.7 | 16.55 / 20.9 / 60.6 |
| 正式站每轮首发 | 30 | 0.4 / 3.3 / 4 | 8.8 / 10.7 / 11.5 | 16.95 / 27.7 / 60.6 |
| 本地独立 9 轮 | 54 | 0.3 / 0.7 / 1.4 | 8.65 / 11.3 / 11.5 | 16.3 / 19.9 / 23.2 |

- 开火回执最慢的一次是 [cold2/low-7.json](cold2/low-7.json) 第 4 枪，9812.3 ms 按下，弹量变化 0.2 ms，回执 11.7 ms，绘制确认 16.6 ms。等待期间最大场景间隔 11.7 ms。
- 绘制确认最慢的一次是 [cold1/high-4.json](cold1/high-4.json) 第 1 枪，1215.2 ms 按下，弹量变化 0.9 ms，回执 8.2 ms，绘制确认 60.6 ms。等待期间最大场景间隔 23.9 ms。

[固定试射与本地共 234 发](summary/all-shots.csv) · [正式站逐次动作](summary/inputs.csv) · [普通局检测到的开火](summary/combat-shots.csv)。固定试射按观察到的按下前 25 至后 520 ms 查最大场景间隔，换肩 12.4 ms，视角切换 12.1 ms，举镜 12.8 ms，切到 SM-36 12.4 ms，切到 SR-5 13.7 ms。[真实触发时间窗](summary/control_windows.csv) · [按计划估算的对照](summary/transitions.csv) · [对齐误差](summary/observer_alignment.csv)

[超过 100 ms 的所有记录](summary/over100.csv)含 150 条举镜和换枪动作回执。AR-30 举枪 30 次，动作回执 177–198.9 ms，动作中最大场景间隔 12 ms。SR-5 举镜 60 次，动作回执 305.6–328.2 ms，动作中最大场景间隔 12.5 ms。换枪 60 次，动作回执 176.2–207.8 ms，动作中最大场景间隔 13.7 ms。[同步帧间隔](summary/action-gaps.csv)。[采样逻辑](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/scripts/field-probe.html#L602-L609)等到镜内画面或新枪真正出现才记录。[举枪设定](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/src/weapons.js#L5-L25)为步枪 190 ms、狙击 310 ms，[换枪](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/src/sim.js#L526-L540)在 380 ms 动作的中点改变手持枪械。

## 长帧与撤离时治疗

未观测到超过 50 ms 的场景间隔。

本次实战按下 Q 共 30 局，至结算前药包数量实际减少 21 局。按下至其后 1,450 ms 内最大场景间隔 12.2 ms。继续查至每局最后一帧，最大间隔 12.2 ms。药包减少的界面时间相对按键为 2010–2072.3 ms，含两秒包扎动作。[每一次按键及完整观察时长](summary/heal.csv)。浏览器任务清单包括进局与结算时延伸到采样边缘的任务。负数是相对入局前的起点，不能将任务总长度当成游玩中的停顿。[任务时间线](summary/observer_tasks.csv) · [可见性记录](summary/observer_lifecycle.csv) · [逐局焦点与长任务](summary/observer_focus.csv)

50 局实战合共 72,849 个场景间隔，仅 [第 35 局](soak/raid35.json) 的 7,775.1–7,800.6 ms 超过 25 ms，持续 25.5 ms。当时侦察难度，100 HP，距撤离点 41 米，提示通信兵呼援和身后脚步。该局直到 13,355.6 ms 才按 Q。这个峰值比治疗按键早 5,580.5 ms，和上一版同序号局的两次长帧处在不同阶段。

按间隔起点之前最后一次读取的 HUD 文案归类，有 46 局共 9,412 个间隔处于通信兵呼援提示中，P95 为 10.1 ms。其中 29 局共 1,992 个间隔同时出现狙击提示，P95 为 10.1 ms、最长 10.5 ms。只要距离上次读取超过 55 ms，下一次页面动画帧就读取文案，变化时记录，所以边界有误差。它只能描述当时的提示，不能凭此认定某条提示导致卡顿。[分组](summary/contact-intervals.csv) · [逐局](summary/contact-runs.csv) · [超 25 ms 的间隔](summary/contact-over25.csv)。从本报告目录用 `python3 method/raid-windows.py soak summary` 复算。

未观察到药包减少的 9 局均阵亡，从按下 Q 至最后一帧仅 978.9–1,738.4 ms，短于一次完整包扎。即使把每局观察延长到最后一帧，按 Q 后的场景间隔最大也只有 12.2 ms。

在持续实战中，从点击到 HUD 亮起，首次 2,908 ms，后 49 次中位数 655 ms、最长 787 ms。浏览器记到 87 条长任务或长动画帧记录，其中 85 条在活动开始前已启动，与活动期重合最多 6 ms。剩余两条在首组自动首轮结束前 1.4 和 7.2 ms 开始，均跨到结束之后。两种 API 有可能记录同一工作，不能累加。[逐条与实际游玩时段的交集](summary/task-edges.csv) 可从本报告目录用 `python3 method/task-edges.py summary` 复算。

## 镜头与清理

本地 9 轮 X 按下至首次换边 13.7–16.7 ms，至反手插值达 99% 为 203.9–208.1 ms。其间单帧间隔最大 10.4 ms，全程单次最大 17.3 ms。[逐轮数据](camera/camera.csv) · [镜头时间线](camera/phase1/phases.json)

正式站另跑 8 次进退，首次 1590 ms，其后 508–723 ms。逐次收到一次上下文丢失事件，画布均断开，回大厅后游戏画布均为零。[逐次记录](recovery.json)。独立用例覆盖预热成功和绘制失败时视口、裁剪、阴影标记及弹道对象恢复。[断言](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/tests/arsenal.test.js#L704-L787) · [合并测试第 33 项](https://github.com/madlouse/tidal-lock/blob/c1f72db680bf9cb9dfc26b2262d9610aff765892/live/c4329b1/release/runs.txt)。没有据此判定所有显存均即时回收。

## 复跑

离线时先保留目录结构，从本页所在目录执行 `python3 method/offline-audit.py`。脚本在临时目录重建 10 张表，对照 234 次开火的原始时刻、回执、绘制确认和版本，并计算各组 P95。只用 Python 3 标准库，结束即清除临时目录。[本批复算输出](summary/offline.txt)

[脚本目录](method)。在单独的目录复制 method 内容，依赖 Node.js 22.23.1、Playwright 1.66.1、Chrome 和 Python 3。使用同一正式版本、无并行重负载，执行 `zsh delivery/ship/relay/benchmark.zsh c4329b1`。另运行 `python3 delivery/ship/relay/prodstats.py` 和 `python3 delivery/ship/relay/degree.py`。原始样本保留在 prod/c4329b1，比较其他版本时应另设目录并校准入口摘要。本地复测在 127.0.0.1 的 4291 端口预览同一构建，从 delivery/ship/relay 内执行 `node local-cameras.mjs local phase1 lobby auto auto auto high high high low low low` 和 `python3 local-cameras.py`。本页所列数据为复核时结果。
