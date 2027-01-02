# 下一次怎么做 · 制作与验证速查

[项目记忆](../AGENTS.md) · [仓库技能](../.agents/skills/tidal-polish/SKILL.md) · [为什么这样做](11-retrospective.md) · [按品类借用一个决定](13-decisions.md)

先选一个玩家动作，找到负责它的源文件、一个正例和一个反例。按需走一行，已有的同版本证据够用就引用。命令从项目根目录执行。项目使用 Node.js 22.12+，普通开发按[本地运行](../README.md#本地运行)安装锁文件依赖。定位事件与检查校验清单可直接运行，无需 npm 依赖。Git 检出目录内的校验与更新需要 Git。

## 从资产找到使用方

| 要改的东西 | 回到这里制作 | 交给谁，最容易丢什么 |
|---|---|---|
| 大厅人物、构图、结算 | [无字原画](../artwork/port.png)与[构图说明](../artwork/source.txt) → `public/port.webp`。结算另从[港区镜头](../artwork/weather/README.md#结算时的港区)取 `public/mooring.webp` | [大厅](../src/main.js)、[样式](../src/style.css)、[结算](../src/results.js)。窄屏要保住点击区和脸的轮廓。原画只给识别特征，无法恢复角色网格 |
| 回收员、巡卫、AR-30 | [基础制作](../artwork/rig/README.md)的 `forms.py`、`operator_rig.py`、`cinder.py`、`sight.sculta` 与 `build.sh` → `rig.glb`、`field.glb`、`far.glb` | [加载](../src/models.js) → [解码](../src/kit/read.js) → [层级](../src/kit/tiers.js)。保留节点名、枢轴、索引、颜色、UV、法线与通孔。节能档会以中景代近景 |
| 突击手、狙击手、SM-36、SR-5 | [换防重建](../artwork/rig/shift.md#重建和复核)的 `armory.py`、`forge.py` 与 `forge.sh` → `arms.glb`、`armsField.glb`、`armsFar.glb` | [持握](../src/kit/pose.js)、[第一人称](../src/kit/view.js)、[检视](../src/kit/studio.js)、[实战](../src/actors.js)。同一枪的左右手、机件和弹匣随姿势走。规则在 [weapons.js](../src/weapons.js) |
| 通信兵、已有配装的派生兵种 | [制作示例](../src/kit/signal.js)用 [shape](../src/kit/prop.js) 生成两件刚性附件。沿用巡卫基础模型与 AR-30 | [挂点和动作](../src/kit/pose.js) → [检视表](../src/kit/catalog.js)与[实际布防](../src/sim.js)。先核对近景和远景，再试持枪与倒地。见下方做法 |
| 动作、接触、对时 | [步态](../src/kit/stride.js)、[支撑](../src/kit/support.js)、[动作求解](../src/kit/pose.js) → [关键帧取样](../artwork/rig/animation.mjs)与 [editor.py](../artwork/rig/editor.py) | 可打开 `Tidal-Lock.blend` 和 `Shift.blend` 修姿势或检查时间轴。导出脚本不会读回手修。另存手修，决定是否回写求解器。改了可编辑工程再用 `bash scripts/check-keyframes.sh` 核对 |
| 枪焰、命中、准镜 | [射击事件](../src/sim.js) → [特效](../src/kit/effects.js)、[粒子](../src/kit/particles.js)、[瞄具](../src/sights.js)、[显示时序](../src/presentation.js) | 枪焰跟可见枪口，弹着保留射击时的世界位置，HUD 按当前相机投影。检查连发、慢帧、切枪和中断。首用路径还要检查准备失败时的渲染状态 |
| 货柜、地面、起重机、船、水与光 | [关卡](level.md)与 [level.js](../src/level.js) 组合 `freight.js`、`paving.js`、`gantry.js`、`shore.js` 等。天空源改变时[重烘焙](../artwork/weather/README.md#还原环境) `bank.cpp → bank.webp` | [天气](../src/weather.js)、[海面](../src/ocean.js)、[反射](../src/reflection.js)共享方向与尺度。移箱先改地图。检查背面、反向岸线、低角度和转头接缝 |
| 硬表面、环境反射、透光 | [材质与照明源](../artwork/weather/README.md#实时材质与光照) → `quay.bin` → [加载](../src/finish.js)与[光照](../src/coat.js) | [硬壳与湿地](../src/dock-surface.js)、[装备](../src/kit/surface.js)、[弹壳](../src/kit/brass.js)共享港区环境。改天空、地图或探针位置时复核烘焙。固定光向试开盖，换视角查划痕和反射 |
| 普通话呼援、脚步、枪声、海浪 | [频道](../artwork/radio/README.md)的 WAV → `watches.bin`，[港区声场](../artwork/quay/README.md)的 FLAC → `reports.bin`、`lap.mp3`。两处均有 `bake.py` | [小队](../src/squad.js)决定能否回应，[方向与时序](../src/dispatch.js)、[音源表](../src/field-audio.js)、[播放](../src/audio.js)接线。改变话长同步改切点和回应间隔。重建已有素材不需要在线生成或私有音色 |

**先做一把，再换一把。** 旧步枪瞄具先用 Sculta 验证孔真正通视。新短枪沿用连接方式，但需要直匣和不同手位。再用长枪的短匣、拉柄和退镜检验哪些部位不能共用。三个可复用层次分别是坐标与材质、动作接口、按枪型变化的结构。单独调整某一把枪时，无需重做另两把。

**重建前认清版本。** 基础链用过 Sculta 0.5.1、Blender 4.3.2、gltfpack 1.3.0，换防增量不需要重新制作瞄具。Blender 为 Z 向上、+Y 向前，游戏为 Y 向上、−Z 向前，每单位一米。先导出到空目录，按作者文档核对。校验和能确认文件相同，不能证明能握住、看得清或放得下。

## 在现有装备上增加守卫

调用示例 `$tidal-polish 增加一种新的守卫角色，复用现有装备和动作系统`。也可以直接描述任务。以[通信兵 #30](https://github.com/madlouse/tidal-lock/issues/30)为例，玩家看见黄盔举枪时，能选择打断呼援或撤离已暴露的位置。其他守卫仍可继续搜查。新增外观如果不改变玩家选择，可以只复用原行为。

| 顺序 | 修改点 | 可推翻结果的检查 |
|---|---|---|
| 1　复用母型 | 在 [weapons.js](../src/weapons.js) 登记 `ROLE_LABEL`、`WEAPON_BY_ROLE`。通信兵沿用巡卫材质、红臂带、AR-30 和握点。[sim.js](../src/sim.js) 按开局人数换岗，[patrol.js](../src/patrol.js) 按原序号选路 | 对照 [试射](../src/range.js)、单人两种布防、双人两岸。角色编号、掉落、伤害、等级、人数不随换装改变。留一名原巡卫对照 |
| 2　只做识别件 | [signal.js](../src/kit/signal.js) 按 rig、field、far 各建一套。由 [tiers.js](../src/kit/tiers.js) 和 [models.js](../src/models.js) 在传给绘制线程前登记。头盔复用 `Watch` 的变换，电台挂 `Pack`，切档与换装由 [dress](../src/kit/pose.js) 处理 | 近看连接，17 米看头肩，30 米看主色。换弹与倒地看相邻帧。切回巡卫不能带着电台，背包落地时附件不能悬空。窄屏转到背面也要装得下 |
| 3　接入两个入口 | [catalog.js](../src/kit/catalog.js) 追加检视项，单独调显示顺序，保留旧编号。核对 [studio.js](../src/kit/studio.js)、[软件检视](../src/software/studio.js)、[实战材质](../src/actors.js) 与镜内兵种名 | 在大厅与普通对局各看一次。检视正确但房间仍是旧兵种、射击后切档丢件，都要回到上游查 |
| 4　需要新行为时 | [squad.js](../src/squad.js) 负责接令，私有状态用下划线前缀。只把必要事件和进度交给 [hud.js](../src/hud.js) 与[结算](../src/results.js)。普通呼援与增派调查分开 | 同一场景改变一个输入。直冲触发增援，转入掩体中断。有人继续目击也不能替通信兵计时。双人各看自己的警告，搜查者不能隔墙接收射击锁定 |

先跑 `node --test tests/guard-relay.test.js tests/arsenal.test.js tests/rooms.test.js`。涉及挂点再跑 `node scripts/check-kit.mjs`、`node scripts/check-fall.mjs`。头脸或瞄具变化用 `node scripts/check-visor.mjs` 核对各兵种三档模型的瞄点。新增通信兵后，旧样片遗漏近景和换弹，补上固定哨种子 42 直冲 5.5 秒再停下的输入。用 `EVIDENCE_DIR=$(mktemp -d) OPTIONS='crew&signal&low&cpu&width=640&samples=0,60,88,195' node scripts/render-motion.mjs` 取四帧，去掉 `signal` 即为原巡卫对照。检视走 J6，固定哨撤离走 J1，联机辨识与分派走 J10，掩体打断走 [J19](01-prd.md#j19-打断通信兵呼援)。涉及软件绘制时用 `node scripts/check-adapter.mjs` 核对装载和货柜分批。验收时分开记录样片、正式对局和实机。

**先查提示被什么挤掉。** [固定哨实战截图](media/qa/33-overlap.png)里，狙击与呼援都能通过进掩体打断。它们结束的时刻、失败的代价不同。按[两个计时的测试](../tests/dispatch.test.js)重放中断与完成，保留两个时钟，再到窄屏检查右上角和开镜键。多个狙击手仍共用最紧迫的狙击进度。

[同输入对照](media/qa/33-cues.csv)用 `327bb2c` 和 `6addf1f` 的显示条件，按[标准单人巡逻](../scripts/check-routes.mjs)搜首箱后直冲或绕行，不开火。每秒 60 步，逐步检查本人的最后一次呼援。旧版狙击占位时隐藏，新版读 `contactReadout`。这两条路线不触发密件。每行记录一次对局，`sent` 为是否派出，`last_call_ticks` 为该次呼援持续步数，`before_ticks` 与 `after_ticks` 为能提供提示的步数，`max_run` 为最长连续步数。种子为 23,281 的第 1–100 倍与另留的 101–112 倍。`1909042` 直冲由 10 步变成 96 步。`1815918` 直冲在第 50 步后没有派出，不能算成完整呼援。浏览器实际出帧与玩家是否看懂需要单独观察。

**再查提示能不能用。** [J19 的响应测试](../tests/dispatch.test.js)连续收到呼援文字 0.3 秒才改变移动。相同输入条件下，固定哨种子 `42` 右前冲能断视，左后退不能。巡逻种子 `1909042` 正好相反。两局继续直冲均会派人。每秒 30、60 步分别重放。0.3 秒是这个脚本的约定，玩家反应时间未知。换地图先核对哪边真有遮挡，别把脚本方向写成固定指令。

## 先按风险选检查

下列测试名相对 `tests/`。例如 `node --test tests/dispatch.test.js tests/gunplay.test.js`。先查改动涉及的断言，再走能看见结果的旅程。J 编号的含义见[需求](01-prd.md)与[后续旅程](09-shift.md#第一阶段新增验收路径)。J 编号和 GitHub 工单编号各自独立。

| 问题与第一处代码 | 先查的文件或命令 | 再看什么，什么情况要退回 |
|---|---|---|
| 近看像塑料，跑动滑脚 · `src/kit/` | `actors.test.js`、`contact.test.js`，几何变化用 `node scripts/check-kit.mjs` | J6 检视 → J3 正常距离。转身、停步或换层后手离枪、脚走地、头饰跳位。按问题选 `check-gait.mjs` 或 `check-fall.mjs` |
| 贴墙、狙击镜、面罩命中 · `camera.js`、`traceAim` | `camera.test.js`、`visor.test.js`。必要时用 `node scripts/check-reticle.mjs` 或 `node scripts/check-visor.mjs` | J7、J12。左右肩和举镜都看墙角与箱盖，能看见墙后的人也不能穿墙。命中盔沿的同时要测盔顶上方落空 |
| 连发、复进、换弹 · `weapons.js`、`presentation.js` | `gunplay.test.js`、`presentation.test.js`、`frame-input.test.js` | J3、J7、J11。换弹一半切枪，旧匣不能补满。只在慢帧出错时看 [reload-observer.js](../tests/reload-observer.js) 的同次更新记录 |
| 合围、遮挡、预警 · `squad.js`、`dispatch.js` | `squad.test.js`、`dispatch.test.js`，追击行为变化再用 `node scripts/check-pursuit.mjs` | J9、J16。目击后接应，失联后搜旧位置。同伴挡路时后排先收枪。双狙一人射击，另一人的进度仍要正确 |
| 主道、墙、箱、难度 · `map.js`、`routing.js`、`cases.js`、`range.js` | `map.test.js`、`range.test.js`、`manifest.test.js`，动了路线再对照[配对样本](#扩展一条路线) | J1、J11、J15。两岸、开闭盖、真断线与直接击倒、上一局结束再开一局。高掩体、可被射中的低箱和纯装饰分别处理 |
| 海岸、光照、画质差异 · `weather.js`、`level.js` | `harbor.test.js`、`lighting.test.js`、`finish.test.js`、`cover.test.js` | 先看两岸同一地标和反射。裁剪到阴影、镜头一转才漏缝或起伏的船脱离系缆都要回到场景中查 |
| 声音与静音 · `audio.js`、`dispatch.js` | `audio-route.test.js`、`squad.test.js`。需要试听时 `out=$(mktemp -d) && EVIDENCE_DIR="$out" node scripts/verify-mix.mjs` | 单独与密集交火各听一次，转向、暂停、退出再进。无人接令不能有回应。静音玩家仍需方向，文字不能泄露坐标 |
| 拖屏、漏点、锁定失败 · `controls.js`、`game.js`、`hud.js` | `node scripts/check-controls.mjs`、`pointer-lock.spec.js` | J6、J8、J11。左拇指不断开，右指滑后触发、取消、转屏。通知消失后仍会转向，F 重试不耗弹 |
| 风险、背包、结算、旧档 · `cargo.js`、`manifest.js`、`profile.js` | `cargo.test.js`、`manifest.test.js`、`profile.test.js` | J2、J13–15、J18。取消不报警，满包预选可撤回，刷新与旧标签不重复入库。双人用同一件货核对两端收支 |
| 邀请、重试、掉线 · `invite.js`、`network.js`、`server/rooms.js` | `network.test.js`、`rooms.test.js`、`room-motion.test.js` | J4、J5、J10、J17。改房号换装备、显式确认、首次未找到、房主离开、访客继续。两端核同一物品，留下首次失败 |
| 首用、恢复、软件路径 · `render.js`、`src/software/` | `arsenal.test.js`、`loading.test.js`、`software.test.js`、`recovery.spec.js` | J5、J11。坏模型重试、第一枪、旧画布释放。仅在对应设备判断卡顿和热态，按[设备清单](10-devices.md)分开记录 |

Playwright 的 `.spec.js` 用 `npm run e2e --`，浏览器按 [README](../README.md#验证与文档) 准备。以下是**可选的独立命令**。本地检查先确认没有外部 `GAME_URL`，3000 端口为本候选或空闲。加 `--list` 可先核对选中的用例。

```sh
npm run e2e -- tests/gunplay.spec.js -g 'J11 · 借墙'
npm run e2e -- tests/raid.spec.js -g '完整触屏行动'
npm run e2e -- tests/online.spec.js -g 'J14 ·'
npm run e2e -- tests/pointer-lock.spec.js
```

## 定位相邻帧

别手抄旧录像帧号。[find-frames](../scripts/find-frames.mjs) 用当前代码重放指定的片段，直接复用 [11 段输入](../tests/scenarios.js)，不启动浏览器。无参数列出可用片段，只给片段名列事件，再给事件名与出现次序就输出 [render-combat](../scripts/render-combat.mjs) 的取样参数。筛选事件时，事件详情写到标准错误，标准输出只保留参数。出现次序从 1 算，帧号从 0 算，`kill` 表示带击倒结果的 `shot`，包含双方。

```sh
node scripts/find-frames.mjs
node scripts/find-frames.mjs boarding
node scripts/find-frames.mjs pressure kill 2
node scripts/find-frames.mjs salvage end
```

仅在需要看画面时执行下方整段。先检查事件的 `who` 和 `target`，`0` 是本机单人玩家。保留 `&&`，查无事件就停止，防止空参数触发全部场景录制。

```sh
out=$(mktemp -d) &&
sample=$(node scripts/find-frames.mjs boarding kill) &&
OPTIONS="$sample" EVIDENCE_DIR="$out" node scripts/render-combat.mjs &&
printf '%s\n' "$out/boarding"
```

在 `cca67a4` 的规则上复核，`boarding` 对应 42、43、44。取样目录内有三张 PNG 和 `input.json`。先看 `report[n].events` 的射手、目标和击倒，再看同帧弹数、枪焰与提示。帧号来自单人每秒 60 个模拟步、30 帧的取样时钟。动画起落、转身和手指接触还要看连续动作。稀疏取样无声音，也不满足 [audit-combat](../scripts/audit-combat.mjs) 的整段要求。确需连续声画时按[完整录制](08-combat.md#怎样复查手感)只取目标片段。

| 已有片段 | 复用目的 |
|---|---|
| `boarding`、`deck` | 越肩压近、近身换枪、弹着与换弹 |
| `pressure`、`lookout` | 同一种子 256091 的封锁局，冲刺暴露与长镜反制。两组输入不同 |
| `corner`、`wall`、`handover` | 绕角、贴墙收回、肩位与三把枪交接 |
| `cargo`、`interrupt`、`lag` | 箱盖、复进与装填中断、低采样连发 |
| `salvage` | 拾取、治疗、带货撤离至结算 |

若改动后找不到原来的击倒，先用 `node scripts/find-frames.mjs boarding` 列事件，检查布防、遮挡和射手是否改变。区分保留原条件的对照与验证新版默认局的输入。扩展时先看现有片段能否换视角或复用输入。确需新片段，在 `takes` 增加 `seconds / seed / weapon / difficulty / input(t)`，用普通操作达成。先列事件确认因果，再选相邻帧。浏览器菜单、两端同步和触控取消用现有 `.spec.js`，模拟时钟没有这些行为。

## 扩展一条路线

只改节奏时，先试[外箱回程](level.md#外箱回程)的做法。固定去程和拿到的货，只换回程拐点，再单独移动一次治疗输入。[两岸反例](13-decisions.md#紧张与释放)把断视线、用完药和成功带出分开。

**已落地的两种改法。** [侧翼密件](level.md#引航密件)在现有箱 5 和箱 4 上改载荷与封带，复用开盖、可达性和背包。新增的是要不要冒报警风险。相同场地下，[标准远哨](08-combat.md#同种子对照)只调一个单人岗位，用原墙制造暴露、躲避、再探出的选择。练习沿用射线与目标，关闭敌方开火。两次都保留原来的撤离规则。

**下一张地图的推演，尚未实现。** 假设要在岸桥下加一处装卸口，先画出从两岸各能看到的入口和退路。只换一个地标和一段视线，用现成货箱验证新选择。若吊具只提供方向，放在可走区外。若挡路或挡枪，先在 `map.js` 定义体积，核对 `routing.js`、`sim.js`、`camera.js` 与雷达。翻盖用 `cases.js`，纯绘制剔除的 `cover.js` 不参与命中。先试一个方向，再从对岸反向试。玩家仍走完全相同的路时，先重排视线和收益，推迟制作新模型。

按种子、难度和打法关联[逐局记录](media/qa/13-routes.csv)，别只挑一次成功。标准单人可先看 `69843`（绕行获救）、`1955604`（绕行反被突击手击倒）和 `256091`（两路都失败）。核对既有证据可以直接读 CSV。改过规则或地图才按需用 `out=$(mktemp -d) && node scripts/check-routes.mjs > "$out/routes.csv"` 生成新表。对齐输入与种子后看哪些局翻转，再去普通大厅实际按提示走。移动、枪型和瞄准一起变时，只能评价整套操作。

以下只读示例用 Python 3 标准库直接复算标准局，不启动游戏。换两条路线时改最后两个参数。换版本时给两个 CSV 路径并使用相同打法。样本缺失或重复会报错，不能把少算的局当作失败。

```sh
csv=docs/media/qa/13-routes.csv
python3 - "$csv" "$csv" rush flank <<'PY'
import csv, sys
from collections import Counter
def runs(path, tactic):
    with open(path, encoding='utf-8-sig', newline='') as f:
        rows = [r for r in csv.DictReader(f)
                if r['difficulty'] == 'standard' and r['tactic'] == tactic]
    result = {int(r['seed']): r['status'] for r in rows}
    if len(rows) != len(result) or set(result) != {23281*i for i in range(1, 101)}:
        raise ValueError((path, tactic, '种子不全或重复'))
    return result
a, b = runs(sys.argv[1], sys.argv[3]), runs(sys.argv[2], sys.argv[4])
print(Counter((a[s], b[s]) for s in a))
print('仅前者撤离', [s for s in a if a[s] == 'escaped' and b[s] != 'escaped'])
PY
```

原表应为两路都撤离 68 次、只直冲 1 次、只绕行 29 次、都失败 2 次。再试 `rush near`，看只清近哨为何改变暴露窗口。

## 迁移到下一批任务

用 2026-12-30 的五条需求演示从哪里开始。以下是设计和验证建议，未验收这些功能。先读当期 Issue 的目标、改动范围与必测项，遇到规则变化就让旧样本明确保留原条件。

| 需求 | 先借用什么 | 最容易漏掉的反例 |
|---|---|---|
| [#19 横屏优先](https://github.com/madlouse/tidal-lock/issues/19) | 沿用 [#14 的失败恢复](11-retrospective.md#四张实机反馈改变了什么)、[触屏输入](../src/controls.js)和 J6、J8。把请求放在玩家主动操作上，按实际方向收起提示 | 方向接口缺失、拒绝或退出全屏后，竖屏仍能出发再返回。输入房号或调音量不会触发转屏。横屏同时移动、射击，再暂停 |
| [#20 港区外环](https://github.com/madlouse/tidal-lock/issues/20) | 复用[原地图](../src/map.js)、[可达性](../src/routing.js)、J1 和 J15。先验证两岸按角色半径走到两处补给，原出生、主路、密件与出口可用 | 84 米扩至 96 米会同时碰到镜头、雷达、护栏与[钢印图集](../src/freight.js)。核对两档画面与 40 枚钢印。用 30 和 60 Hz 对照走内圈时远哨是否越过撤离区 |
| [#21 巡逻起点变化](https://github.com/madlouse/tidal-lock/issues/21) | [同种子路线](#扩展一条路线)和 J3 定点校准明确选择固定哨。默认巡逻另验 100 个种子至少三种可达布局，同种子可重放 | 旧脚本在出生点能命中，不能证明普通局有遭遇。先静止再前进，看方向提示与首次接敌。独立随机序列不能改初始掉落，双人查镜像，试射查固定目标 |
| [#22 随人数编组](https://github.com/madlouse/tidal-lock/issues/22) | 复用[分工](../src/squad.js)、[房间](../server/rooms.js)和 J16。核对开局两端的编号、位置、人数、动作时间和基础伤害 | 把追击者与待命者分开数。双人若有八名守卫，六人已追击时，开箱后另两人应能响应。断线不重编，重开再按新人数计 |
| [#23 背包整理](https://github.com/madlouse/tidal-lock/issues/23) | 将[显示顺序](../src/backpack.js)映射回 [exchangeSlot](../src/cargo.js) 使用的原槽位和版本。沿用 J14 和 J18 核账 | 同名物资排序、互换、关包再开、满包换出。核对被换走的确切物件和版本。仅整理时总值与数量不变。联机计时继续，对方顺序不动。再用窄横屏与键盘各走一次 |

这里有两组会互相影响的改动。扩图、巡逻和编组都会改变首次接敌，比较时固定其中两项。横屏和背包共用触屏空间，在新方向上再走一次整理、关包、继续移动。单项通过的记录要带上当时的地图、布防、人数或屏幕条件。

## 交接校验

[源文件清单](../artwork/rig/SHA256SUMS)已有选择性收录的美术、文档和入口。默认检查工作区字节，有 Git 时还检查 `api/`、`public/`、`scripts/`、`server/`、`src/`、`tests/` 已纳入版本控制的遗漏。它不等于全仓库清单。新文件先看 `git status --short`，未跟踪文件不会自动入表。源码压缩包没有 Git 时只核已有条目。

```sh
node scripts/checksums.mjs
```

仅当修改了清单覆盖的内容时，在根目录按实际路径操作。下例假设仅修改了预警逻辑和测试。

```sh
git add -- src/dispatch.js tests/dispatch.test.js
node scripts/checksums.mjs --update src/dispatch.js tests/dispatch.test.js
git diff -- artwork/rig/SHA256SUMS
node scripts/checksums.mjs
```

`--update` 要求指定文件与暂存区逐字节一致。新增文件限上面六个目录和明确指定的 `artwork/` 源文件。删除时先暂存删除，改名同时给旧、新路径。它只写工作区清单，确认 diff 后再暂存清单。若多个 PR 都改一行，先在实际合并基准上解决源文件，再复算那些路径。历史 [acceptance/SHA256SUMS](media/acceptance/SHA256SUMS) 随原证据保留。

**交付按需求分层。** 项目构建用 `npm run build`。单文件另走[离线流程](../README.md#单文件离线版)。联机先用独立浏览器，再按[跨主机步骤](10-devices.md#两台电脑从公网进同一局)核对目标部署。只有部署任务才使用获授权的地址和 [verify-release.mjs](../scripts/verify-release.mjs) 核对同版构建文件与房间。记录提交、部署编号、实测环境、首次失败和未覆盖项，不用本地房代替公网结果。
