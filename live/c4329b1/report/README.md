# 潮汐禁区 · c4329b1 正式版验收

## 正式版 8.9 / 10

**[PR #34](https://github.com/madlouse/tidal-lock/pull/34) 和 [PR #33](https://github.com/madlouse/tidal-lock/pull/33) 验收通过，已按此顺序合并并统一发布。** 通信兵让玩家多了一个看得见、来得及干预的选择。看见呼援，可以立刻找掩体断开视线，也可以继续推进并准备迎击增援。上一版 8.8 分，本轮给敌我识别与行动增加 0.10 分。

**暂未达到 9 分。** 另跑 148 局，单局帧率与 P95 均达标，第 69 局出现一次 [138.6 ms 的停顿](https://github.com/madlouse/tidal-lock/blob/cebb0de2743cc5e9705b6e88e8b823d11e63ed05/live/c4329b1/sustained/README.md)。另发现 [退出后旧画布仍被引用的缺陷](https://github.com/madlouse/tidal-lock/issues/40)，已单独立项。封锁难度沿外围护栏取两箱仍能在 200 局中零开火撤离 192 次。真实手指操作和首次遇敌时玩家能否读懂两条预警，也还缺独立试玩记录。

| [项目评分量表](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/docs/08-combat.md) | 得分 | 实测判断 |
|---|---:|---|
| 射击手感与命中 | 2.30 / 2.5 | 三枪在连发节奏、枪机动作和镜内反馈上有明显差异。连续射击时仍能靠准星和目标反应判断是否命中。背光时握把和手套的边缘不够分明。 |
| 镜头与精确操控 | 1.85 / 2 | 越肩贴墙会主动收回镜头，离墙恢复原肩位。换肩动作约 0.2 秒，过程平顺。锁屏限制了对原生鼠标捕获的判断。 |
| 敌我识别与行动 | 1.90 / 2 | 呼援、持续锁定和近身推进可分辨。斜跑进掩体能打断呼援，换个方向可能失败，位置选择有实际后果。17 米处仍主要靠镜内标签确认兵种。 |
| 战术选择与挑战 | 1.65 / 2 | 主路需要侦察，外环绕行的收益和风险仍不匹配。通信兵推进了正面交战，沿边路线的成功率只少了半个百分点。 |
| 完整度与可达性 | 1.20 / 1.5 | 能完成双人同步、背包整理、撤离入库与刷新。横屏模拟已覆盖极窄屏，尚缺实体手机、平板和独立试玩者的验证。 |

## 这次合并了什么

[设计检索 #34](https://github.com/madlouse/tidal-lock/blob/f3c60a5efaee0b5ebb038cf3ff186cf7b55e2fa0/orca/decisions-fc1b1b2/README.md) 先合并。11 类设计链接均可达，开发时查“狙击与呼援并发”能同时找到预警和协同行动。沿用文档自己的排序规则回放历史标题，Issue 前两项顺序符合预期 20/21，PR 为 5/6。标题缺少“协同”时仍需读正文确认影响范围。这个 PR 单独构建时与旧版 58 个文件完全相同。

[通信兵 #33](https://github.com/madlouse/tidal-lock/blob/9510cfce659a789e66a978c8ee4981f531e7c541/orca/relay-49e22d3-fc1b1b2/README.md) 随后合并。它给玩家留了一个可以主动打断的呼援时机。合并前检查了 224 局巡逻、三档模型 15,456 个通信兵倒地姿态、头顶提示、倒地、背包和双人同步。[主线 c4329b1](https://github.com/madlouse/tidal-lock/commit/c4329b19dffee84de047e5730a7da509bb246fb8) 的代码树与合并预演一致。282 项测试及 343 项文件校验通过。

合并后只切换一次正式域名，受保护预发、[正式站](https://tidal-lock.vercel.app/)和独立下载的 59 个文件共 9,309,788 字节，逐个摘要一致。[发布记录及浏览器实测](https://github.com/madlouse/tidal-lock/blob/c1f72db680bf9cb9dfc26b2262d9610aff765892/live/c4329b1/release/README.md)包含未通过的原始样本。

## 呼援什么时候能打断

在标准固定哨，第一人称搜首箱后直冲，通信兵开始呼援。**看见提示先找能截断视线的掩体**。直冲 1,616.8 毫秒后派出增援。提示后 309.8 毫秒右前转，在提示后 830.3 毫秒呼援消失，超过原时限也没有派出。另一次在 311.9 毫秒时向左后退，1,599.3 毫秒后仍派出。这处地形的有效动作是进掩体，巡逻路径改变后应重新判断方向。

双人房中，两端对换枪及派出结果的记录一致，只有被盯的一方收到警示。四倍镜在 17 米处可读出通信兵。另一次用两个独立连接进同一房间，双方都看到两份拾取。房主离开后，另一人击倒 2 名守卫，100 HP 带出价值 380 的物资。

桌面六局有 286 次采样同时显示狙击和呼援，未见两行遮挡。四局横屏触控模拟中同时出现 23 次。667 × 287 时，双行警示与开镜键至少隔 12 个 CSS 像素。844 × 390 能直观看到两条不同的计时条。小屏用户能否在 1.6 秒内看懂并主动躲避，还需要首次试玩来判断。

## 外环仍是 9 分前最明显的设计问题

[封锁难度实测与对照](https://github.com/madlouse/tidal-lock/blob/64bda4ab62dcf91e247f43e5adb13e2b70d10bdf/live/c4329b1/shore/README.md)中，默认巡逻下取首箱、沿护栏取外箱、整理背包后横切进撤离圈，允许治疗。东西各一次实机均 27 秒、零开火，分别入库 2,220 和 3,690。固定 100 个种子、每侧各跑一次，原版撤离 193/200，新版 **192/200**。其中完成过呼援的 68 局仍有 64 局撤离。同组中路封锁直冲仅 0/100。固定输入用来比较策略，不能解读为玩家胜率。

[问题 #31](https://github.com/madlouse/tidal-lock/issues/31) 和 [试修 #32](https://github.com/madlouse/tidal-lock/pull/32) 独立保留。在新主线叠加试修的本地规则预演里，原种子 60 步/秒时沿栏 137/200，靠内借墙 156/200。独立种子结果为 121/200 和 141/200。借掩体能挽回部分局面，值得继续看路线选择和侦察余地。**试修没有上线，不计入本次评分。**

保留一个反例。旧基线上的[八次试修实跑](https://github.com/madlouse/tidal-lock/blob/e40de0fb3fc6d61b75bc4d1adaa241f504ef3401/orca/I31-d981bba/README.md)中，沿栏 3/4 撤离，借墙 1/4 撤离，方向与规则模拟相反。八次随机开局不足以比较概率，后续试修仍需要浏览器实战，尤其是接近第二只箱子时的来敌方向和退路。

## 操控、射击和守卫动作

- **锁定与换肩**　锁屏环境下，两次按 F 都收到 `pointerlockerror`，一发未扣。提示消失后，画面仍保留右键拖动、方向键和重试引导。V 切换越肩，X 切到左肩。方向键转向和右键拖动都改变了视角，开火后弹数从 30 降到 28。按 Esc 暂停再恢复后，左肩和弹数保留。恢复时又有一次锁定请求失败。这里通过的是备用操作。Safari 的远程自动化未开启，系统设置保持原样。
- **连射与命中**　从大厅另开试射，SM-36 两发近靶，AR-30 两发中靶，SR-5 一发远靶。4.61 秒内 5/5 命中，试射返回大厅后资产仍为零。另一次包括横移连射和暂停的试射中，SM-36 枪口没有跟上目标，全局 10 发均未命中，结算照实记录。两次输入和瞄点不同，不能据此比较武器精度。
- **声画**　枪身上沿的反光和湿地亮面便于辨认轮廓。AR-30 换弹时能看清左手、弹匣和机匣之间的动作。SR-5 开火后退镜、拉栓、抛壳的顺序可读。复听数字音轨时，冲锋枪的两发最紧，步枪第二发更易分辨，狙击枪低频和收尾的金属声更明显。没有用耳机验证方位，未测扬声器或硬件延迟。
- **主动逼近**　一次标准局只搜箱、不开火，守卫从货柜外侧推进，包扎后仍在追击。第 19 秒被 4 米处的突击手击倒。封锁主路直冲时， HUD 显示增援已出发，第 6 秒通信兵在 3 米处以 AR-30 完成击倒。近处面罩、护具和手臂姿势清楚。中远距离逆光时，护具的小色块不如镜内标签可靠。

## Mac mini 的表现

Apple M4 十核 GPU、16 GB，macOS 27.0.1（26A434），Chrome 159.0.8154.113，ANGLE Metal M4，1920 × 1080，DPR 1，120 Hz。系统锁屏，Chrome 有界面、静音，首批 83 个正式站样本的页面均可见且保持焦点。输入由 Playwright 驱动。表中更新率按活动时间加权，P95 为组内所有帧间隔的第 95 百分位。

| [正式站样本](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/README.md) | 场景更新及 P95 | 最慢记录 |
|---|---|---|
| 三个新配置加连续实战后的热机对照，共 30 轮 | 120.06 次/秒，10.4 ms | [第二组自动首轮](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/cold2/auto-0.json)出现 43.8 ms |
| 普通局鼠标 3 次 | 120.10 次/秒，9.9 ms | 10.5 ms |
| 连续 50 局，共 606.73 秒 | 120.07 次/秒，10.0 ms | [第 35 局](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/soak/raid35.json)出现 25.5 ms |

- **开火**　固定试射 180 发，回执 P95 为 10.5 ms，绘制确认 P95 为 20.9 ms。[最慢一次绘制](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/cold1/high-4.json)发生在精细档首发。按下后 0.9 ms 扣弹、8.2 ms 有射击回执、60.6 ms 确认绘制。三项都从按下计时。普通局三次鼠标首发回执为 9.8、8.4、10.2 ms。没有测量物理按下到显示器出光的耗时。
- **镜头**　[9 轮本地复核](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/camera/camera.csv)使用与正式版逐字节相同的构建。按 X 后 13.7–16.7 ms 首次切到另一侧，203.9–208.1 ms 完成 99% 的换肩动作，过程中最大单帧间隔 10.4 ms。正式站 [150 条超过 100 ms 的动作回执](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/summary/over100.csv)均为举镜和换枪，动作期间画面仍在更新。
- **稳定性**　50 局共 72,849 个场景间隔，只有一个超过 25 ms。发生在通信兵呼援提示期间，距按 Q 还有 5.58 秒。[30 次按 Q](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/summary/heal.csv) 中 21 次完成包扎，另 9 次在两秒包扎结束前阵亡。每局从按下 Q 到最后一帧的最大间隔为 12.2 ms。首次实战入局 2.91 秒，随后 49 局中位 655 ms。[8 次退出](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/recovery.json) 均观察到画布移除和 WebGL 上下文丢失。
- **难度**　默认巡逻下交替执行主路预瞄和直冲，侦察撤离 16/16、标准 5/18、封锁 0/16。[这些操作](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/summary/results.csv)没有根据本局站位择路，说明主路惩罚明显。外环专项则采用不同操作，两组分开看。

[旧版 #12](https://github.com/madlouse/tidal-lock/issues/12#issuecomment-8214397117) 在撤离圈有过 123.9 和 120.4 ms 两次长帧。首批 83 个样本符合项目每秒至少更新 60 次、P95 不高于 25 ms 的要求，也没重现这两次长帧。本次上线未专门改动帧调度，仍保留历史异常与后续跟踪。

## 延长到半小时后发生了什么

[同一标签页再跑 148 局](https://github.com/madlouse/tidal-lock/blob/cebb0de2743cc5e9705b6e88e8b823d11e63ed05/live/c4329b1/sustained/README.md)，去除大厅和载入后共 1,806.635 秒。平均每秒更新 120.044 次，P95 10.1 ms。最慢一局每秒 117.87 次，所有单局 P95 均不高于 10.3 ms。每次退出，都确认原画布已从页面移除并触发 WebGL 上下文丢失事件。

**216,875 个场景间隔中有两次超过 50 ms。** 第 7 局第一次以越肩开局，首个间隔 51.4 ms，当时还没按 X。第 69 局在封锁难度右肩直冲，弹匣已空、生命值 11，距离出口 37 米。此时显示多名守卫锁定和身后脚步，[场景更新停了 138.6 ms](https://github.com/madlouse/tidal-lock/blob/cebb0de2743cc5e9705b6e88e8b823d11e63ed05/live/c4329b1/sustained/stats/round-069-window.csv)，之后还出现两次 39.2 和 30.5 ms 的间隔。该局没有按 Q 或 X。另有 90 局按过 Q，按下之后至该局结束最长 18.4 ms。

同期[浏览器长任务](https://github.com/madlouse/tidal-lock/blob/cebb0de2743cc5e9705b6e88e8b823d11e63ed05/live/c4329b1/sustained/data/round-069-observer.json)持续 121 ms。约在停顿结束 118 ms 后，脚本才首次采到呼援文字。HUD 采样有间隔，不能由此确定呼援的实际起点。没有录到事发时的完整进程追踪或截图。**[#12](https://github.com/madlouse/tidal-lock/issues/12#issuecomment-8220147790) 保持开放。**

## 同路线换视角，能复现吗

[另开 Chrome 跑 72 局封锁巡逻](https://github.com/madlouse/tidal-lock/blob/a734d0b33f4437acb8344c8cbce7efdbde57512a/live/c4329b1/lockdown/README.md)，每四局按右肩、第一人称、第一人称、右肩的顺序重复。这组开启了浏览器追踪，单独统计。两种视角的 36 局场景间隔 P95 都是 10.1 ms，右肩最长 21.2 ms，第一人称最长 23.9 ms。144 次按下开火都收到了页面回执，P95 9.1 ms。

- **战况**　52 局持续到按 W 后约 4 秒。11 局曾在出口 30–42 米处同时出现空弹匣、1–20 HP、多人锁定和身后脚步。[这 336 个间隔](https://github.com/madlouse/tidal-lock/blob/a734d0b33f4437acb8344c8cbce7efdbde57512a/live/c4329b1/lockdown/stats/matches.csv)最长 10.8 ms。没有完全匹配右肩、11 HP、37 米和上述提示的样本。
- **呼援**　52 局采到呼援文字，首次采样前 300 ms 内的完整场景间隔最长 10.7 ms，提示出现时最长 14.1 ms。这批追踪未复现 138.6 ms 的停顿。
- **缓冲交换**　[第 36 局](https://github.com/madlouse/tidal-lock/blob/a734d0b33f4437acb8344c8cbce7efdbde57512a/live/c4329b1/lockdown/stats/nearby.csv)有一次 GPU 交换调用相隔 25.183 ms，同期场景间隔最长 10.3 ms。系统显示回调和浏览器合成都在继续。缺少第 69 局的进程记录，无法认定这两次现象同源。

## 为什么还要跟进旧画布

退出后画布从页面消失，也收到了 WebGL 上下文丢失事件。之后用三个独立的 Chrome 进程做了[专门的回收检查](https://github.com/madlouse/tidal-lock/blob/62c9a4fc93179cb63e9db7b596cc01c1ff108603/live/c4329b1/canvases/README.md)。这批只检查对象引用，不计入帧率样本。

- 72 次进退后，在页面上的元素和事件监听器数保持稳定。做两次垃圾回收后，浏览器记录的 DOM 节点从第 4 局 266 个增加到第 72 局 334 个。
- 另外 12 局和 8 局的两组，分别保留了 12 和 8 张脱离文档的战场画布。8 局组有[八条独立引用路径](https://github.com/madlouse/tidal-lock/blob/62c9a4fc93179cb63e9db7b596cc01c1ff108603/live/c4329b1/canvases/data/before/paths.json)，均经过共享精灵几何体和旧 WebGL 上下文。已在 [#40](https://github.com/madlouse/tidal-lock/issues/40) 单独跟进。不能据此推断显存占用量或第 69 局停顿的成因。

## 呼援会让画面变慢吗

[另开 Chrome 追踪的 9 轮试射和 12 局对照](https://github.com/madlouse/tidal-lock/blob/669c82d4851b920ffe98285b81be0fc9d1286c57/live/c4329b1/pulse/README.md)没有混入上表。试射中每秒 120.06 次场景更新，GPU 缓冲交换约 119.98 次，间隔 P95 为 10.13 ms。节能第二轮出现过 30.74 ms 的交换间隔，长于平时。显示回调仍在继续。场景更新、缓冲交换与显示器实际呈现属于不同观测点。

在标准固定哨，自动、精细、节能各跑第一人称和越肩。直冲 6/6 派出增援，提示后 304.1–310.9 ms 右前转的 6 局都打断了呼援。提示期间有 1,745 个完整的场景间隔，P95 为 10.0 ms，最长 10.9 ms。GPU 缓冲交换间隔最长 10.88 ms。**没有观察到呼援时重复出现的明显停顿。**

## 两个验收脚本遇到的真实阵亡

合并前 Chrome 三轮为 51/52、51/52、52/52，WebKit 选测 11/11。正式站沿用原脚本，Chrome 首轮 51/52，重跑 52/52，WebKit 选测 11/11。**保留每次首轮失败。** 原始影像显示玩家在撤离时阵亡。用同样的输入重放新旧版，结算没有随通信兵的加入发生变化。

1. [触屏问题 #36](https://github.com/madlouse/tidal-lock/issues/36) 在正式站 844 × 390 上复现。26 HP 到达撤离圈，治疗中被 6 米外的狙击手击倒，损失 1,480。240 对相同输入在两版都出现了 17 次这种阵亡。[测试 PR #38](https://github.com/madlouse/tidal-lock/pull/38) 先左前斜跑，13 米时向右回正，6 米内用第二指提前治疗。三种尺寸各连续三次通过，候选脚本直连正式站 3/3。拿掉第二指后，三种受伤场景和一个满血场景均按预期失败。[原始记录与复测](https://github.com/madlouse/tidal-lock/blob/0123875261dc292f044a4f9279071a9b551de3ec/orca/I36-85119f4/README.md)
2. [键鼠问题 #37](https://github.com/madlouse/tidal-lock/issues/37) 出现在 #38 变更后的本地回归，正式站原 J1 两轮均通过。那次在圈内 50 HP 时包扎，没来得及完成就被 6 米处的突击手击倒。[测试 PR #39](https://github.com/madlouse/tidal-lock/pull/39) 改用 HUD 距离提前到 12 米开始包扎，保留原有两哨击倒、撤离和持久化检查。连续本地 5/5，候选脚本直连正式站 1/1，刷新后仓库及战绩一致。[原始记录与复测](https://github.com/madlouse/tidal-lock/blob/0ed52f2e727d2cf67cf43b212b8e067bb4077ffd/orca/I37-cb75f62/README.md)

两个独立测试改动叠加后，Chrome 52/52，横屏触点专项 3/3。两份 PR 均已提交，尚未合并。#39 依赖 #38。仅改自动化脚本及文件摘要，游戏难度、战斗逻辑和结算没有变动。这批测试单独记账。

## 还缺的实机证据

按[设备清单](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/docs/10-devices.md)，还需要解锁桌面后验证原生鼠标捕获及 Safari，实体 iPhone、iPad 上验证横竖切换、拇指够距、多指冲突和持续发热，再由首次试玩者独立描述第一次遇敌和呼援时做了什么。横屏触点模拟、自动输入和 GPU 计时都不能替代这些证据。

## 证据索引

[设计检索](https://github.com/madlouse/tidal-lock/blob/f3c60a5efaee0b5ebb038cf3ff186cf7b55e2fa0/orca/decisions-fc1b1b2/README.md) · [通信兵规则及动作](https://github.com/madlouse/tidal-lock/blob/9510cfce659a789e66a978c8ee4981f531e7c541/orca/relay-49e22d3-fc1b1b2/README.md) · [正式发布](https://github.com/madlouse/tidal-lock/blob/c1f72db680bf9cb9dfc26b2262d9610aff765892/live/c4329b1/release/README.md) · [帧时间和操作回执](https://github.com/madlouse/tidal-lock/blob/6617ceb6e53d832518c3eea673c18cfc4e19d839/live/c4329b1/12/README.md) · [呼援与缓冲交换](https://github.com/madlouse/tidal-lock/blob/669c82d4851b920ffe98285b81be0fc9d1286c57/live/c4329b1/pulse/README.md) · [外环配对验证](https://github.com/madlouse/tidal-lock/blob/64bda4ab62dcf91e247f43e5adb13e2b70d10bdf/live/c4329b1/shore/README.md) · [触屏回归](https://github.com/madlouse/tidal-lock/blob/0123875261dc292f044a4f9279071a9b551de3ec/orca/I36-85119f4/README.md) · [键鼠回归](https://github.com/madlouse/tidal-lock/blob/0ed52f2e727d2cf67cf43b212b8e067bb4077ffd/orca/I37-cb75f62/README.md) · [设备测试清单](https://github.com/madlouse/tidal-lock/blob/c4329b19dffee84de047e5730a7da509bb246fb8/docs/10-devices.md) · [30 分钟连续实战](https://github.com/madlouse/tidal-lock/blob/cebb0de2743cc5e9705b6e88e8b823d11e63ed05/live/c4329b1/sustained/README.md) · [封锁视角对照](https://github.com/madlouse/tidal-lock/blob/a734d0b33f4437acb8344c8cbce7efdbde57512a/live/c4329b1/lockdown/README.md) · [退出后的画布引用](https://github.com/madlouse/tidal-lock/blob/62c9a4fc93179cb63e9db7b596cc01c1ff108603/live/c4329b1/canvases/README.md)

### 本批证据怎么读

- [11:56 UTC 再比对 59 个正式站文件](public.json) · [键鼠与镜头记录](controls/data.json) · [提示消失后的常驻指引](controls/after-toast.jpg) · [右键拖动](controls/drag.jpg) · [射击](controls/shot.jpg) · [恢复](controls/resume.jpg) · [Safari 未获会话](safari.txt)
- [三枪数字音轨](sound/trial.webm) · [输入](sound/sound.json) · [数字电平](sound/meter.json) · [5/5 命中结算](sound/results.jpg) · [横移射击及暂停的另一局](visual/trial.json)。录音在游戏音频输出端分出副本，无麦克风或系统录音。Opus 解码后 48 kHz 双声道，时长 6.84 秒，样本峰值 −2.68 dBFS。分段还包含命中、机件和环境声，不能当作单纯枪声响度或硬件时延。
- [标准不开火](visual/encounter.json) · [封锁直冲](visual/lockdown.json) · [封锁结算](visual/lockdown.jpg) · [固定预瞄失败](visual/extract.json)。最后一局用标准巡逻下的预瞄走法，30 发未命中，第 10 秒被巡卫击倒，损失 720。[结算](visual/settled.jpg)、[仓库](visual/stash.jpg)和[历史](visual/history.jpg)均保留。独立截图和录音过程有额外开销，不计入性能基准。
- [实机脚本](method) 使用 Node.js 22、Playwright 1.66.1 和有界面 Chrome。正式域名仍为目标版本时，从单独副本依次执行 `node native-view.mjs prod controls`、`node sounds.mjs prod sound`、`node visual.mjs prod visual visual`。数字电平可从本页目录用 `python3 method/meter-sfx.py sound` 配合 FFmpeg 复算。浏览器资产摘要分别见[控制](controls/assets.json)、[试射](sound/assets.json)和[实战](visual/assets.json)。

## 正式版实战截图

**双人房开局，四倍镜在 17 米处读出通信兵和 AR-30。**

![双人房开局，四倍镜在 17 米处读出通信兵和 AR-30。](../release/shift-signal-sighted.png)

**换成 SM-36 后，右上角提示增援已出发。**

![换成 SM-36 后，右上角提示增援已出发。](../release/shift-signal-sent.png)

**桌面第一人称，狙击来向与呼援倒计时同时出现。**

![桌面第一人称，狙击来向与呼援倒计时同时出现。](../release/double-overlap.jpg)

**844 × 390 模拟触控，右上角双警告与开镜键分开。**

![844 × 390 模拟触控，右上角双警告与开镜键分开。](../release/844-rush-1-dual.jpg)

**越肩贴近货柜时镜头收回，准星仍在视野内。**

![越肩贴近货柜时镜头收回，准星仍在视野内。](shift-wall.png)

**离开墙面后自动恢复左肩，能看见左侧来敌。**

![离开墙面后自动恢复左肩，能看见左侧来敌。](shift-wall-exit.png)

**8 米，SM-36 两发命中近处突击手。**

![8 米，SM-36 两发命中近处突击手。](sound/smg-hit.jpg)

**AR-30 更换弹匣，左手移出旧弹匣。**

![AR-30 更换弹匣，左手移出旧弹匣。](visual/ar-reload.jpg)

**38 米，SR-5 第三靶命中，进入复进动作。**

![38 米，SR-5 第三靶命中，进入复进动作。](sound/sr-hit.jpg)

**另一次实战中，拉栓退镜时能看清抛出的弹壳。**

![另一次实战中，拉栓退镜时能看清抛出的弹壳。](visual/bolt.jpg)

**换弹后受击，移动包扎时左前侧守卫继续开火。**

![换弹后受击，移动包扎时左前侧守卫继续开火。](guard-advance.png)

**生命恢复后，多名守卫从不同方向继续逼近。**

![生命恢复后，多名守卫从不同方向继续逼近。](guard-pincer.png)

**封锁主路，近处守卫迎面推进，远处仍有守卫。**

![封锁主路，近处守卫迎面推进，远处仍有守卫。](visual/rush4.jpg)

**接近交错时，面罩、红色识别带、手臂和枪托清晰可辨。**

![接近交错时，面罩、红色识别带、手臂和枪托清晰可辨。](visual/rush5.jpg)

**东侧沿栏取两箱，交换顺序后价值仍为 2,220。**

![东侧沿栏取两箱，交换顺序后价值仍为 2,220。](../shore/east-swap.jpg)

**西侧沿栏路线，27 秒零击倒带出 3,690。**

![西侧沿栏路线，27 秒零击倒带出 3,690。](../shore/west-finish.jpg)

**原始触屏流程，26 HP 进入撤离圈时仍在治疗。**

![原始触屏流程，26 HP 进入撤离圈时仍在治疗。](../j6/in-ring.png)

**该次未能撤离，6 米处的狙击手击倒玩家。**

![该次未能撤离，6 米处的狙击手击倒玩家。](../j6/settlement.png)
