# 风过旧石门

午后，云影沿旧路退去。先在铺石上停一会儿，看第一阵风越过草坡，再沿右上方的残门往里走。

[本地启动](#启动) · [原生 4K 壁纸](gallery/windward-4k.png) · [46 秒影片](gallery/windward.mp4) · [Blender 工程](art/Windward.blend)

![网页首帧，少年站在断续的旧路上，门楣迎着阳光](gallery/first-frame.png)

## 操作

| 输入 | 效果 |
| --- | --- |
| WASD 或方向键 | 按画面方向行走，可斜向移动 |
| 按住 Shift | 奔跑 |
| 空格 | 跳跃，可越过低石 |
| 鼠标滚轮 | 平滑拉近或拉远，范围约为 0.75 至 2.65 倍 |
| F11 | 桌面 Chrome 切换全屏 |
| 刷新页面 | 回到开场构图和初始位置 |

默认机位固定。走近画面边缘后相机会跟随。接近遗迹时拉近，取景会给门楣上方留白。石头挡住人物时，石面会出现淡淡的披风和人物轮廓。靠近花丛会惊起蝴蝶，踩过的草会逐渐弹起。

## 启动

使用支持硬件加速 WebGL 2 的桌面浏览器。制作环境为 Node.js 22.15.0、npm 10.9.2、Three.js 0.187.0、Vite 8.4.2。只有演示影片使用 [Git LFS](https://git-lfs.com/)，运行场景只需普通 Git 文件。已有本地项目时，从项目根目录执行最后两行即可。

```powershell
git clone https://github.com/xinn987/windward-plain.git
Set-Location -LiteralPath 'windward-plain'
npm ci
npm run dev
```

开发服务默认使用 [127.0.0.1:5173](http://127.0.0.1:5173/)。若 npm 的默认缓存出现 EPERM，可在当前 PowerShell 会话执行 `$env:npm_config_cache = Join-Path $env:TEMP 'npm-cache'` 后重试。

生产构建与本机预览使用以下命令。启动后打开 [127.0.0.1:4173](http://127.0.0.1:4173/)。如果克隆时跳过了影片下载，可以在安装 Git LFS 后执行 `git lfs pull`。

```powershell
npm run build
npm run preview -- --port 4173 --strictPort
```

通过 HTTP 打开项目。网页只使用 `dist` 内的 JavaScript 和三个本地 GLB。截图和影片保存在 `gallery` 供查看，运行时无需加载这些文件。没有公网发布，也没有外部素材服务。

## 构图和光影

| 41° 正交 | 长焦透视 |
| --- | --- |
| [![正交灰模](gallery/studies/ortho.png)](gallery/studies/ortho.png) | [![长焦灰模](gallery/studies/tele.png)](gallery/studies/tele.png) |

[初稿正交](gallery/studies/early-ortho.png)和[初稿长焦](gallery/studies/early-tele.png)的门楣都太贴近画面上沿。第二轮拉开了上方空间。缩到 320 像素后，正交版的门洞、断楣和通向它的旧路更清楚。最终保留这个角度，靠坡脊、云影和远处渐淡的冷色拉开纵深。高清渲染能保留成片的草浪与细草尖，未制作可选的像素版。

| 迎光 · 1.89 秒 | 云下 · 22.12 秒 | 再次见光 · 39.64 秒 |
| --- | --- | --- |
| [![迎光](gallery/sunlit-grass-320.png)](gallery/sunlit-grass.png) | [![云下](gallery/passing-cloud-320.png)](gallery/passing-cloud.png) | [![再见阳光](gallery/returning-light-320.png)](gallery/returning-light.png) |

以上三张来自同一页面、同一固定机位的连续运行。观察持续 40.04 秒。门楣同一块 40 × 28 像素区域的平均亮度按 RGB 加权，依次为 241.1、169.0、241.1，量程为 0 至 255。云下仍保有青绿色环境光，地面投影随直射光减弱。其他实拍可看[临时偏转 23°](gallery/parallax.png)、[旅人近景](gallery/wayfarer.png)、[跳跃](gallery/journey/leap.png)、[门洞](gallery/journey/close.png)、[门后](gallery/journey/behind.png)与[远坡](gallery/journey/follow.png)。

## 工程结构

| 文件 | 用途 |
| --- | --- |
| `art/Windward.blend` | `Windward_Production` 场景中的 19 块遗迹构件、刻纹和裂口。`03 \| Stone samples` 收藏包含 7 种路石和 9 种碎石，默认隐藏。`02 \| Wayfarer` 场景包含旅人、18 根骨骼和 Idle、Walk、Run、Jump 动作 |
| `public/models/` | `gate.glb`、`stones.glb`、`traveler.glb`，包含几何、顶点色及角色蒙皮与动画 |
| `src/main.ts`、`src/view.ts` | 画布、WebGL 2 渲染顺序、构图、滚轮缩放和跟随 |
| `src/land.ts`、`src/field.ts`、`src/ruins.ts` | 真实坡面、石材布置、草根避让、滑墙与石面落脚高度 |
| `src/grass.ts`、`src/flora.ts`、`src/airborne.ts` | 分块实例草、花穗、蕨、藤、蝴蝶和飘过的草籽 |
| `src/sun.ts`、`src/shaders/` | 日照方向、静态石材和动态人物及植被深度图、分档光照、世界空间云影、风与手绘色块 |
| `src/avatar.ts`、`src/visibility.ts` | 键盘、跑跳、步频、骨骼风摆、压草和石后剪影 |
| `tools/`、`gallery/measurements.json` | 本机验收脚本与测量原始记录 |

完整草原的最终光照和动画由网页端生成。Blender 负责可编辑的石材与角色源资产，在其中查看时可切换顶部的场景选择器。需要重建时，建议在新的临时目录里生成，避免覆盖自己修改过的资产。下面的命令从项目根目录运行，只在新目录写入重建结果。

```powershell
$blender = 'E:\Program Files\Blender\blender.exe'
$testRoot = Join-Path $env:TEMP ('windward-' + [guid]::NewGuid().ToString('N'))
$art = New-Item -ItemType Directory -Path (Join-Path $testRoot 'art') -Force
Copy-Item -LiteralPath 'art\build_ruins.py','art\build_traveler.py' -Destination $art.FullName
& $blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python "$art\build_ruins.py"
if ($LASTEXITCODE -ne 0) { throw '遗迹重建失败' }
& $blender --background --factory-startup --disable-autoexec "$art\Windward.blend" --python-exit-code 1 --python "$art\build_traveler.py"
if ($LASTEXITCODE -ne 0) { throw '旅人重建失败' }
Get-ChildItem -LiteralPath $testRoot -Recurse -File
```

Blender 5.2.1 LTS 已在独立后台进程中验证上述重建顺序。三份 GLB 的几何和动画二进制数据与交付版一致。分两次生成时，前两份 GLB 的场景清单少一个空的旅人场景，文件哈希会有差别。

## 实测与复查

本机为 Windows 11、i5-13600KF、RTX 4070 Ti、无头 Chrome 159.0.8154.58、ANGLE D3D11、WebGL 2，DPR 为 1，开启抗锯齿。生产预览预热后，对正常运行的 requestAnimationFrame 计时。截图编码和影片采样均在计时段以外。

| 画布 | 样本时长 | 帧数 | 平均 FPS | 帧间隔 P95 | 超过 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1920 × 1080 | 15.019 秒 | 2402 | 159.93 | 6.3 ms | 0 |
| [1366 × 768](gallery/laptop.png) | 8.514 秒 | 1362 | 159.96 | 6.3 ms | 0 |

两档均成功载入三份 GLB，控制台错误、资源错误和 WebGL 错误均为 0。固定镜头约 59 次绘制。以上是该机器在无头浏览器中的帧调度实测，桌面显示还受刷新率、分辨率和系统负载影响。

启动正式预览后，可在另一终端运行以下脚本。默认寻找本机 Chrome，其他安装位置用环境变量 `CHROME_PATH` 指定。复测结果写入 `.review`，以便保留首版记录。

```powershell
npm run verify -- http://127.0.0.1:4173 .review/verify
npm run journey -- http://127.0.0.1:4173 .review/journey
node tools/framing.mjs http://127.0.0.1:4173 .review/gate 1280x720 gate
node tools/framing.mjs http://127.0.0.1:4173 .review/outer 1366x768 travel
```

影片为无声 H.264，1920 × 1080，30 FPS，前约 36 秒观察固定画面，之后用键盘和滚轮事件演示走、跑、跳与接近石门。采样时以 1/30 秒推进同一套渲染逻辑，逐帧从 Chrome 取 PNG 送入编码器，无插帧。重录需要 Python 和 PyAV，制作机使用 Python 3.13 与 av 16.0.1。可用 `npm run film -- http://127.0.0.1:4173 .review/windward.mp4` 重录。

## 范围

为桌面横屏、键鼠和 16:9 主画幅设计。可走区域约为 38 × 38 米，草坡继续伸出可走区域。极近观察陡坡与石缘时，脚底或衣摆仍可能有轻微穿插。披风由骨骼动画叠加风摆驱动，未进行完整的布料物理模拟。
