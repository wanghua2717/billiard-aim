# 台球实时瞄准线 · 验证版 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 手机 A 固定拍真实球台、实时识别球与球杆并计算瞄准线，经 WebRTC 直连把俯视图和线路实时推给手机 B。

**Architecture:** 纯静态网页（Vite 打包，GitHub Pages 托管，Service Worker 离线缓存）。`geometry` 是不依赖 OpenCV 的纯函数（线路、相机位姿），`vision` 用 OpenCV.js 做识别，`tracking` 做帧间平滑和出杆状态，`link` 做二维码配对和 DataChannel，`app` 组装拍摄端和观看端界面。

**Tech Stack:** Vite 6、Vitest 3、`@techstark/opencv-js`、`qrcode`（生成）、`jsqr`（解码兜底）、`vite-plugin-pwa`、原生 ES Modules（JS + JSDoc 类型）。

**Spec:** `docs/superpowers/specs/2026-12-17-billiard-aim-line-design.md`

## Global Constraints

- 界面文案用中文；代码标识符英文。
- 单位：台面坐标一律 mm，原点台面左上角，x 沿长边。台面 2540 × 1270，球径 57.15，R = 28.575。
- 袋口开口宽：角袋 85、中袋 90（常量，可调）。
- 俯视图：4 mm/px，台面外扩 300 mm，像素坐标 → mm：`mm = px * 4 - 300`。
- 摄像头帧先缩到宽 640 px 再处理。
- 不使用任何服务器（含 STUN/TURN、信令服务）；`RTCPeerConnection` 的 `iceServers: []`。
- 验收：处理帧率 ≥ 15 fps；球杆静止时 1 秒窗口角度标准差 ≤ 1°。
- 测试分两轮（全局规范）：第 1 轮 Vitest 全部 Mock / 合成数据，全绿后才进第 2 轮；第 2 轮为用户真机实测（本项目无数据库和远程接口）。
- 每个 commit 信息结尾加 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。

## Review Focus

1. **手机转屏导致视频分辨率变化**：已有校准失效，应提示「画面尺寸变化，请重新识别球桌」而不是画出错位的线 → Task 8 `needsRecalibration` 测试。
2. **母球不在台面上（进袋、被手挡住）**：不画线、显示「未检测到母球」，不能报错或沿用陈旧位置太久 → Task 7 跟踪器测试（丢失 N 帧后 `cueId` 置空）。
3. **贴库球、两球紧贴**：射线起点即在碰撞边界上（t≈0），不能返回空线或 NaN → Task 3 测试。
4. **观看端断线 / 切到后台**：拍摄端照常工作；观看端显示「已断开」并可重新配对 → Task 2 `PeerLink` 测试（模拟 `onclose`）。
5. **球杆线段在母球另一侧（手臂、手架误检）**：方向符号必须由「远离母球的一端指向母球」决定，且延长线距母球中心 > R 的线段被丢弃 → Task 6 测试。

---

## 文件结构

```
index.html                 角色选择入口（拍摄端 / 观看端）
camera.html / viewer.html  两个端的页面
src/geometry/table.js      台面常量、袋口、pocketAt
src/geometry/trace.js      线路计算
src/geometry/pose.js       单应、焦距、位姿、z=R 平面映射、球杆方向
src/vision/cv.js           OpenCV 加载
src/vision/tableDetect.js  桌角自动识别
src/vision/balls.js        球识别、母球判定
src/vision/cue.js          球杆线段识别
src/tracking/tracker.js    球跟踪、角度平滑、出杆状态机
src/link/sdp.js            SDP 精简 / 还原
src/link/peer.js           PeerLink：配对与收发
src/link/protocol.js       消息格式
src/app/render.js          俯视图绘制、画面叠加绘制
src/app/camera-main.js     拍摄端主循环与界面
src/app/viewer-main.js     观看端界面
src/app/calib.js           校准状态、needsRecalibration
test/**                    与 src 同构
```

---

### Task 1: 工程骨架与部署

**Files:**
- Create: `package.json`、`vite.config.js`、`index.html`、`camera.html`、`viewer.html`、`.gitignore`、`.github/workflows/pages.yml`、`test/smoke.test.js`

**Interfaces:**
- Produces: `npm test`（vitest run）、`npm run dev`、`npm run build` → `dist/`；多页入口 `index.html` / `camera.html` / `viewer.html`。

- [ ] **Step 1:** `git init`，写 `.gitignore`（`node_modules`、`dist`）。
- [ ] **Step 2:** `npm i -D vite vitest vite-plugin-pwa`；`npm i @techstark/opencv-js qrcode jsqr`。
- [ ] **Step 3:** `vite.config.js`：`base: './'`（兼容 Pages 子路径）；`build.rollupOptions.input` 三个页面；`VitePWA({ registerType: 'autoUpdate', workbox: { maximumFileSizeToCacheInBytes: 20 * 1024 * 1024, globPatterns: ['**/*.{js,css,html,wasm}'] } })`。
- [ ] **Step 4:** 三个页面各放一个标题；`index.html` 两个按钮跳转。写 `test/smoke.test.js`：`expect(1).toBe(1)`。
- [ ] **Step 5:** 运行 `npm test` 与 `npm run build`。Expected：测试 PASS，`dist/` 含三个 html 与 `sw.js`。
- [ ] **Step 6:** `pages.yml`：push 到 `main` 时 `npm ci && npm run build`，用 `actions/upload-pages-artifact` + `actions/deploy-pages` 发布 `dist`。
- [ ] **Step 7:** Commit `chore: scaffold vite project with pages deploy`。

> 推送与开通 Pages 需要用户先完成 GitHub 登录（见交付说明），未登录时本任务只做到本地 commit。

---

### Task 2: 双向扫码配对与直连（先行验证）

**Files:**
- Create: `src/link/sdp.js`、`src/link/peer.js`、`src/link/protocol.js`、`src/link/qr.js`
- Test: `test/link/sdp.test.js`、`test/link/peer.test.js`、`test/link/protocol.test.js`
- Modify: `camera.html`、`viewer.html`（临时配对测试界面：显示码 / 扫码 / 互发文本）

**Interfaces:**
- Produces:
  - `minifySdp(sdp: string): string` / `expandSdp(min: string, type: 'offer'|'answer'): string`
  - `class PeerLink { static async host(): {link, offerCode}; static async guest(offerCode): {link, answerCode}; async acceptAnswer(answerCode); send(msg: object); onMessage(cb); onState(cb: (s:'connecting'|'open'|'closed')=>void); close() }`
  - `encodeFrame(state: FrameMsg): string` / `decodeMsg(text: string): FrameMsg|ControlMsg`
  - `FrameMsg = {t:'frame', balls:{id,x,y}[], cueId:number|null, segments:{kind:'cue'|'object'|'cueAfter', pts:{x,y}[]}[], potted:boolean, state:'aim'|'moving'|'noCue'|'noCueBall'}`
  - `ControlMsg = {t:'manualDir', dir:{x,y}|null} | {t:'pickCue', x:number, y:number}`
  - `renderQr(canvas, text)`；`scanQr(video): Promise<string>`（优先 `BarcodeDetector`，否则 `jsQR` 逐帧解码）

- [ ] **Step 1: 写失败测试** `sdp.test.js`：用一段真实 Chrome offer SDP（含 `a=ice-ufrag`、`a=ice-pwd`、`a=fingerprint:sha-256`、`a=setup`、两个 host candidate，其中一个 `.local`）作为夹具：
  - `minifySdp(x).length < 300`
  - `expandSdp(minifySdp(x),'offer')` 中 ufrag/pwd/fingerprint/candidate 与原文一致，且含 `m=application` 与 `a=sctp-port`
  - 只保留 udp 候选
- [ ] **Step 2:** `npx vitest run test/link` Expected: FAIL（模块不存在）。
- [ ] **Step 3: 实现 `sdp.js`**。精简格式：`ufrag|pwd|fingerprintHex(去冒号)|setup|cand1;cand2`，候选写成 `ip,port`；`expandSdp` 按固定 DataChannel SDP 模板还原（`m=application 9 UDP/DTLS/SCTP webrtc-datachannel`、`a=mid:0`、`a=sctp-port:5000`）。
- [ ] **Step 4: 写失败测试** `peer.test.js`：注入 Mock `RTCPeerConnection`（`globalThis.RTCPeerConnection = MockPC`），断言：
  - `host()` 用 `iceServers: []` 构造，等 `icegatheringstatechange` 为 `complete` 后才产出 `offerCode`
  - DataChannel `onclose` 触发 `onState('closed')`（Review Focus 4）
  - `send` 在通道未 open 时丢弃不抛错
- [ ] **Step 5: 实现 `peer.js` 与 `protocol.js`**，跑 `npx vitest run test/link` Expected: PASS。`protocol.test.js` 断言 encode/decode 往返一致、未知 `t` 返回 `null`。
- [ ] **Step 6:** 临时配对界面：拍摄端「生成邀请码」→ 显示码 → 「扫描回执」；观看端「扫描邀请」→ 显示回执码；连接后两端各有输入框互发文本。
- [ ] **Step 7:** Commit `feat(link): qr pairing and datachannel`；推送部署。
- [ ] **Step 8: 用户真机门槛（必须通过才继续 Task 3 之后的界面集成）**：热点方式下两台手机配对并互发消息。失败时记录浏览器、机型、候选地址类型（`.local` 还是 IP），回到设计讨论。

---

### Task 3: 线路计算

**Files:**
- Create: `src/geometry/table.js`、`src/geometry/trace.js`
- Test: `test/geometry/trace.test.js`

**Interfaces:**
- Produces:
  - `TABLE = {W:2540, H:1270, R:28.575, pockets:{x,y,mouth}[6]}`（顺序：左上、上中、右上、右下、下中、左下）
  - `pocketAt(p:{x,y}, side:'top'|'bottom'|'left'|'right', table): number`（命中返回袋口下标，否则 -1）。判定：角袋沿相邻两条库各 `mouth/√2` 内；中袋 `|x − W/2| < mouth/2`。
  - `traceShot({cue:{x,y}, dir:{x,y}, balls:{id,x,y}[], table}): {segments, hitBallId:number|null, ghost:{x,y}|null, potted:{ballId:number|null, pocket:number}|null}`，`segments` 同 `FrameMsg.segments`。

- [ ] **Step 1: 写失败测试**（数值用 `toBeCloseTo(v, 1)`）：
  - `straight_hit`：母球 (500,635)、方向 (1,0)、球 A (1000,635) → `hitBallId=A`，`ghost.x = 1000 − 57.15`，目标球方向 (1,0)，母球正面撞击后无 `cueAfter` 段
  - `cut_90_rule`：目标球偏离射线 20 mm → `cueAfter` 方向与目标球方向点积 ≈ 0
  - `bank_one_cushion`：母球 (500,300) 朝 (1,−1)，无球 → 在 y=R 反射一次，第二段方向 (1,1)，且不再反射
  - `pot_corner`：母球 (300,300) 朝 (−1,−1) → `potted.pocket = 0`，`potted.ballId = null`（母球落袋）
  - `object_bank_pot`：目标球一库后进中袋 → `potted.pocket = 1`
  - `frozen_to_cushion`（Review Focus 3）：母球 y = R，方向 (1,0.0001) → 返回非空线段、无 NaN
  - `touching_balls`（Review Focus 3）：母球与球 A 中心距 = 2R，方向指向 A → `hitBallId = A`，`ghost` 等于母球位置
  - `miss_all`：方向 (0,0) → `segments=[]`
- [ ] **Step 2:** 运行 Expected: FAIL。
- [ ] **Step 3: 实现**。事件求解：撞球解 `|p + t·d − b| = 2R` 取最小 `t ≥ −1e−6`；撞库在 `[R, W−R]×[R, H−R]` 矩形求出射；撞库点若 `pocketAt ≥ 0` 则终止并记进袋。每条路径最多反射一次。
- [ ] **Step 4:** 运行 Expected: PASS。
- [ ] **Step 5:** Commit `feat(geometry): shot tracing with one-cushion bank`。

---

### Task 4: 相机位姿与斜拍补偿

**Files:**
- Create: `src/geometry/pose.js`
- Test: `test/geometry/pose.test.js`

**Interfaces:**
- Produces（矩阵用长度 9 的行主序数组）：
  - `homography(src:{x,y}[4], dst:{x,y}[4]): number[9]`（DLT）；`applyH(H, p): {x,y}`；`invertH(H)`
  - `assignWorldCorners(img:{x,y}[4], cx, cy): {world:{x,y}[4], f:number}`：img 已按顺时针排序，尝试「0→1 为长边」「0→1 为短边」两种对应，取位姿正交误差更小者
  - `estimateFocal(Hw2i, cx, cy): number`（主点在中心、方形像素，由 r1⊥r2、|r1|=|r2| 求 f）
  - `poseFromH(Hw2i, f, cx, cy): {R:number[9], t:number[3]}`（世界 z 轴朝向相机）
  - `planeH(pose, f, cx, cy, z): number[9]`（世界 (x,y,z) → 图像）
  - `cueDirection(pose, f, cx, cy, segImg:{a,b}, cueBall:{x,y}, z): {x,y}|null`：两端点反投影射线与光心构成平面，法向 n；方向 = n × ẑ 归一化，符号取从远端指向母球
  - `cameraInfo(pose): {heightMm, pitchDeg}`

- [ ] **Step 1: 写失败测试**，用合成相机：f = 1000、主点 (320,240)、相机在 (1270, −1500, 1800) 看向台面中心。投影 4 个桌角得到 img。
  - `estimateFocal` 误差 < 2%
  - `assignWorldCorners` 两种起点顺序都返回正确长边对应
  - `planeH(z=R)` 将合成的球心 (1000,600,R) 投影点映射回 (1000,600) 误差 < 2 mm；对比 `z=0` 的映射误差 > 10 mm（证明补偿有效）
  - `cueDirection`：杆从 (1000,600,R) 向 (1500,800,R+80) 方向延伸（杆尾抬高）的投影线段 → 方向与 (−500,−200) 夹角 < 1.5°
  - `cameraInfo.heightMm` ≈ 1800 ± 30
- [ ] **Step 2:** 运行 Expected: FAIL。
- [ ] **Step 3:** 实现。
- [ ] **Step 4:** 运行 Expected: PASS。
- [ ] **Step 5:** Commit `feat(geometry): camera pose and elevated-plane mapping`。

---

### Task 5: 桌角自动识别

**Files:**
- Create: `src/vision/cv.js`、`src/vision/tableDetect.js`、`test/helpers/synth.js`
- Test: `test/vision/tableDetect.test.js`

**Interfaces:**
- Consumes: `homography`、`applyH`（Task 4）
- Produces:
  - `loadCv(): Promise<cv>`（浏览器与 Node 通用，缓存单例）
  - `detectTableCorners(cv, rgba:{data,width,height}): {corners:{x,y}[4], refined:boolean}|null`，corners 顺时针、从最靠近图像左上的点开始
  - `test/helpers/synth.js`：`synthTable(cv, {imgCorners, clothRgb, cushionBandMm, balls?, cue?}): rgba` 生成合成帧（库边外沿与台面同色、内沿一条深色阴影线）

- [ ] **Step 1: 写失败测试**：
  - 绿色台呢、梯形透视 → `refined = true`，4 角与内沿真值误差 ≤ 3 px
  - 蓝色台呢同样通过（台呢颜色取中心主色调）
  - 内沿阴影线去掉 → 仍返回角点，`refined = false`，误差 ≤ 库边宽度对应像素
  - 纯噪声图 → `null`
- [ ] **Step 2:** `npx vitest run test/vision/tableDetect.test.js` Expected: FAIL。
- [ ] **Step 3:** 按设计 5.2 实现（HSV 掩码 → 闭运算 → 最大轮廓 → 凸包 → `approxPolyDP` 逐步放大 epsilon 直到 4 点 → 俯视后在每边内侧 2～8 cm 带内找平行强梯度线 → 重拟合求交）。所有 `cv.Mat` 用完 `delete()`。
- [ ] **Step 4:** 运行 Expected: PASS。
- [ ] **Step 5:** Commit `feat(vision): auto table corner detection`。

---

### Task 6: 球与球杆识别

**Files:**
- Create: `src/vision/balls.js`、`src/vision/cue.js`
- Test: `test/vision/balls.test.js`、`test/vision/cue.test.js`

**Interfaces:**
- Consumes: `synthTable`（Task 5）
- Produces:
  - `warpToTop(cv, srcMat, Hi2top): Mat`（输出 785×468，4 mm/px，外扩 300 mm）
  - `detectBalls(cv, topMat, clothHsv): {x,y,whiteRatio}[]`（x,y 为 mm，只保留台面内）
  - `pickCueBall(balls): number`（`whiteRatio` 最大且 ≥ 0.75 的下标，否则 −1）
  - `detectCueSegment(cv, topMat, cueBall:{x,y}): {a:{x,y}, b:{x,y}}|null`（mm，`a` 为远离母球端）

- [ ] **Step 1: 写失败测试**：
  - 5 个球（含 1 个纯白、1 个白底色带花色球 whiteRatio≈0.55）→ 检出 5 个，位置误差 ≤ 4 mm，`pickCueBall` 选中纯白球
  - 两球紧贴 → 仍检出 2 个
  - 无白球 → `pickCueBall = −1`
  - 球杆线段：从母球外 3 cm 延伸到台面外 → 方向误差 < 1°，`a` 为远端
  - 只有一条延长线距母球中心 3R 的干扰线（手臂）→ `null`（Review Focus 5）
  - 干扰线与球杆同时存在 → 返回球杆
- [ ] **Step 2:** 运行 Expected: FAIL。
- [ ] **Step 3:** 实现：球用 `HoughCircles`（半径 5～9 px，minDist 12）；球杆在 3～60 cm 环形 ROI 内 `Canny` + `HoughLinesP`，过滤延长线距母球中心 ≤ R，取最长。
- [ ] **Step 4:** 运行 Expected: PASS。
- [ ] **Step 5:** Commit `feat(vision): ball and cue detection`。

---

### Task 7: 跟踪、平滑与出杆状态

**Files:**
- Create: `src/tracking/tracker.js`
- Test: `test/tracking/tracker.test.js`

**Interfaces:**
- Produces:
  - `class BallTracker { update(dets:{x,y,whiteRatio}[], cueIdx:number): void; balls:{id,x,y}[]; cueId:number|null; pinCue(x,y):void }`：最近邻匹配（阈值 40 mm），位置 EMA α=0.4，丢失 `MISS_N=5` 帧删除；`pinCue` 选距离最近的球并锁定，跟丢后恢复自动
  - `class AngleSmoother { push(rad, tMs): number; stdDeg1s(): number; reset() }`（圆周 EMA α=0.3）
  - `class ShotState { update(cuePos:{x,y}|null, tMs): 'aim'|'moving'; frozen(tMs): boolean }`：母球连续 3 帧位移 > 15 mm 进入 `moving` 并冻结最后一次线路 3000 ms；所有球静止 1000 ms 回 `aim`

- [ ] **Step 1: 写失败测试**：
  - 球位置抖动 ±3 mm 时输出抖动 < ±2 mm；同 id 保持不变
  - 母球连续 5 帧未检出 → `cueId = null`（Review Focus 2）
  - `pinCue` 后即使另一球 whiteRatio 更高仍保持锁定
  - 角度在 ±π 附近来回 → 平滑结果不跳变；恒定角度 + 0.5° 噪声 → `stdDeg1s() < 1`
  - 状态序列：静止 → 移动 3 帧 → `moving` 且 `frozen=true` → 3 s 后 `frozen=false` → 静止 1 s → `aim`
- [ ] **Step 2:** 运行 Expected: FAIL。
- [ ] **Step 3:** 实现。
- [ ] **Step 4:** 运行 Expected: PASS。
- [ ] **Step 5:** Commit `feat(tracking): ball tracker, angle smoother, shot state`。

---

### Task 8: 拍摄端（校准 + 实时循环 + 叠加 + 发送）

**Files:**
- Create: `src/app/calib.js`、`src/app/render.js`、`src/app/camera-main.js`
- Modify: `camera.html`（替换 Task 2 的临时界面，保留配对流程）
- Test: `test/app/calib.test.js`、`test/app/render.test.js`

**Interfaces:**
- Consumes: Task 2～7 全部 Produces
- Produces:
  - `calib.js`：`saveCalib({corners, videoW, videoH})`、`loadCalib()`（localStorage，try/catch）、`needsRecalibration(calib, w, h): boolean`
  - `render.js`：`drawTopDown(ctx, frameMsg, sizePx)`、`drawOverlay(ctx, frameMsg, Hworld2img)`（线色：母球白、目标球黄、分离线青；进袋时目标球线变绿）

- [ ] **Step 1: 写失败测试**：
  - `needsRecalibration`：尺寸一致 false；宽高互换 true；无校准 true（Review Focus 1）
  - `drawTopDown` 用 Mock ctx 记录调用：`potted=true` 时 object 段 `strokeStyle` 为绿色；`state='noCueBall'` 时绘制「未检测到母球」文字
- [ ] **Step 2:** 运行 Expected: FAIL。
- [ ] **Step 3:** 实现 `calib.js`、`render.js`，运行 Expected: PASS。
- [ ] **Step 4:** 实现 `camera-main.js`：
  - 后置摄像头 `getUserMedia({video:{facingMode:'environment', width:1280}})`；权限被拒显示「请允许使用摄像头」
  - 校准页：「识别球桌」→ `detectTableCorners` → 4 个可拖动点 → 「确认」→ `assignWorldCorners` + `poseFromH` → `saveCalib`；顶部按钮「旋转 90°」交换长短边对应
  - 主循环 `requestVideoFrameCallback`，上一帧未完成则跳过：缩到 640 → `warpToTop`（`planeH(z=R)`）→ `detectBalls` → `BallTracker` → `detectCueSegment` → `cueDirection` → `AngleSmoother` → `ShotState` → `traceShot` → `drawOverlay` + `link.send(encodeFrame(...))`
  - 每帧检查 `needsRecalibration`，为真暂停并提示
  - 处理 `ControlMsg`：`manualDir` 覆盖球杆方向；`pickCue` 调 `tracker.pinCue`；本机也提供同样的手动操作
  - 调试信息：fps、`stdDeg1s`、球数、母球状态、`cameraInfo` 高度和俯角
- [ ] **Step 5:** `npm run build` 无错误；`npm test` 全绿。
- [ ] **Step 6:** Commit `feat(app): camera side calibration and live loop`。

---

### Task 9: 观看端与离线缓存收尾

**Files:**
- Create: `src/app/viewer-main.js`
- Modify: `viewer.html`、`index.html`（加使用说明：默认手机 A 开热点）
- Test: `test/app/viewer.test.js`

**Interfaces:**
- Consumes: `PeerLink`、`decodeMsg`、`drawTopDown`、`ControlMsg`

- [ ] **Step 1: 写失败测试**：`handleMessage(state, msg)`（`viewer-main.js` 导出的纯函数）——收到 frame 更新状态；收到非法消息状态不变；`onState('closed')` 后 `state.conn = 'closed'`。
- [ ] **Step 2:** 运行 Expected: FAIL。
- [ ] **Step 3:** 实现：扫码配对 → 全屏横屏俯视图 → 拖动设手动方向（发 `manualDir`，双击取消发 `null`）→ 点球发 `pickCue` → 断线显示「已断开，点击重新配对」。
- [ ] **Step 4:** `npm test` 全绿；`npm run build` 后 `npx vite preview` 本地打开两页无报错。
- [ ] **Step 5:** Commit `feat(app): viewer side`；推送部署。
- [ ] **Step 6: 第 2 轮实测（用户）**：按设计 V1～V3 记录：fps、静止 `stdDeg1s`、相机高度俯角、10～20 杆录屏对比结果。
