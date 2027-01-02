# 封锁港的天气和岸线

玩家从雨后码头上岸。港口接近收工，海峡尽头透出一小片金色阳光。潮湿的路面照见低空和货柜暗面。守卫的面罩和枪的棱角吃到同一束光。石岸、缆绳、引航艇和起重机交代尺度，近处以瞄点与命中信息为先。光照和改变材质的装饰不改变掩体、箱盖和子弹命中几何。没有引入可命中的树木、人员、船舶或载具。

本轮参考来自玩家要求的真实环境与[首页原画](../port.png)。只对照以下原始摄影观察，图片不打进游戏。

- [温哥华港](https://en.wikipedia.org/wiki/Port_of_Vancouver)、[塔科马港](https://en.wikipedia.org/wiki/Port_of_Tacoma)、[集装箱起重机](https://en.wikipedia.org/wiki/Container_crane)中的岸线层次、雾里山脊的低反差、桁架与缆索和下部作业平台。
- [引航艇](https://en.wikipedia.org/wiki/Pilot_boat)中的维多利亚港、芬兰马尔亚涅米和瑞典兰德索特照片。湿船壳的光泽、随浪打碎的反光、橡胶防撞胎与桅杆设备。港内低速系泊，只给船边和岸线小浪，不做高速尾迹。
- [货柜](https://en.wikipedia.org/wiki/Intermodal_container)中的两层长箱、角件、封签和铝制铭牌。颜色大面完整，磨损集中在受力点、水线和槽边。编号在货柜之间有区别。
- [曙暮光线](https://en.wikipedia.org/wiki/Crepuscular_rays)中的新西兰哈威亚湖和[层积云](https://en.wikipedia.org/wiki/Stratocumulus_cloud)的云底阴影与暖边。另对照[海岸警卫队](https://en.wikipedia.org/wiki/United_States_Coast_Guard)近景和[防护头盔](https://en.wikipedia.org/wiki/Ballistic_helmet)中护目、肩袖、头戴设备的材料区别。
- [龙门起重机](https://en.wikipedia.org/wiki/Gantry_crane)和[集装箱吊具](https://en.wikipedia.org/wiki/Spreader_%28container%29)用于对照主梁、拉索、移动小车和吊点各自受力的方向。[码头](https://en.wikipedia.org/wiki/Quay)和[系泊](https://en.wikipedia.org/wiki/Mooring)用于检查绳索的两个固定点、绳垂和护舷位置。
- [灯塔](https://en.wikipedia.org/wiki/Lighthouse)中的 Les Éclaireurs 照片、[Fastnet Rock](https://en.wikipedia.org/wiki/Fastnet_Rock) 和[礁岛](https://en.wikipedia.org/wiki/Skerry)用于比较塔身在海雾里的明度、砌缝方向、礁石层面和潮湿线。
- [混凝土隔离墩](https://en.wikipedia.org/wiki/Jersey_barrier)、[预制挡墙](https://en.wikipedia.org/wiki/Bremer_wall)、[伸缩缝](https://en.wikipedia.org/wiki/Expansion_joint)、[路面标记](https://en.wikipedia.org/wiki/Road_surface_marking)、[雨水口](https://en.wikipedia.org/wiki/Storm_drain)和[积水路面](https://en.wikipedia.org/wiki/Aquaplaning)用于分开处理水泥、湿沥青、漆面和积水的反光。
- [运输箱](https://en.wikipedia.org/wiki/Transit_case)、[器材箱](https://en.wikipedia.org/wiki/Flight_case)和[防护箱](https://en.wikipedia.org/wiki/Pelican_Products)用于对照锁扣高度、外部加劲筋、挂签和内部衬垫。

## 观察约定

以换防版 v3j 实机图为初稿。生产在隔离副本内进行，先在上岸主路、北端引航艇、货柜一侧试做，反向、南岸和近角处复验。每米一个场景单位。主视角 70°，望远用瞄具实际视野，越肩和手持武器都在正常曝光复查。近看 2–5 米、中景约 17 米和远景超过 30 米。取景检查包括 960×540、窄屏和放大的原始像素。禁止验收图单独加色调或光效。

| 编号 | 应当能看到 | 退回条件 |
|---|---|---|
| H1 | 天空、远山和建筑有前后层次，冷暖光向统一，亮处仍读得清轮廓。昼夜和天气在三分钟任务内保持一致 | 云像重复图案，山峰列队，转头出现接缝，天空随相机平移，光源位置对不上 |
| H2 | 反光随观察角度变化，浪的速度和尺度与艇身一致。海面、艇底、石岸和码头有交界 | 静止的水纹，油亮镜面，船浮空、穿岸、横移漂出航道，关卡两端互相穿帮 |
| H3 | 波纹板、锁杆、箱角、编号、涂漆、水迹和地面能区分材质与新旧。磨损跟着几何位置 | 大面积均匀污斑、标签悬浮，复制的同一箱号、靠近看几何抖动或出现可见透光裂缝 |
| H4 | 守卫、武器与背景的方向光、遮蔽和反射相互呼应。开火能分清弹着和来袭方向 | 黑位吃掉动作、反光闪烁、过曝妨碍瞄准、切档影响规则和视线 |

沿用 60 次环境绘制调用的已有检查和单文件离线使用。新增大气数据以压缩后 600 KiB 为规划目标，启用前回看构建与实际帧时间。模型预算仍由[装备约定](../rig/shift.md)管理。对新旧版本使用相同相机、种子和操控轨迹，保留首轮不合格画面，材质与动作交独立审阅后复验实战与双端。

## 还原环境

`bank.cpp` 对三维密度场采样。相同的太阳位置决定云层的透光、雾中暖色和港区光照。每个方向采样四次，烘焙 4096 × 1152 天空贴图。游戏在 `src/weather.js` 中按观察方向取样，水面用独立的反射相机。三分钟内云层固定，海浪、缆绳、船体和镜面反光随时间和观察角变化。

`src/bank.webp` 为 137,252 字节。常规构建直接使用该文件。修改天空时在项目根目录运行以下命令，工作目录保持不变。复核所用环境为 Linux x86-64、GCC 14.2 与 libwebp 1.5.0。只分配一条线程时，本次重建约 29 分钟。

```sh
out=$(mktemp -d)
OMP_NUM_THREADS=1 bash artwork/weather/bake.sh "$out/bank.webp"
cmp "$out/bank.webp" src/bank.webp
node --test tests/harbor.test.js
OPTIONS='harbor&width=960&fps=24' EVIDENCE_DIR="$out/shore" node scripts/render-motion.mjs
```

最后一条命令需要项目的 npm 依赖和 Chromium。16 秒分为八个连续的双秒镜头，依次检查中路、箱门、开盖、艇身、系缆、反向岸桥、灯塔与隔离墩。镜头切换时不做补帧。参与渲染的关卡、材质和交互时间与项目共用。

### 实时材质与光照

先看交互距离下能认出的材料，再看特写。用已有取样器固定机位开盖，随后让箱子保持关闭并绕行，最后换到逆光的紫封箱。以下命令分别输出三个短样本，使用相同的箱体和开盖时钟。

```sh
out=$(mktemp -d)
for shot in fixed orbit seal; do
  OPTIONS="harbor&case=$shot&width=960&fps=24&samples=96,109,110,111,112,113,114,115,119,131,143" \
    EVIDENCE_DIR="$out/$shot" node scripts/render-motion.mjs
done
node --test tests/lighting.test.js tests/finish.test.js
```

看橡胶带会不会闪出孤立白点，黄铜扣转过光源时能否保留底色，织带和内衬是否误吃硬壳的磨损。印字随箱盖，反射随视线。实战补看 `deck` 的 44、79–81、113–115 帧和 `lookout` 的 30 帧。确认近景高光没有盖住来袭、远哨、准星或出口。更多判断见[场景与材质](../../docs/13-decisions.md#场景与材质)。

**制作。** `bank.cpp` 以相同种子输出未限幅的线性天光。[环境卷积](probe.js)从港内观察点拍空场，对半浮点立方体做 PMREM 过滤，按 RGB9_E5 打包。[漆面](coating.mjs)的高度来自橘皮、磨穿、粉尘和同向拖痕。按高度差生成 BC5 双通道法线和各级 mip，按八个方向的遮挡生成 AO。线性 RGBA 分别装遮蔽、粗糙度、露底和底色明度。原有商标和印字图集按 sRGB 解码。模型、云层和漆面都来自项目原作。

**使用。** [运行时](../../src/finish.js)共享解包字节，每个视图独立持有纹理。无 RGTC 时从同一 BC5 数据恢复 RG8。普通硬件全细节路径使用环境照明，检视台保留自己的灯和 ACES。实战按材质处理高光和暗部，HUD 和准星独立。静态云层只烘焙亮部泛光，空气散射沿视线采样 3D 遮挡场。遮挡来自固定掩体，人物和开盖的动态投影走原来的阴影通道。没有逐帧重算天空、动态光柱或全屏泛光。节能、软件与兼容路径沿用原材质。下载失败、取消或包版本不匹配不妨碍进场。

**复核首帧。** 完整路径在六组模型解码后，同时请求天空与材质，沿用各自 750 毫秒的等待上限。正常对局可回退。复核时用 `tests/combat.html` 通过同一个 `createView` 取画，完整路径缺少任一资源就会中止取样。冷启动查看构建包时，核对画面的云层、箱扣和实际纹理绑定。HTTP 200 仍可能遇到超时或解码失败。软件与节能档保留原先的天光加载顺序。

**重建。** 常规构建直接使用 `src/quay.bin`。改云层、码头布局、太阳、环境探针或漆层生成时，在项目根目录用上述编译环境、已锁定的 npm 依赖和 Chromium 按需重建。保留中间文件便于单独重做漆层。不同驱动的半浮点卷积结果可能有微小差异，换平台时复核光向与实际帧。打包布局改变时同步更新 `coating.mjs` 和 `src/finish.js` 的版本。

```sh
out=$(mktemp -d)
g++ -std=c++17 -O3 -ffp-contract=off -fno-math-errno -fopenmp \
  artwork/weather/bank.cpp -l:libwebp.so.7 -o "$out/bank"
OMP_NUM_THREADS=3 "$out/bank" 512 4 3 "$out/sky.rgb" --linear
node artwork/weather/filter.mjs "$out/sky.rgb" "$out/port.rgb9"
node artwork/weather/coating.mjs "$out/port.rgb9" "$out/sky.rgb" "$out/quay.bin"
cmp src/quay.bin "$out/quay.bin"
```

### 24 秒的环境复核

最后四个镜头从桥桩下方看斜拉索、从马路尽头看两排索的间隔，再从东岸看岸桥结构和水里的倒影。以 24 帧每秒输出，12 个镜头共 576 张画面。单独的声音通道重放游戏本身的海浪和物资箱声音，整条轨道保持连续。水声的距离与方向按镜头位置和水平朝向计算，在第 4.58 秒开启箱锁。观察机位没有脚步、对白或交火。

```sh
OPTIONS='harbor&width=1600&fps=24&to=24' EVIDENCE_DIR="$out/pier" node scripts/render-motion.mjs
OPTIONS='harbor&bed&fps=24&to=24' EVIDENCE_DIR="$out/pier" node scripts/render-motion.mjs
ffmpeg -framerate 24 -i "$out/pier/%05d.jpg" -i "$out/pier/sound.wav" \
  -vf 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=accurate_rnd+bicubic,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709' \
  -c:v libx264 -preset medium -crf 15 -g 48 -af 'volume=9dB,afade=t=out:st=23.70:d=0.30' \
  -c:a aac -b:a 192k -movflags +faststart "$out/Tidal-Lock-harbor.mp4"
```

短片整体提高 9 dB，结尾淡出 300 毫秒。游戏中的音量不变。计算较慢时可把第一步拆为多次，分别添加 `&from=0&to=8`、`&from=8&to=16`、`&from=16&to=24`，替换原有的 `&to=24`。同目录下的文件名按绝对帧号延续。每次保存完再启动下一次，不要重叠写入同一段。

### 持续观察光照

要复核时间变化，在同一机位把三分钟全部取完。使用固定相机，注视领港艇和右岸，按 200 毫秒间隔输出第 0 至 900 帧，含最后一帧。注意艇身和轮胎的起伏、缆绳是否牵住船体、海面反光是否连续，再看远山和云下的明暗。固定视角检查不代替移动时的闪烁检查。

```sh
OPTIONS='harbor&watch=1&fps=5&width=960&to=180.1' EVIDENCE_DIR="$out/watch" node scripts/render-motion.mjs
```

## 结算时的港区

[结算背景](../../public/mooring.webp) 取自同一张地图的第 451 帧。前景为蓝色货柜，右侧为红白灯塔。结束对局时先释放三维场景再展示带出物资，避免在成绩背后残留旧生命或误导性搜索指令。下面用项目的观察机位重新取景，光栅器和显卡驱动可能带来像素差异。

```sh
OPTIONS='harbor=1&width=1920&fps=24&to=24&samples=451' EVIDENCE_DIR="$out/receipt" node scripts/render-motion.mjs
cwebp -q 89 "$out/receipt/00451.jpg" -o "$out/mooring.webp"
```
