# 封锁港 · 回收员、守卫与武器

换防版沿用这些基础资产。请同时参阅 [新增装备与恢复](shift.md)，其中包括独立的 Shift.blend、冲锋枪、狙击枪、两种新守卫和枪战声画。

这是 TL-04 与 TL-05 的游戏美术约定，起点为 `6d16d09`。原小比例人物的枪、手与上臂连成一块，面罩缺少体积，衣物和护甲受光近似。新版要求以玩家正常能看到的近景与移动镜头判读，保留命中、伤害、背包和撤离规则。

## 观察依据

2026-12-26 对照了 [项目原画](../port.png) 右侧人物的折起双目镜、深色包覆盔、琥珀风镜、黑面罩、织物围巾、带扣、橙色臂带与橄榄色背囊。回收员继承这些标识，守卫以警戒红和较浅的灰蓝护甲区分。衣服要有松量与叠压，面罩贴合鼻梁，装备的承托和连接在侧后仍可见。

另看了 [Rockstar 官方截图](https://www.rockstargames.com/VI/media/screenshots) 中 Jason Duval 16 的交火近景与 Jason and Lucia 17 的侧逆光，以及 [Delta Force 商店页](https://store.steampowered.com/app/2507950/) 的港区第一人称与持械角色构图。参考握持、装备与环境的亮度关系和近远层次。公开图片只供观察，未将其模型、图像、角色或音频用作游戏资产。静态图无法证明动作效果。

## 交付和拒收条件

| 范围 | 在真实镜头下应看到 | 不通过的现象 |
|---|---|---|
| V1 人物 | 约 1.8 米成人比例，面罩、头盔、护目镜、肩章、胸挂、手套、背囊和护膝有立体层次，从正侧后能识别 | 盒状躯干、漂浮装备、护目镜贴成单色条、近看不分阵营 |
| V2 表面 | 织物起伏、橡胶与喷涂金属反射有区别。光线移动时护目镜有独立反光，轮廓靠实体结构形成 | 把光照画在平面上、逆光下整个人变成黑影 |
| V3 武器 | 瞄具中心可通视，壳体有厚度和孔洞。枪械与两只手的相对位置稳定，弹匣能退出和复位 | 只有彩色准星、手臂脱开、机械结构不随事件运动 |
| A1 动作 | 观察、警戒、接近、侧移、瞄准、射击、受击、倒地均有明确前后相位。可从动作读出意图 | 瞬间反转身体、贴地滑动、脚离地悬停、队员互相穿行 |
| I1 集成 | 近看约 2 至 5 米，首遇 17 米。正常视野 70°，开镜 46°。两档检查相同交互，热点少的远处角色可降低细节 | 非目标遮挡准星，切档后视线、枪口或命中位置失配，下一局沿用旧姿态 |

真实游戏为 Y 向上，前向 −Z，单位米。作者文件为 Blender 的 Z 向上、前向 +Y。眼高 1.55 米，瞄准按模拟射线，枪焰随可见枪口。材质使用线性色彩运算，按 [Three.js 的金属度和粗糙度工作流](https://threejs.org/docs/pages/MeshStandardMaterial.html) 区分材料。动画只消费模拟状态和事件，不在模型端重新决定伤害。

工具范围为本机 [Sculta](https://github.com/wrong-nebula/sculta/releases/tag/v0.5.1) 0.5.1、Blender 4.3.2 和 gltfpack 1.3，交付可编辑源和 Web 运行资产。不依赖付费云生成器。硬表面首件为瞄具外罩，先核对光轴和真实通孔，再验整枪与角色。先做封锁港一套装备，按两种阵营和角色用途变化。每次导出记录阶段与耗时，任何部件、通视或文件恢复失败即停在对应环节。评审使用同一版几何、连续动作和游戏镜头，实机流畅度与实际听音需另测。

## 源文件与导出

可直接用 Blender 4.3 打开 [Tidal-Lock.blend](Tidal-Lock.blend)，画面左、右各有一个人物。两个独立集合包含 46 个对象，其中 44 个刚性分件有可编辑的位移、四元数和缩放关键帧，另有两个根节点。时间轴为 24 fps，1–193 帧。标记 1、25、49、89、109、157 依次对应观察、移动、举枪、开火、换弹和恢复。动作保留在原地，可单独移动根节点。顶点色预览便于检查轮廓、层次与间隙，浏览器里的织物、镜片和码头反射由实时材质计算。

可重复构建以脚本为准。人物在 [operator_rig.py](operator_rig.py)，步枪与持握在 [cinder.py](cinder.py)，截面、倒角、接缝和配色在 [forms.py](forms.py)。[sight.sculta](sight.sculta) 定义瞄具窗和两个小孔，保留了 [毫米制 OBJ](sight.obj)。动画从 [实时求解器](../../src/kit/pose.js) 采样，由 [editor.py](editor.py) 写入原生工程。直接修改 .blend 后请另存，重新生成不会反向读取这些手工改动。Blender 工程和中间文件无需部署。

依赖 Node.js 22.12+、[Sculta 0.5.1](https://github.com/wrong-nebula/sculta/releases/tag/v0.5.1)、Blender 4.3.2 和 [gltfpack 1.3.0](https://www.npmjs.com/package/gltfpack/v/1.3.0)。Sculta 是 Rust 写的独立建模工具。项目介绍中的 1.2 MB 与本次 Linux 可执行文件大小不同，实际文件为 7,346,184 字节。本次 Linux 压缩包 SHA-256 为 `21dab1a66b001a521b266c1b82877d50501f5e684f0ff15185d5ae989104d10d`。OBJ 文件头的 sculta-core 0.4 是导出器写入的字符串。命令行版本以 `sculta --version` 为准。

在仓库根目录运行，工具不在 PATH 时可设置 SCULTA、BLENDER 和 GLTFPACK 的绝对路径。构建游戏时直接使用已签入的资源。基础组与[换防组](shift.md)各有三个 GLB。

```bash
npm ci
out=$(mktemp -d)
npm install --prefix "$out/tools" --no-save gltfpack@1.3.0
GLTFPACK="$out/tools/node_modules/.bin/gltfpack" bash artwork/rig/build.sh "$out"
for level in rig field far; do cmp "src/kit/$level.glb" "$out/$level.glb"; done
node scripts/check-kit.mjs
node scripts/check-gait.mjs
node scripts/check-cadence.mjs
node scripts/check-clearance.mjs
node scripts/check-clearance.mjs --near
blender -b artwork/rig/Tidal-Lock.blend --python-exit-code 1 --python scripts/check-animation.py -- "$out/pose.json"
```

Sculta 严格模式下生成一个封闭壳体，308 个顶点、470 个面、三个通孔，无非流形边。导出按米制写回。交接时从新目录独立安装依赖和重建，逐字节比对三份 GLB，另起 Blender 进程打开原工程，核对每一帧与实时求解器的采样。44 个分件在 193 帧共 8,492 个局部变换矩阵，转换坐标系后单元素最大绝对差约为 5.40 × 10⁻⁷，允许误差小于 10⁻⁵。下表的时间取自本次构建各层的 Blender 脚本日志，不包含进程启动、依赖下载和封装。三角面数按节点实例统计，含两个可替换的盔部附件，每个出场人物只使用其中一种。

| 层级 | 文件字节数 | 三角面 | Blender 用时 | 用途 |
|---|---:|---:|---:|---|
| rig | 962,668 | 178,186 | 6.85 秒 | 检视、精细档持枪与近景 |
| field | 253,432 | 40,492 | 1.79 秒 | 精细档中景、节能档持枪与近景 |
| far | 93,728 | 11,158 | 0.89 秒 | 远景 |

交接时在仓库根目录运行 `node scripts/checksums.mjs` 或 `sha256sum -c artwork/rig/SHA256SUMS` 核对文件。按路径[更新校验清单](../../docs/12-reuse.md#交接校验)。节点有局部枢轴，读取时应用 glTF 量化变换，保留法线、颜色、表面参数和索引。切换距离层级时只替换几何，保留动作相位、关节、枪口与事件。不要重排节点名或移除 UV。两种阵营、武器、动作、程序材质和音效为本项目制作。工具的二进制不打包。运行依赖许可见 [第三方说明](../../public/licenses.txt)。

## 上一版镜头检查

以下为 888398f 的初版检查记录。当前版本增加了独立的拇指和食指、换防装备、三种机件动作和越肩视角。见[新装备制作约定](shift.md)和[换防复核](../../docs/09-shift.md)。

[回收员近景](../../docs/media/operator.png) · [守卫近景](../../docs/media/guard.png) · [武器侧面](../../docs/media/carbine.png) · [精细档连续动作](../../docs/media/action.mp4) · [近身交会](../../docs/media/passing.mp4)

原型枪焰和烟雾过大，压低了发光面积、烟团尺寸和抛壳尺度。早期版本的护臂边缘有穿插，调整了衣料和带扣的层次。第一轮连续动作检查发现第 61–62 帧落脚漂移约 20 厘米，第 86–87 帧横移约 10 厘米，急停时累计约 23 厘米。现以世界坐标锁住支撑脚，转向、迈出和收脚都要先抬脚。第一版第 202 帧退镜时边框遮住首哨，现仅在过渡相位平滑混合近眼轮廓，完全开镜以实体通孔为准。

第二轮比较两阵营各 8 张、武器 5 张、两档第一人称各 7 张，共 35 张静帧。精细档 768×432 用 Mesa llvmpipe，节能档 640×360 用 SwiftShader。两段各 264 帧，24 fps、11 秒，0–2.25 秒为回收员转台，2.25–7 秒为守卫接近、横移、射击、受击倒地，7–11 秒为开镜、射击、退镜和换弹。按原速解码后检查连续帧组和原尺寸关键帧。非作者复核确认上述滑步消失，第 182、202 帧能看见首哨。测试时钟固定，片中没有 HUD 和声音。实际行进由模拟驱动，不能由此推断玩家设备帧率或声场。

## 上一版持枪接触与错身

初版在两人对冲时枪械会穿过对方的前臂。最先尝试让双方都抬起枪管，侧拍发现回收员开火时枪口朝上。现由守卫收枪并停火，回收员将枪托经肩外侧收回，握把仍带动手腕。两人错开之后，守卫转身重新抬枪。早期亮焰比枪口多停了一帧，现在 24 毫秒的亮芯跟随枪管，烟留在世界坐标里。

进一步检查发现低姿与转身时枪托会埋进护甲，左前臂会穿进胸挂。为两侧肩膀留出转角，抬肘后让枪托走弧线，锁骨带动肩部最多移动 32 毫米。换弹和倒下时把武器留在前袋外侧。调整后重新生成 193 帧 Blender 时间轴，基础几何未改。

[分件检查](../../scripts/check-clearance.mjs) 读取实际 GLB，用层次包围盒筛选相交候选，再检查双向三角面边线。默认按玩家视距选层，`--near` 按侧拍视距选层。种子 92 两人冲刺的两种输入分别在 24、30、60 Hz 重放。中心相距 3 米内逐件比对两个人物。整个转身段还核对前臂、枪体、枪机、弹匣和手套与自身头部、护甲、背囊、腰带和大腿。另有种子 1 的退守绕箱路线和两种角色各 236 帧的持枪、受击、换弹与倒地序列。验证限于这些采样姿势和部件，不能排除任意姿态的软衣叠压或两帧之间的接触。

第三轮对比两条错身路线、两种观察距离、两档画质与三种更新频率。24 组内上述部件未测出三角面相交。对绕箱增援连续检查 560 步，其中接近首箱的 140 帧均未见鞋、腿或装备穿过闭盖。另用对应视距选层拍摄[开火路线](../../docs/media/passing.mp4)，从第 40 到 99 步连续观察。第 62 步玩家开火，第 63 步枪口已无上一帧亮焰。第 89 和 94 步守卫转身后反击。可在项目根目录用下列命令复核侧拍。每段 60 帧，30 fps。

```bash
out=$(mktemp -d)
EVIDENCE_DIR="$out" node scripts/verify-scene.mjs --combat --turn --passing-shot
for mode in full low; do
  ffmpeg -framerate 30 -start_number 40 -i "$out/$mode-turn-%02d.png" -frames:v 60 -vcodec libx264 -pix_fmt yuv420p -preset fast -crf 14 -movflags +faststart "$out/$mode.mp4"
done
```

### 低帧率停步与换弹

一次实战截图中，增援停下时旧落点仍在 1.24 米外，单腿被拉到原长的 1.778 倍。扩展到后退路线后，最差一次接近两倍。现在每只脚各自检查与髋部的距离。位置发生变化或绘制间隔超过 80 毫秒，且角色已经静止时，超出触及范围的脚会在当前站位重新落地。普通行走继续锁定接地脚。两条路线各 561 次模拟，用 12 种采样间隔和所有起始余数检查三层模型。另外增加了 1 条慢帧复现序列和 128 条不等间隔序列，包含位置不变但步态从移动变成站定的情况。70,062 个姿态中腿长倍率最大约为 1.026。另看守卫停止前、中、后三次采样的画面。极慢设备仍会跳过部分动作。

第一人称卸下弹匣时，左手带着它离开画面下缘，随后从另一侧带回有两条色带的备用弹匣。两者共用网格，分别控制显示。连续两次换弹只在手与弹匣都低于画面时各交换一次。场外检视和第三人称使用单匣动作。倒地时身体压向背包，长枪随双手转向胸前。躯干与地面接触由动画近似，未做布料或全身刚体模拟。

三层模型分别以 24 和 60 Hz 复算接近、带转弯的巡逻和冲刺。18 组中相邻两帧足底同时距地 1 厘米内时，鞋枢轴水平漂移均小于 0.00001 米。另检查枪口和手脚关节、每档 25 条开镜通视射线、倒地最低点和地面支撑。贴地判据只约束连续着地的帧，仍需观察落脚前后、转向和碰撞。可用下列命令另存复核样本。

```bash
out=$(mktemp -d)
OPTIONS='?rig&guard' EVIDENCE_DIR="$out/guard" node scripts/verify-actors.mjs
OPTIONS='?rig' EVIDENCE_DIR="$out/human" node scripts/verify-actors.mjs
OPTIONS='?bare' EVIDENCE_DIR="$out/rifle" node scripts/verify-actors.mjs
OPTIONS='?view&guard' EVIDENCE_DIR="$out/detail" node scripts/verify-actors.mjs
OPTIONS='?view&guard&low' EVIDENCE_DIR="$out/light" node scripts/verify-actors.mjs
OPTIONS='width=768&fps=24' EVIDENCE_DIR="$out/frames" node scripts/render-motion.mjs
ffmpeg -framerate 24 -i "$out/frames/%05d.jpg" -vcodec libx264 -pix_fmt yuv420p -preset fast -crf 16 -movflags +faststart "$out/detail.mp4"
```

Linux 无头 Mesa 可加 `TIDAL_MESA=1`。节能档把 OPTIONS 改为 `width=640&fps=24&low`。可指定 CHROMIUM_PATH。对局的验收还需真实按键、触控模拟、同步、切换距离与重新部署。
