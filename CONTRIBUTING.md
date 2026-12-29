# 参与贡献

感谢你愿意给**澜音plus**（CeruMusic-Mobile-Plus）提 PR。本项目是
[timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 的 Android 移植版的
**二次开发版本**，许可证为 **AGPL-3.0-only**（见 [LICENSE](LICENSE)），上游协议不可变更。

- 本仓库：https://github.com/zeroyong/CeruMusic-Mobile-Plus
- 上游：https://github.com/timeshiftsauce/CeruMusic

## 环境要求

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | 22+ | `npm install` 会触发 `prepare:plugin-runtime` |
| JDK | 17 | AGP 8.2.1 要求 |
| Android SDK | compileSdk 36 / targetSdk 34 / minSdk 23 | compileSdk 36 是 HyperOS 实时通知所需 |
| Gradle | 8.8（wrapper 自带） | 无需自行安装 |

`android/local.properties` 里写 `sdk.dir=<你的 Android SDK 路径>`。

## 从零构建

```bash
npm install          # 会自动把插件运行时复制到 public/plugin-runtime/
npm run build        # vue-tsc --noEmit + vite build
npx cap sync android # 把 dist/ 同步进 android 工程
cd android
./gradlew assembleRelease   # Windows 用 gradlew.bat assembleRelease
```

产物：`android/app/build/outputs/apk/release/app-release.apk`

签名：把 `android/keystore.properties` 放在 `android/` 下（含 `storeFile` / `storePassword` /
`keyAlias` / `keyPassword`）。该文件已被 `.gitignore` 排除，**不要提交**。没有它时 release 构建会
回落到 debug 签名，仅供本地调试，不可用于分发。

开发调试：`npm run dev`（默认 http://localhost:5180）。

## 代码风格约定

- 语言：TypeScript + Vue 3 `<script setup>`，不使用 JSX。
- 缩进 2 空格、单引号、语句末尾不加分号；文件名小驼峰（`audioCache.ts`），
  组件大驼峰（`MusicCommentsSheet.vue`）。
- 每个模块文件顶部写一段中文块注释，说明职责与关键约束；注释写「为什么」而不是「做了什么」。
- 原生模块（`android/app/src/main/java/...`）用 Java 4 空格缩进。
- 不要在 `src/` 里引入新的重量级依赖；确有必要先开 Issue 讨论。
- 涉及网络请求的代码必须走 `src/core/plugin/network.ts` 的公网地址校验，不要直接 `fetch`。
- 修改播放 / 歌词 / 插件逻辑时，请同步更新 `CHANGELOG.md` 的「未发布」段落。

## 提交规范

- 提交信息用中文，格式 `x.y.z：<一句话简述>`（与现有历史一致）；纯文档改动可用 `docs:` 前缀。
- 一个改动一个提交；不要把无关格式化混进来。
- 涉及 `android/app/build.gradle`、`package.json` 版本号时，注意「先改版本号再构建」：
  `__APP_VERSION__` 是构建时注入的，先构建后改版本会让 APK 里的版本号落后一档。

## 提 Issue 与 PR

- 提 Issue 前先搜索是否已有同类问题。Issue 模板见 `.github/ISSUE_TEMPLATE/bug_report.yml`，
  请尽量填全版本号、设备/Android 版本、WebView 版本、音源插件版本与复现步骤。
- 报告问题请附**运行日志**：应用内「运行日志」页开启「写入本地文件」，
  日志会落到 `/sdcard/Documents/澜音plus-日志.md`，可直接作为附件上传。
- 提 PR 请从 `main` 切分支，保证 `npm run build` 通过，PR 描述写清改了什么、为什么、怎么验证、
  关联的 Issue 号。PR 模板见 `.github/PULL_REQUEST_TEMPLATE.md`。

## 插件安全红线（请务必遵守）

- **不要把任何第三方音源插件的源码打包进本仓库**。插件由用户自行安装；仓库里只允许出现
  插件的**元数据**（平台名、版本、官方 URL），且需注明来源。
- 不要放宽插件的网络策略：插件请求只允许 `http`/`https` 公网地址，必须拒绝 localhost、回环、
  私有与保留地址；跨域重定向要丢弃 `Authorization` / `Cookie` 等敏感请求头。
- 不要把用户账号、OAuth token、Cookie 写进代码或日志；日志输出前必须走
  `src/core/logs.ts` 里的脱敏逻辑。
- 不要在本机路径（`/sdcard/...`、`/root/...`、`C:\Users\...`）上做硬编码。

## 发版

```bash
npm run release -- --dry-run          # 只打印步骤，不执行
npm run release -- --version 2.9.19
```

发版脚本会自动升版本号、构建、校验签名、生成 SHA-256、提交、打 tag 并创建 Release。
发版说明写在 `docs/release-v<版本>.md`，可用 `<!-- SHA256 -->`、`<!-- SIZE -->` 占位由脚本回填。

## 回归检查

浏览器端回归需要先启动开发服务，用 `CHROME_PATH` 指定本机 Chrome：

```bash
$env:CERU_TEST_URL = 'http://127.0.0.1:5180'
node scripts/test-network-policy.mjs
node scripts/test-musicfree.mjs
node scripts/test-lx-catalog.mjs
```

洛雪回归使用受控测试脚本和拦截的网络响应，**不下载也不执行第三方音源**。

## 许可

提交代码即表示你同意你的贡献以 **AGPL-3.0-only** 协议发布，与本仓库及上游保持一致。
