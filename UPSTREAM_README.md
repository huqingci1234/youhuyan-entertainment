# 澜音plus · CeruMusic 手机版（二开版）

**澜音plus** 是 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) **v2.3.1 的 Android 移植版**（Capacitor 6 + Vue 3 + TypeScript）的**二次开发版本**。本仓库在此基础上持续迭代，新增了 KTV 歌词、歌曲评论区、自定义字体、歌词精细设置、运行日志落盘等能力。

> 致谢：原始项目 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic)（作者：时迁酱，AGPL-3.0-only）——本仓库的插件协议、运行时与界面设计均源自该项目的 v2.3.1 移植版本，本仓库为**衍生二次开发**，遵循原项目协议。

- 仓库：https://github.com/zeroyong/CeruMusic-Mobile-Plus
- 下载：https://github.com/zeroyong/CeruMusic-Mobile-Plus/releases
- 当前版本：**v2.9.18**（versionCode `24115`）
- 作者：躬行小舟 · [B站主页](https://space.bilibili.com/2046013021)

澜音plus 只提供插件运行框架和播放器，**不存储、不提供、不分发任何音乐文件**。支持自行安装澜音 v2 / v3 插件、洛雪 LX 或 MusicFree 音源；LX 模式由应用查询歌曲目录，播放地址由音源脚本解析。澜音 v3 与 v2 分开解析、分开沙箱运行，不会把一种插件误当成另一种执行。

## 截图

| 推荐 | 搜索 | 播放 |
| --- | --- | --- |
| ![推荐](docs/screenshots/v2.8.8-01-discover.png) | ![搜索](docs/screenshots/v2.8.8-02-search.png) | ![播放](docs/screenshots/v2.8.8-04-player.png) |

| 歌词 | 我的 | 歌单 |
| --- | --- | --- |
| ![歌词](docs/screenshots/v2.8.8-05-lyrics.png) | ![我的](docs/screenshots/v2.8.8-06-library.png) | ![歌单](docs/screenshots/v2.8.8-07-playlists.png) |

| 设置 | 插件管理 | 更新 |
| --- | --- | --- |
| ![设置](docs/screenshots/v2.8.8-08-settings.png) | ![插件](docs/screenshots/v2.8.8-09-plugins.png) | ![更新](docs/screenshots/v2.8.8-10-update.png) |

| 边听边逛 |
| --- |
| ![边听边逛](docs/screenshots/v2.8.8-03-discover-playing.png) |

### 2.9.x 新增界面

| 播放页 KTV 歌词 | 歌词页 | 字体列表 | 字体设置 | 歌单搜索 |
| --- | --- | --- | --- | --- |
| ![播放页 KTV](docs/screenshots/v2.9.18-01-player-ktv.jpg) | ![歌词页](docs/screenshots/v2.9.18-02-lyrics.jpg) | ![字体列表](docs/screenshots/v2.9.18-03-font-list.jpg) | ![字体设置](docs/screenshots/v2.9.18-04-font-settings.jpg) | ![歌单搜索](docs/screenshots/v2.9.18-05-playlist-search.jpg) |

> 上排摄于 v2.8.8，下排摄于 v2.9.18。

## 功能

**音源**

- 从链接或本地文件安装澜音 v2 / v3 插件、洛雪 LX 脚本或 MusicFree 音源，支持启用/停用、卸载和链接更新；v2 插件继续支持配置与签名校验
- 澜音 v3：独立 `ceru3` 格式、独立 iframe 沙箱与 Host，支持 `provides.providers` 的搜索、取链、歌词、网络权限、配置与存储；v3 自定义页面、账号登录、Guest、Socket、歌单导入器暂未接入手机版
- 音源市场按「澜音 / LX」「澜音 v3」「MusicFree」「全部格式」分类；随包提供 55 个 v3 目录条目，可逐个获取、核对权限并安装
- 洛雪兼容：按脚本实际声明提供酷我、酷狗、QQ、网易云、咪咕平台，保留歌曲 ID、音质哈希、歌词和封面；同平台可选择具体插件，已有歌曲优先使用原插件
- 播放失败自动换源：先尝试当前平台所有运行中的音源，再切换到其他平台；原插件被停用或卸载后也会按同平台自动回退
- **「我的」页提供音源管理入口**，可直接进入插件列表管理音源

**发现与搜索**

- 发现页展示插件提供的榜单与推荐歌单，可横向滑动的 3:4 榜单卡；从其他页面返回时保留滚动位置与已加载内容，不会重新拉一遍
- 音乐馆歌单/榜单详情支持「收藏歌单 / 收藏榜单」：自动翻页拉取全部曲目并去重，整体保存到本地歌单
- 听书/专辑类 MusicFree 音源：按插件声明的 `supportedSearchType` 搜索专辑，在「歌单/专辑」页查看完整章节
- **歌单 / 专辑分组搜索**：搜索结果按「单曲 / 歌手 / 歌单·专辑」分组展示，可单独切换分组浏览
- **歌单链接自动识别导入**：在歌单/专辑搜索面板粘贴 QQ音乐、网易云、酷狗、酷我、咪咕等平台的歌单链接，自动识别平台并交给对应导入器处理
- **搜索音源记忆**：歌单/专辑搜索面板会记住上次使用的音源，刷新或切换页面后不必重新选择
- 搜索支持「歌名 / 歌词」两种模式，输入框右侧一键切换，选择会被记住
- 歌名模式：输入时防抖联想（最多 10 条），输入完整歌名时按精准匹配收敛结果，单字只保留真正相关的曲目
- 歌词模式：输入一句歌词，先查歌词库，再回音源找可播放版本，命中行显示在结果下方；歌词库里有、音源没有的歌单独列出来，提示换音源
- 结果支持排序、关键词高亮、搜索历史、缩词重试与本地兜底

**播放**

- 队列、上一首/下一首、随机/单曲循环/列表循环、进度拖动
- 播放缓存：边播边存到本机（512 MB LRU），重听不再走流量；可在设置里开关与一键清理
- 下载：原生流式下载到应用专属目录，实时进度、断点重下、取消、失败重试、下载管理页；支持选择/全选/删除所选，失败记录与已完成文件分开处理；下载完成的歌直接读本地文件，可离线播放
- 锁屏与后台：播放中途失败会尝试较低音质或切换音源；播放进度长时间不推进时由看门狗触发恢复
- 本机音乐：扫描系统媒体库并直接播放手机里的歌，支持搜索、播放全部、拖动进度；不复制文件，也不占用播放缓存
- 音质：自动选择可用最高音质，也可手动选标准、超高、无损、高清臻音、全景环绕、超清母带等插件支持的档位
- 播放页设置面板：播放速度、歌词字号、歌词偏移（±0.5s）、显示翻译、定时停止、下载当前歌曲

**歌词**

- 逐字变色：当前行按演唱进度一个字一个字点亮，播放页的两行预览与全屏歌词同步；认不出逐字时间的音源按字数估算节奏，唱完立即整行点亮
- **KTV 歌词**：当前行以渐变扫描方式跟随歌声逐字点亮（播放页单行预览与全屏歌词页共用同一套进度），唱到哪里亮到哪里
- 全屏歌词：上下控件自动隐藏进入沉浸态，点一下屏幕或按返回键唤出，数秒后再次隐藏
- 云歌词：插件没有歌词时自动从 LrcLib / QQ音乐 / 网易云 匹配同步歌词与翻译；插件取词失败会先按歌名在同音源重搜，再回落云端
- 系统歌词共享：通过 Lyricon Provider 与 ColorOS 锁屏 `lyricInfo` 元数据把歌词共享到状态栏、锁屏或车机；歌词负载带逐字时间，支持 HyperOS 实时通知与焦点通知两种卡片形态
- vivo 原子随身听：导出 `MediaBrowserService` 并声明 vivo 协作服务，向 OriginOS 桌面/锁屏音乐卡提供播放控制、进度与 LRC 歌词；顶部原子岛额外尝试 SuperX 本地卡片，最终是否展示取决于 vivo 原子通知场景白名单
- **歌词设置增强**：
  - 歌词字号改为**直接按 px 调节**（16–40，默认 24 px），不再使用倍率档位
  - **当前歌词行加粗**开关
  - **模糊非当前行**开关（关闭后非当前行保持清晰）
- **歌手名点击搜歌**：播放页点击歌手名可直接发起搜索

**歌曲评论区**

- 播放页可打开歌曲评论面板，数据来自 MusicFree 音源的 `tracks.comments`（`getMusicComments`）
- 支持**热门 / 最新**分页切换，支持加载更多
- 显示评论者头像、昵称、时间与**点赞数**，并可对评论点赞
- 支持**查看回复**入口
- 插件未实现 `getMusicComments` 时，宿主会兜底直调公开评论接口取数

**自定义字体**

- 通过系统文件选择器（SAF）选择**字体文件夹**，App 获得持久授权
- 大字体文件支持**原生直读**（不走 WebView 内联 base64），避免超大字体导致的加载失败
- 字体**名称与应用分离**：字体名用于显示与检索，字体文件独立管理
- 应用字体可选：系统默认 / 等宽 / 自定义字体（自定义时界面与歌词一起切换）

**曲库**

- 收藏、本地歌单、播放历史
- 歌曲「更多」菜单：添加到歌单、新建歌单并添加、从当前歌单移除、下一首播放、加入播放队列、下载
- 歌单管理：新建、重命名、删除，支持下载全部
- 歌单导入：通过插件提供的导入器，把 QQ音乐、网易云音乐、酷狗、酷我、咪咕等平台的歌单导入到本地
- **歌单封面修复**：导入/收藏歌单的封面不再错位或丢失
- 云歌单同步：读取电脑版「上传到云端」的歌单，一键导入或更新到手机；导入时自动匹配本机已安装的音源插件
- **WebDAV 同步**：支持 NAS / 自建 WebDAV 的双向同步、备份与恢复，登录凭据存本机安全仓库

**外观**

- 深色 / 浅色主题，跟随系统；支持自定义主题背景（图片保存在本机）
- 悬浮胶囊底栏，选中项带滑动指示器；页面切换与退出应用带淡出/缩放动画

**运行日志**

- 独立的运行日志页，记录插件调用、播放链路、错误堆栈等
- **「写入本地文件」**开关：开启后每条日志自动追加为 Markdown，落到 **`/sdcard/Documents/澜音plus-日志.md`**，可用 Obsidian 等 Markdown 编辑器直接打开
- 支持一键分享日志文件；日志自动截断，只保留最近 1000 行

**系统集成**

- Android 前台媒体服务：后台播放、通知栏与锁屏显示封面、进度、播放控制
- 返回层级：发现页连按两次退出；我的、歌单、搜索先回上一级（歌单 → 发现，我的 → 歌单，搜索 → 发现），列表页返回不丢滚动位置
- 左右滑动：播放页滑动切歌，主页面在发现 / 搜索 / 歌单 / 我的之间切换，可在设置中单独关闭

**更新**

- 启动时检查 GitHub Release（12 小时最多一次），发现新版本发系统通知；更新页展示说明，可直接下载并调起系统安装器
- 下载走加速线路：主用 + 备用双线路，失败自动换下一条，最后才回落直连；支持按测速自动排序与手动测速，尺寸不符的坏包会自动丢弃重试

**隐私**

- 数据全部保存在本机（IndexedDB / localStorage）；账号只保存 OAuth token，不保存密码
- 澜音账号登录与电脑版共用同一账号（Logto OAuth 2.0 + PKCE），登录在系统浏览器完成，通过 `cerumusic://oauth/callback` 深链返回

## 技术结构

```
src/
  core/plugin/          插件产物解析、iframe 沙箱、Host RPC、网络访问
  core/plugin/v3.ts     澜音 v3 清单解析与兼容映射
  core/plugin/v3-sandbox.ts  澜音 v3 独立 iframe 沙箱
  core/plugin/v3-host.ts    澜音 v3 Host RPC、权限与服务桥
  core/playback/        音频播放、队列、歌词、历史、插件音源解析
  core/lyrics/          云歌词匹配、逐字时间轴、原生歌词负载
  core/cache/           播放缓存（本机 HTTP 代理 + 本地直出）
  core/local/           本机音乐（MediaStore 扫描）
  core/navigation/      返回层级
  core/library.ts       收藏与本地歌单
  core/auth.ts          澜音账号登录（Logto OAuth PKCE + 深链回调）
  core/cloud.ts         云歌单读取与导入
  core/downloads.ts     下载队列、进度、离线文件
  core/fonts.ts         自定义字体（SAF 授权、列表、大文件直读）
  core/logs.ts          运行日志与 Markdown 落盘
  core/clipboardImport.ts / playlistLinkDetect.ts  歌单链接识别与导入
  core/trackGrouping.ts  同源曲目聚合分组
  core/sync/            WebDAV 同步、备份与恢复
  core/updater.ts       检查更新、下载与安装 APK
  core/update-mirror.ts 加速线路（主用/备用/测速）
  core/native/          Capacitor 原生桥接（媒体服务、下载器、浏览器、安装器、通知、返回守卫）
  views/                发现 / 搜索 / 我的 / 播放 / 本机音乐 / 云端歌单 / 下载 / 更新 / 设置 / 插件 / 日志 / 同步
  components/           歌曲评论面板、歌单搜索面板等
android/.../MediaPlaybackService.java   媒体服务、封面/进度、ColorOS 歌词与 Lyricon 发布
android/.../IslandLyricNotifier.java    系统实时通知与 HyperOS 焦点通知
android/.../AudioCacheServer.java       本机 HTTP 服务：播放缓存 + 本机音乐直出（支持 Range）
android/.../LocalMediaPlugin.java       MediaStore 扫描与权限
android/.../FontPlugin.java             自定义字体读取与落盘
android/                Capacitor Android 工程 + 下载/安装/通知插件
public/plugin-runtime/  构建时复制 v2 运行时；public/plugin-runtime/v3/ 独立复制 v3 运行时（不纳入版本库）
```

v2 插件继续使用官方 `sandbox.js` 与隔离 iframe；v3 使用单独的 `v3/sandbox.js` 和 `V3PluginHost`，不复用 v2 运行时。洛雪脚本在受限 Worker 中执行，不能访问主界面、修改宿主设置或直接发起网络请求；三者通过 `postMessage` 与 Host 通信，由 Host 检查权限和网络地址。

## 从零开始构建

### 1. 环境准备

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | 22+ | 建议用 nvm 管理 |
| npm | 10+ | 随 Node 附带即可 |
| JDK | 17 | Gradle 8.8 + AGP 8.2.1 需要 JDK 17 |
| Android SDK | Platform 36 + Build-Tools 35.0.0 | `compileSdk 36`、`minSdk 23`、`targetSdk 34` |
| Gradle | 8.8 | 由 `android/gradlew` 自动下载，无需手动安装 |

安装 JDK 17 与 Android SDK 后，把 SDK 路径写进 `android/local.properties`：

```properties
sdk.dir=/path/to/Android/sdk
```

### 2. 安装依赖

```bash
npm install
```

`npm install` 会自动执行 `prepare:plugin-runtime`，把插件运行时（v2 / v3）复制到 `public/plugin-runtime/`。该目录已在 `.gitignore` 中，不需要手动提交。

### 3. 构建 Web 资源

```bash
npm run build          # vue-tsc 类型检查 + vite build
# 或只打包，跳过类型检查
npm run build:only
```

### 4. 同步到 Android 工程

```bash
npx cap sync android
```

该命令会把 `dist/` 拷到 `android/app/src/main/assets/public/`，并刷新原生插件与 `capacitor.config.json`。

### 5. 打包 APK

**Linux / macOS：**

```bash
cd android
./gradlew assembleRelease
```

**Windows：**

```powershell
cd android
gradlew.bat assembleRelease
```

产物：`android/app/build/outputs/apk/release/app-release.apk`

Windows 下若 JDK 报 `Unable to establish loopback connection`，是 JVM 建 NIO 管道时 unix-domain 临时目录不可用，指定一个纯英文短路径再重试：

```powershell
New-Item -ItemType Directory -Force 'D:/LX/.tmp' | Out-Null
$env:JAVA_TOOL_OPTIONS = '-Djdk.net.unixdomain.tmpdir=D:/LX/.tmp'
cd android
gradlew.bat assembleRelease
```

### 6. 签名说明

正式签名通过 `android/keystore.properties` 配置（该文件已加入 `.gitignore`，**不要提交**）：

```properties
storeFile=../ceru-mobile.keystore
storePassword=你的口令
keyAlias=你的别名
keyPassword=你的口令
```

首次构建前需要自行生成 keystore，或删除 `android/app/build.gradle` 中的 `signingConfig` 使用 debug 签名（仅供自测，不能发布）。

```bash
keytool -genkeypair -v -keystore android/ceru-mobile.keystore \
  -alias ceru-mobile -keyalg RSA -keysize 2048 -validity 10000
```

### 7. 注意事项

- `compileSdkVersion` 是 36：HyperOS 的实时通知需要 `Notification.Builder#setShortCriticalText`，这个 API 只在 36 上存在。AGP 8.2.1 对 36 会告警，`android/gradle.properties` 里已用 `android.suppressUnsupportedCompileSdk=36` 压掉。
- **先改版本号再构建**：`__APP_VERSION__` 是构建时注入的，先构建后改版本会让 APK 里嵌的版本号落后一档，应用内会一直提示「发现新版本」。
- 本仓库的 `applicationId` 为 `com.ceru.music.mobile.plus`，与原版 `com.ceru.music.mobile` **并存安装**，互不覆盖。

## 发版与跟随上游

一条命令发版（递增版本号与 versionCode、构建、校验签名、生成 SHA-256、提交、打 tag、推送、创建 Release）：

```bash
npm run release
npm run release -- --dry-run          # 只打印步骤
npm run release -- --version 2.9.19
```

发版说明放在 `docs/release-v<版本>.md`，可用 `<!-- SHA256 -->` 和 `<!-- SIZE -->` 占位，脚本会回填。

检查桌面版是否有新版本、需要移植哪些文件：

```bash
npm run check:upstream
```

移植映射与清单见 [docs/upstream-sync.md](docs/upstream-sync.md)。`package.json` 的 `upstreamVersion` 记录当前移植到桌面版的哪个版本（当前为 `2.3.1`）。

开发调试：

```bash
npm run dev            # 浏览器端，默认 http://localhost:5180
npm run build:only     # 只构建 Web 资源
```

### 回归检查

启动开发服务后，可在 PowerShell 中运行：

```powershell
$env:CERU_TEST_URL = 'http://127.0.0.1:5180'
node scripts/test-ui-races.mjs
node scripts/test-search-suggestions.mjs
node scripts/test-search-live.mjs
node scripts/test-player-artwork.mjs
node scripts/test-lx-catalog.mjs
node scripts/test-lx-quality.mjs
node scripts/test-lx-plugin.mjs
node scripts/test-network-policy.mjs
```

浏览器测试使用本机 Chrome，可用 `CHROME_PATH` 指定路径。洛雪回归使用受控测试脚本和拦截的网络响应，不下载或执行第三方音源。

## 插件安全策略

- 接受澜音 v2 单文件产物（`exports.manifest` / `exports.activate`）、澜音 v3 产物（`manifestVersion: 3`）和带元信息的洛雪 LX 脚本
- 安装预览静态读取清单或脚本头，确认启用后才在隔离环境执行代码
- 权限在安装确认页展示；插件首次使用未授权能力时会再次请求
- 插件网络请求仅允许 `http`/`https` 公网地址；明确拒绝 localhost、回环、私有与保留地址
- 响应体限制 16 MB，请求超时 60 秒，重定向最多 5 次
- 插件逻辑与主界面隔离；洛雪 Worker 禁止直接联网，宿主桥接仅开放网络、权限查询和提示等必要接口
- 澜音 v3 在独立沙箱中运行，v2/v3 的清单解析、运行时和 Host 不共用；v3 未接入的页面、账号、Guest、Socket 与导入器会明确拒绝
- 下载器对每一跳重定向都重新解析域名并做同样的公网校验，跨域重定向会丢弃 Authorization、Cookie 等敏感请求头
- 应用内更新只从本仓库 GitHub Release 的 HTTPS 地址下载 APK，同样经过下载器的逐跳校验；安装时通过 FileProvider 把文件交给系统安装器，不接受任意路径
- 本机音乐只读系统媒体库：扫描不写入、不修改文件，播放经本机回环服务输出
- 账号 token 只保存在本机 localStorage，登录密码始终在系统浏览器中由认证服务处理，应用不会接触密码

## 与桌面版的差异

手机版聚焦「音源插件 + 搜索 + 播放 + 歌词 + 本机音乐 + 本地收藏/歌单 + 云歌单 + 下载」。桌面版的以下功能暂未移植：

- 社区、AI、一起听、播放设置云同步
- 本机音乐的标签编辑、DLNA
- 插件提供的 Web/Native Surface 页面（插件只作为音源使用）
- 澜音 v3 的自定义页面、账号登录页、Guest 子插件、Socket 与歌单导入器
- 部分插件服务接口（房间、设备等）会返回「手机版暂不支持」

说明：

- 云歌单是**单向导入**：电脑版负责「上传到云端」，手机版负责读取并导入/更新到本地；手机端本地的改动不会回写云端。
- 下载保存到应用专属目录（`Android/data/com.ceru.music.mobile.plus/files/Music`），卸载应用或清除数据会删除文件。
- 本机音乐读取系统媒体库索引到的音频：被 `.nomedia` 隐藏、或被其他应用放在私有目录里的文件不会出现。
- 插件发起的下载（`services.downloads.*`）支持 list/create/pause/resume/cancel/retry，`reveal`（打开文件管理器）不支持。
- 歌曲评论区依赖音源提供 `tracks.comments`；不支持的音源不会显示评论入口。

主界面、播放器、歌词页与插件管理均已针对触屏与安全区适配。

## 许可与致谢

本项目是 CeruMusic 的衍生移植与二次开发，遵循上游 **AGPL-3.0-only** 许可，完整协议文本见 [`LICENSE`](LICENSE)。

- 上游项目：https://github.com/timeshiftsauce/CeruMusic （作者：时迁酱；本仓库基于其 v2.3.1 移植版）
- 本仓库（澜音plus）：https://github.com/zeroyong/CeruMusic-Mobile-Plus （作者：躬行小舟）
- 插件运行时：`@shiqianjiang/ceru-plugin-core` / `ceru-plugin-sdk`
- 云歌词匹配思路参考：[tomakino/LyricProvider](https://github.com/tomakino/LyricProvider)（Apache-2.0）；LyricProvider 是 LSPosed 模块，手机版没有直接复用它的代码，而是接入同类的公开歌词接口：LrcLib、QQ音乐、网易云
- 系统歌词共享：[Lyricon](https://github.com/proify/lyricon) Provider（Apache-2.0）；ColorOS 锁屏歌词参考 [ColorOS Live Lyrics Bridge](https://github.com/Andrea-lyz/ColorOS-Live-Lyrics-Bridge)；HyperOS 实时通知与焦点通知形态参考 [HyperLyric](https://github.com/limczhh/HyperLyric) 的公开说明
- 图标与品牌资源来自上游项目

本项目不分发任何音乐文件或第三方音源插件。请确保你安装和使用的插件符合当地法律法规。

## 第三方内容与致谢

本项目是一个**插件运行框架**：音源能力由你自己安装的插件提供，应用不内置、不分发任何音乐源文件或第三方音源插件。

- **插件运行时下载**：安装的插件本体始终在你确认后从公开仓库下载运行，例如 MusicFree 公开插件仓库 https://github.com/hebijunge/musicfree-plugins （及其 CDN 镜像 https://hebijunge.github.io/musicfree-plugins/ ）。插件代码的作者与许可归各自作者所有。
- **元数据索引的来源与归属**：仓库中 `src/core/plugin/` 下的 `musicfree-manifests.json`、`musicfree-seed.json`、`ceru3-seed.json`、`catalogManifests.ts`、`catalogSeed.ts` 是第三方插件的**元数据索引快照**——只包含平台名、作者名、版本号、支持的音质与能力列表等描述性字段，**不含任何第三方插件源码**。这些字段来自上述公开插件仓库及各自作者的提交，版权归原作者所有，仅用于目录索引与兼容性提示。详细说明见 [`src/core/plugin/THIRD_PARTY_METADATA.md`](src/core/plugin/THIRD_PARTY_METADATA.md)。
- **纠正与移除**：若发现元数据有误或某个条目需要移除，欢迎提交 issue：https://github.com/zeroyong/CeruMusic-Mobile-Plus/issues

## 贡献

欢迎提 Issue 与 PR，具体约定见 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题反馈见 [SECURITY.md](SECURITY.md)。版本变更记录见 [CHANGELOG.md](CHANGELOG.md)。
