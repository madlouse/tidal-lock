# 潮汐禁区　正式版功能复验

2026-12-30 UTC · [正式域名](https://tidal-lock.vercel.app/) · [5a001e9](https://github.com/madlouse/tidal-lock/tree/5a001e9558325f91237f9537ce74bec7a8d70a05) · Mac mini M4 16 GB，macOS 27.0.1。公网反馈取自游戏正常入口。Chrome 159 的有界面专项实战确认 [Metal M4](patrol/gpu.json)。Playwright 无头主流程和 WebKit 用于交互回归，未拿来评分帧率。系统锁屏。触摸为浏览器模拟。

[五次合并核验](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/merge.json) · [构建 58 文件与双端联网](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/live-release.log) · [规则 265 项](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/rules.log) · [339 项校验](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/sha.log) · [桌面性能](https://github.com/madlouse/tidal-lock/blob/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/12/README.md)。

## 交互回归

| 覆盖 | 首轮与复跑 | 观察 |
|---|---|---|
| 正式域名 Chrome | [首轮 51/52](journeys/chrome.log) · [完整复跑 52/52](journeys/chrome2.log) | 唯一首轮失败为 1180 × 820 射击撤离，保留在下方 |
| WebKit 27.2 | [8/8](journeys/wk.log) | 方向锁被拒、提示回退、再部署、横屏开火开镜与暂停、切换导航、巡逻与背包 |
| Chrome 与 WebKit 原生方向接口 | [四组竖横切换](rotate/native.json) | 390 × 844、820 × 1180。浏览器内未模拟锁屏 API。Chrome 能进入全屏，WebKit 缺少锁向方法。都通过调整模拟视口进入横屏，再开枪和暂停 |
| macOS Safari | [WebDriver 拒绝](journeys/safari.log) · [界面状态](journeys/safari-ui.txt) | 系统远程自动化未开启，锁屏使输入不可用。未更改系统设置，未计为通过 |
| 鼠标捕获 | [事件](lock/native-events.json) · [表现](lock/samples.json) · [重试画面](lock/native-retry.jpg) | 实际浏览器两次拒绝，记录 WrongDocumentError。[右键拖动](lock/drag.jpg)和[键盘转向](lock/keyboard.jpg)仍能继续。模拟授权分支通过，锁屏下真实重获指针仍待验 |

**J6 的首轮失败**　[原始截图](journeys/chrome-fail-1.png)。标准难度、固定哨、1180 × 820。长按拾取和射击，摇杆冲刺到约 2 米。首轮在 00:11 阵亡，4 发 4 头、击倒 2 人，10 米外 SM-36 在包扎结束前击倒玩家，损失 1,660。测试仍等待距离读数，24 秒后超时。原用例重放[一](journeys/tablet1.log)、[二](journeys/tablet2.log)、[三](journeys/tablet3.log)、[四](journeys/tablet4.log)、[五](journeys/tablet5.log)均过，完整复跑又过一次。未放宽阈值。建议等待距离时同步捕获结算并报告阵亡原因，保留撤离必须成功的断言。当前证据不足以定性为转屏丢失输入。

## 五项交付

### #19　横屏操作

竖屏首次触屏进入会提示转向。浏览器允许时在用户手势里请求全屏和横屏，拒绝后仍可继续或手动旋转。不能保证系统自动转向。

[触控逐步记录](rotate/touch.json)。按住左摇杆前移，同时用第二根手指按火力键。保留两指转成竖屏，等待 780 毫秒再转回横屏，之后重新按火力键。三档都从 30 发降到 25，旋转期间停在 25，距离稳定在 65 米，摇杆归零。新按后 24 发，暂停和恢复通过。

| 横屏 | 移动并开火 | 中途转竖 | 返回横屏 | 撤离 |
|---|---|---|---|---|
| 568 × 320 | [开火](rotate/device-568-firing.jpg) | [转竖](rotate/device-568-portrait.jpg) | [返回](rotate/device-568-returned.jpg) | [进圈](journeys/touch-exit-568.png) |
| 844 × 390 | [开火](rotate/device-844-firing.jpg) | [转竖](rotate/device-844-portrait.jpg) | [返回](rotate/device-844-returned.jpg) | [进圈](journeys/touch-exit.png) |
| 1180 × 820 | [开火](rotate/device-1180-firing.jpg) | [转竖](rotate/device-1180-portrait.jpg) | [返回](rotate/device-1180-returned.jpg) | [进圈](journeys/touch-exit-1180.png) · [带出](journeys/touch-brought-back-1180.png) |

### #20　外环空间与通行

96 × 96 米，半径 0.36 米，[地图](https://github.com/madlouse/tidal-lock/blob/5a001e9558325f91237f9537ce74bec7a8d70a05/src/map.js)新增两处箱位。首箱和外箱都可搜索，开盖后可绕行。侦察[西岸 3,140](outerwest/finish.jpg)、[东岸 2,220](outereast2/finish.jpg)。东岸首次脚本多移动 1.52 米，超过 1.1 米的位置断言，仍有[搜索提示](outereast/interrupted.jpg)。保留[原始失败](outereast/route.json)和[同脚本重测](outereast2/route.json)。

[封锁难度两岸截图、撤离和入库记录](https://github.com/madlouse/tidal-lock/blob/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/README.md)。单人不射击取两箱仍有极高成功率，独立追踪 [#31](https://github.com/madlouse/tidal-lock/issues/31)。本目录只描述生产版。

### #21　移动巡逻与交火

默认单人从[首箱](patrol/quiet.jpg)开始，等满约 3 秒才前进。六局静止阶段均为 100 HP，无接敌提示。按 Shift + W 后 1225.8–1559.9 毫秒出现[第一人称](patrol/contact1.jpg)或[左肩](patrol/contact2.jpg)方向提示。[六次实测](patrol/summary.csv)与原始 run1–6 记录同目录。试射和首箱掉落的回归见规则 154–155。站定后攻击仍会暴露自己。

[进攻](journeys/guard-advance.png) · [呼援和换弹](journeys/guard-call-reload.png) · [左右包抄](journeys/guard-pincer.png) · [近身接敌](visual/rush5.jpg)。封锁四次冲主路，首次正面狙击预警出现在 1896–1996 毫秒，首轮提示消失与生命从 100 变为 63 的记录相隔 926–936 毫秒。七次警告状态都没有遮住生命、任务、消息、距离或弹量。[时间线](alarm/timeline.csv) · [预警画面](journeys/shift-warning.png) · [借墙提示](journeys/shift-wall.png)。

### #22　双端协同

单人六名守卫，双人八名，追加两名镜像突击手。双人标准小队通信距离由 39 米增至 43 米。[规则 73–75](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/rules.log)验证 41 米处的支援者仅在双人响应，未获射击锁定。规则验证与公网观测分开。

[房间 A](duo/match.json)和[房间 B](duo2/match.json)均由同机两端独立加入。每局两端分别记录 377 和 150 份快照，编组编号 2–9，人数始终为八。观察到巡逻、推进、左右迂回、守位和搜索。[另一个公网房间](https://raw.githubusercontent.com/madlouse/tidal-lock/e9a7e4d2e827e43d2711f6643b0296670b99c633/live/5a001e9/release/live-release.log)中双方开箱 1,480 与 380，房主断开后访客击倒两名守卫，剩余 87 HP，13.47 秒带出 380。

### #23　背包与结算

[667 × 320 触控选取和回车交换](journeys/pack.png)。两件物资打开、交换、退出重进、按价值排序后总值不变。满包和追加物资后真实槽位、交换对象、同名和重复领取均有规则回归。

[房间 A](duo/match.json)取两件同名防水胶带，共 760。[房间 B 接近](duo2/rival-approach.jpg)后[搜对手背包](duo2/rival-claimed.jpg)，380 与 560 交换，重开顺序保留，[较贵物品在前](duo2/rival-sorted.jpg)。整理期间服务端分别前进 0.567、0.600 秒。显示排序不改服务端槽位。两局结算分别为 760/0 与 940/0。封锁两条外环路线的交换与刷新仓库对账见[两岸记录](https://github.com/madlouse/tidal-lock/blob/37f3a5445e0929e2ae5c91649f4a0c794d63f8de/live/5a001e9/balance/README.md)。

## 视听与瞄准

[右肩](visual/right.jpg) · [左肩](visual/left.jpg) · [AR 命中](visual/ar-hit.jpg) · [换弹](visual/ar-reload.jpg) · [SM 连发](visual/smg-burst.jpg) · [SR 举镜](visual/sr-ads.jpg) · [复进](visual/sr-cycle.jpg)。[避狙预警](cover/warning.jpg)、[切断视线](cover/cover.jpg)、[探出反击](cover/peek-score.jpg)与[直接击倒](cover/direct-score.jpg)给出不同反馈。[事件记录](cover/report.json)。

[同场试射](sound/results.jpg)先用 SM-36 射两发，再换 AR-30 射两发，最后 SR-5 射一发，5/5 命中，三靶全清，首发计时 4.63 秒。[操作顺序](sound/sound.json) · [游戏内数字音频](sound/trial.webm)。听感来自 Web Audio 输出，未覆盖外放、耳机定位或物理声压。

## 实战战术补测

- 标准、AR-30，中路横移借墙，全程不开枪。四局中两局在 13 秒撤离，带出 1,480、2,030。另两局在 12 秒和 11 秒阵亡。[失败](flank/end1.jpg) · [撤离](flank/end3.jpg) · [行动输入](flank/route3.json)。
- 封锁、SR-5，搜首箱，右键入镜后扫描箱角，只在出现狙击手标识时开一枪。切回 AR-30，沿右侧墙横移并回切，进圈尝试 Q。三局标为 38 米，三局标为 44 米。六局均单发头部击倒，第一、三、五局各带出 380。第二、四、六局被 12、15、6 米的 AR-30 巡卫击倒。第六局还记到未到达后续距离节点的超时标志，结算为 9 秒阵亡。[镜内识别](counter/target-1.jpg) · [射击反馈](counter/strike-1.jpg) · [胜](counter/end-1.jpg) · [负](counter/end-6.jpg) · [全部六局](counter/counter.json)。
- 这些对照没有设定相同随机种子。可以确认不同打法在公网上能走通，也能观察到反例。样本量不足以推断玩家胜率或把差异全部归给战术。
