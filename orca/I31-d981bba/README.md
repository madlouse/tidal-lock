# #31　封锁港外环的遭遇与撤离

[工单](https://github.com/madlouse/tidal-lock/issues/31) · [起点 5a001e9](https://github.com/madlouse/tidal-lock/commit/5a001e9558325f91237f9537ce74bec7a8d70a05) · [候选提交](https://github.com/madlouse/tidal-lock/commit/d981bba613b43df6c2a0f3f82db0e2e706ac24bd) · [Orca Kit 2.2.0 回执，仅隐去本机路径](I31.json) · [客观验证契约](brief.md)

**通过本地验收，未切换生产。** 仅单人标准与封锁的默认巡逻改变突击手的可选路线。开局时从八组选一组，两名突击手镜像行动。其中四组沿原通道走，四组从岸边或靠海的堆箱出发。路线在玩家移动前就决定。仍须建立视线，才会开火。玩家可以继续沿护栏，也可观察脚步和身影，改走堆箱内侧。没有新增敌人或调整伤害、价格、血量、背包、首箱、射击或双人规则。

## 核心判断

[正式站原始复现](https://github.com/madlouse/tidal-lock/blob/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/README.md) · [逐岸对照](routes/paired.csv) · [三批合计](routes/aggregate.csv)。每个种子各走东西两岸、每岸各走护栏与堆箱内侧、标准和封锁两档、60 和 30 Hz 两种模拟频率。300 个不重合种子，新旧各 4,800 次。游戏固定步进频率与显示器刷新率分开记录。不开火，两条路线都试图搜两箱并在撤离圈按 Q。固定步进实验全部走到撤离或阵亡，所有阵亡保留在分母里。

| 封锁 60 Hz | 原护栏 | 候选护栏 | 候选内侧 | 内侧救回 | 内侧反而失败 |
|---|---:|---:|---:|---:|---:|
| 原批次东岸 100 | 98 | 72 | 80 | 12 | 4 |
| 原批次西岸 100 | 95 | 64 | 76 | 18 | 6 |
| 第二批两岸 200 | 187 | 119 | 144 | 41 | 16 |
| 第三批两岸 200 | 192 | 142 | 151 | 36 | 27 |
| 合计 600 | 572 | 397 | 451 | 107 | 53 |

- **原批次达到目标**。封锁 60 Hz 沿护栏 136/200，低于 90% 且两岸都有成功案例。原批次 30 Hz 同条件 195 → 139，改走内侧 156。全部三批 30 Hz 则为 579 → 399，改走内侧 452。标准难度三批合计 60 Hz 为 599 → 533，30 Hz 为 600 → 524。
- **可应对的接触**。60 Hz 封锁护栏路线中，322/600 有同岸突击手在外侧起步，322 次都先锁定、再开枪。30 Hz 对应 322 次锁定、321 次开枪。检查首次锁定和首次射击时的无遮挡视线，开枪距锁定超过 0.5 秒，60 Hz 全部护栏记录中最短约 0.62 秒。该时差是规则事件间距，不能等同于真人看见或听到提示后可用的全部时间。[四个起点、两岸、两档频率的专门验证](routes/contact.txt)依次为 Hz、岸向、种子乘数、锁定秒数、是否可见、开火秒数、观测到的最高速度。
- **正反例**。原批次 60 Hz 封锁东岸，种子 23281 沿护栏 25.48 秒阵亡，内侧在 26.40 秒以 39 HP 撤离。种子 162967 沿护栏 26.50 秒以 100 HP 撤离，内侧 24.37 秒阵亡。第三批东岸也有 69 → 67 的反例。走哪条路有代价，不能说内侧总是更安全。
- **中路保持可完成**。[六百局中路](routes/mid1.csv)使用原程序 `node scripts/check-routes.mjs --patrol`，[汇总](routes/middle.csv)。侦察直冲与贴墙都是 100/100，标准分别 27/100 和 58/100，封锁 3/100 和 1/100。后者只说明不射击也有极少数机会。原批次标准沿护栏平均每秒带出价值 136.65，内侧 143.64，贴墙中路 54.62。长程两箱的收益仍高，本次未改价格。给出的数据只用于比较脚本路线。
- **保护项**。[两版本直接比较](checks/equality.log)覆盖原批次和第二批。按 200 个种子对照侦察巡逻、各档固定哨、双人巡逻和双人固定哨，开场和第 270 步整个状态相同。单人标准和封锁除突击手出发计划外开局状态一致。首箱与独立补给序列一致。三批的 4,800 对记录均比对首箱价值。旧版 60 Hz 护栏 400 条记录逐条匹配最初实验的结果、HP、带出价值和用时。

## 普通入口与反例

2026-12-30 UTC。Mac mini M4 16 GB，macOS 27.0.1，Chrome 159.0.8154.113 有界面、[ANGLE Metal M4](patrol/gpu.json)，分辨率 1920 × 1080，DPR 1，120 Hz，系统锁屏。以本地生产构建进入普通大厅，Playwright 经键鼠操作，不固定浏览器随机种子，未修改玩家、敌人或胜负。利用镜头投影只读估算松开方向键的时刻。随机开局与固定步进使用不同计时和输入，不能拼成一个胜率。

默认单人开场先取首箱并停约 3 秒，[六局](patrol/summary.csv)均为 100 HP，未出现接敌信息。[起点](patrol/quiet.jpg) · [接近后](patrol/contact1.jpg) · [越肩观察](patrol/contact2.jpg)。冲刺后 977.4–1518.4 毫秒出现脚步或呼援，报警后再举枪射击。六局场景更新每秒 119.96–120.14 次，最慢间隔 16.8 毫秒。样本只作局部复验。

[原始交互汇总](routes/field.csv)。每次都先短按中断再搜首箱，搜到同侧外环物资后开包、换序并重开。随后回到护栏，沿目标岸横移，尝试进圈、按 Q。结束后在大厅刷新资产。第一次受伤按进入后开始记录的时钟，开包时仍走时，时长读游戏结算。

| 走法 | 事件 | 首伤秒数 | 物品 | 结局 | 用时 | 刷新后入库 |
|---|---|---:|---:|---|---:|---:|
| 东岸 · 护栏 | [记录](field/rail-east1/route.json) | 24.09 | 2 | [撤离成功](field/rail-east1/finish.jpg)  | 00:27 | 2,040 |
| 东岸 · 护栏 | [记录](field/rail-east2/route.json) | 13.06 | 2 | [撤离成功](field/rail-east2/finish.jpg)  | 00:27 | 13,160 |
| 东岸 · 内侧 | [记录](field/inside-east1/route.json) | 未受伤 | 2 | [撤离成功](field/inside-east1/finish.jpg)  | 00:27 | 5,430 |
| 东岸 · 内侧 | [记录](field/inside-east2/route.json) | 5.45 | 1 | [行动阵亡](field/inside-east2/loss.jpg) 狙击手 · SR-5 · 11 m | 00:14 | 0 |
| 西岸 · 护栏 | [记录](field/rail-west1/route.json) | 5.31 | 1 | [HUD 0 HP，结算未采集](field/rail-west1/interrupted.jpg)  | 未取到 | 未取到 |
| 西岸 · 护栏 | [记录](field/rail-west2/route.json) | 15.01 | 2 | [撤离成功](field/rail-west2/finish.jpg)  | 00:27 | 2,960 |
| 西岸 · 内侧 | [记录](field/inside-west1/route.json) | 16.4 | 2 | [行动阵亡](field/inside-west1/finish.jpg) 巡卫 · AR-30 · 7 m | 00:25 | 0 |
| 西岸 · 内侧 | [记录](field/inside-west2/route.json) | 15.38 | 2 | [行动阵亡](field/inside-west2/finish.jpg) 巡卫 · AR-30 · 17 m | 00:26 | 0 |

普通入口 8 次随机开局，成功 4 次。屏幕与操作判断基于实机截图及录下的 HUD 数据。真人对转身速度、连续碰撞和听声辨位的体验待验。

[东岸箱前开火](field/rail-east2/new-east-approach.jpg)和[西岸右侧出现守卫](field/rail-west2/new-west-approach.jpg)都有直接画面。这八次中护栏 3/4 成功、内侧 1/4 成功。自然开局的结果与配对仿真均值方向相反，不能用四局推断路线优劣。东岸第二次内侧搜箱时被 11 米处狙击手击倒，拾取两件的断言失败，[结算](field/inside-east2/loss.jpg)及仓库零入账已核实。

首局西岸在第二箱搜索期间变成 0 HP，拾取两件的中间断言失败。保留[受击方向](field/rail-west1/perimeter.jpg)、[开箱前](field/rail-west1/new-west-approach.jpg)、[0 HP 原图](field/rail-west1/interrupted.jpg)和[事件](field/rail-west1/route.json)。最后一帧显示 SR-5、11 米。当次没有采到完整结算，不推断库存。后续采集遇到 0 HP 会等待报告再读仓库，原拾取断言仍在。不同于偶遇守卫后正常撤离，刻意不射击且在火力下继续搜箱会死，不能把这些对局从记录里删掉。

## 复核方式

在两个独立检出上用同一版 [脚本](https://github.com/madlouse/tidal-lock/blob/d981bba613b43df6c2a0f3f82db0e2e706ac24bd/scripts/check-shore-routes.mjs)。每个检出使用自己的 `src/sim.js`，不改游戏状态。基线可在临时检出中放入该脚本，执行不带 `--verify` 的版本。试修版可直接执行验证契约。

```sh
node scripts/check-shore-routes.mjs --verify --details > primary.csv
node scripts/check-shore-routes.mjs --verify --extra --details > additional.csv
node scripts/check-routes.mjs --patrol > middle.csv
```

- 原始 100 个种子为 23281 乘 1 至 100。[旧版](routes/old.csv) · [候选版](routes/final.csv)。
- 第二批将 0x9e3779b1 乘以同样序号后取无符号 32 位。[旧版](routes/old-extra.csv) · [候选版](routes/holdout.csv)。
- 第三批在独立脚本副本中仅把该乘数换成 0x85ebca6b，再执行第二条命令。[旧版](routes/audit-candidate.csv) · [候选版](routes/audit-shore.csv)。
- `sight` 是任一守卫首次把玩家作为目标，`hit` 是玩家首次掉血。`shoreX` 是同侧外环出发的突击手初始横坐标，另两列只计该守卫首次锁定及首次开火。空格表示未发生，不能把没有开枪的样本当作瞬时开火。`banked` 只计成功带出。下载 routes 目录后依次运行 `python3 compare.py` 和 `python3 join.py` 可复算统计。
- [旧版新增规则 0/2 通过](checks/red-final.log)。开发脚本早期的擦碰卡位记录见 [field-notes](field-notes)。第二批种子 408858366 被碰偏后顶在货柜端面，统一收窄偏差又让种子 1489984 在开阔段无法绕开被碰到的人。最终走宽 1.28 米的箱缝中心，沿路偏离超过 0.35 米时纠正，开阔地保留 0.85 米空间。未调整游戏碰撞体、种子、玩家状态或允许的移动耗时。修订后两版全部从头跑，另加第三批。起初使用偏边路线的内侧原批次 153/200，最终居中 156/200。
- 调整行走脚本期间没有改动游戏代码和胜负判定。与云端 [#30](https://github.com/madlouse/tidal-lock/issues/30) 分支隔离，如果主线先更新，应重新跑守卫角色、双人对称和资源校验。

## 验证记录

[定向 51/51](checks/coast.log) · [全量 267/267](checks/test.log) · [路径与校验](checks/checksum.log) · [341 项 SHA-256](checks/locked.log) · [路线阈值](checks/verify.log) · [构建](checks/release.log) · [Chrome 完整 52/52](checks/chrome.log) · [58 文件与断线撤离](checks/release-room.log)。双人开局首箱 380/380，房主断开后访客击倒 2 人，剩 95 HP，以 380 撤离。上述浏览器主流程另行执行，有界面 M4 和无头回归不混计。没有真人主观试玩或实体触屏评分。验收仅针对试修内容。
