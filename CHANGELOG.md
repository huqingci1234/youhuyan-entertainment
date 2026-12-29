# 更新日志

本文件记录澜音plus（CeruMusic 手机版）的版本变化，格式参考
[Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。

本项目是 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1
Android 移植版的二次开发版本。2.9.11 以前的详细说明见 [`docs/`](docs/)。

> 说明：2.9.11 及更早版本的发布记录，其仓库地址已统一改写为本仓库
> [zeroyong/CeruMusic-Mobile-Plus](https://github.com/zeroyong/CeruMusic-Mobile-Plus)（旧仓库名不再出现）。
> 自 v2.9.12 起的版本发布在该仓库。

## [未发布]

- 当前开发版本为 2.9.18。

## [2.9.18] - 2026-12-17

### Added

- 评论链路全链路插桩：UI、分派、宿主、sandbox 共 20 处埋点日志，便于定位评论取数失败的原因
- 评论兜底取数：音源插件未实现 `getMusicComments` 时，由宿主直调公开评论接口获取

### Fixed

- 修复 `console.info` 日志丢失，运行日志不再漏记关键信息

## [2.9.17] - 2026-12-17

### Fixed

- 修复字体 `vhea` 表版本非法导致 WebView 拒收字体（OTS 报错）的问题
- 补全评论链路入参与 `operation` 字段

## [2.9.16] - 2026-12-17

### Fixed

- 修复 MusicFree 评论直调的身份判定（改用 `manifest.id` 匹配插件实例）
- 统一大字体 OTF / CFF 格式识别与落盘扩展名

## [2.9.15] - 2026-12-17

### Added

- 大字体支持原生直读（native 直取），不再经 WebView 内联传输
- 运行日志支持 Markdown 落盘，可直接用 Markdown 编辑器打开

### Fixed

- 修复评论能力列表判定不准的问题

## [2.9.14] - 2026-12-17

### Added

- 大字体按体积分流加载策略
- 补充全链路运行日志，便于排查播放与插件调用问题

### Fixed

- 修复评论跨线程直调失败
- 修复搜索音源记忆的时序问题

## [2.9.13] - 2026-12-17

### Added

- 歌单 / 专辑搜索面板记忆上次使用的音源

### Fixed

- 优化自定义字体的列表显示名与预览
- 修复歌曲评论在真机上的取数问题

## [2.9.12] - 2026-12-17

### Added

- 歌曲评论区接入 App：播放页可打开评论面板，支持热门 / 最新、点赞数与查看回复

### Fixed

- 修复歌单封面显示异常
- 字体名称与应用分离，字体选择不再影响其他设置项

## [2.9.11] - 2026-12-17

### Added

- 自定义字体：支持通过 SAF 选择字体文件夹、大字体直读
- 歌单 / 专辑分组搜索

### Fixed

- 修复自定义字体相关的 5 个问题（点击无响应、路径丢失、重启后不持久化、标题去模糊）

## [2.9.10] - 2026-12-16

### Added

- 歌词字号改为直接按 px 调节（默认 24px），播放页单行歌词也使用 KTV 渐变扫描
- 歌手名加粗，点击歌手名可直接发起搜索
- 「我的」页新增音源管理入口

### Fixed

- 修复字体点击、路径、重启持久化与标题去模糊问题

## [2.9.9] - 2026-12-15

### Added

- KTV 渐变扫描歌词，当前行跟随歌声逐字点亮
- 歌手名点击搜歌

## [2.9.8] - 2026-12-15

### Added

- 澜音plus 并存版：修改包名与应用名，可与原版同时安装
- 适配本机 Android 编译环境

## 2.9.2 - 本轮修复 issue #15（听书源专辑搜索），并改进 vivo OriginOS 原子岛接入。

- 详细说明：[docs/release-v2.9.2.md](docs/release-v2.9.2.md)

## 2.9.1 - 本轮补齐 issue #16 的四项问题，并接入 vivo OriginOS 原子随身听协议（issue #9）。

- 详细说明：[docs/release-v2.9.1.md](docs/release-v2.9.1.md)

## 2.9.0 - 本轮修复 issue #19、#20，一个问题一个改动。

- 详细说明：[docs/release-v2.9.0.md](docs/release-v2.9.0.md)

## 2.8.9 - 本轮更新音源市场，接入社区澜音 v3 目录。

- 详细说明：[docs/release-v2.8.9.md](docs/release-v2.8.9.md)

## 2.8.8 - 本轮处理 Issue #16，并加入澜音 v3 插件支持。

- 详细说明：[docs/release-v2.8.8.md](docs/release-v2.8.8.md)

## 2.8.7 - 本轮处理 GitHub Issues 中可复现、可验证的三项问题。

- 详细说明：[docs/release-v2.8.7.md](docs/release-v2.8.7.md)

## 2.8.6 - 插件 Host 的 `http.request` 现在会把对象请求体序列化为 JSON，并补上 `Content-Type: application/json`；`URLSearchParams` 继续按表单发送。

- 详细说明：[docs/release-v2.8.6.md](docs/release-v2.8.6.md)

## 2.8.5 - Worker 沙箱把 `globalThis.window` 直接指向 Worker 全局。运行时初始化把这种环境当成浏览器，导致 LX 和 MusicFree 的 Worker 在发送 `active` 前停住。

- 详细说明：[docs/release-v2.8.5.md](docs/release-v2.8.5.md)

## 2.8.4 - MusicFree 仓库改为无版本文件名后，目录仍按旧文件名推导 ID，导致 QQ 音乐等音源提示「目录和文件 ID 不一致」。现在目录与下载文件使用同一套平台 ID，QQ 音乐 v1.9.38 可正常出现在「常用平台」并进入安装确认。

- 详细说明：[docs/release-v2.8.4.md](docs/release-v2.8.4.md)

## 2.8.3 - 歌曲页从深蓝背景改为与歌词页相同的浅色模糊封面背景。

- 详细说明：[docs/release-v2.8.3.md](docs/release-v2.8.3.md)

## 2.8.2 - 修正 LX 工作线程只暴露局部 `window` 对象的问题。此前 `window.setInterval` 等 API 缺失，HelloWorld 等音源会在初始化阶段报 `is not a function`。

- 详细说明：[docs/release-v2.8.2.md](docs/release-v2.8.2.md)

## 2.8.1 - 修正 Ceru v2 / LX 文件被误当作 MusicFree 脚本适配的问题。此前兼容层会按 `.js` 文件名把所有文件改成 `musicfree.custom.*`，导致目录 ID 与文件 ID 不一致，酷狗等音源无法下载。

- 详细说明：[docs/release-v2.8.1.md](docs/release-v2.8.1.md)

## 2.8.0 - 默认开启“与其他应用同时播放”开关。

- 详细说明：[docs/release-v2.8.0.md](docs/release-v2.8.0.md)

## 2.7.10 - 旧更新逻辑复用音乐下载器，把 APK 插入 `content://media/external/audio/media`；OriginOS 6 按 MIME 严格拒绝 APK。

- 详细说明：[docs/release-v2.7.10.md](docs/release-v2.7.10.md)

## 2.7.9 - Android 改用应用内 OAuth 登录页，不再依赖系统浏览器把 `cerumusic://oauth/callback` 交回应用。

- 详细说明：[docs/release-v2.7.9.md](docs/release-v2.7.9.md)

## 2.7.8 - 设置 → 播放新增开关，默认开启。

- 详细说明：[docs/release-v2.7.8.md](docs/release-v2.7.8.md)

## 2.7.7 - 支持在线插件直链、GitHub 页面链接转 raw，以及 MusicFree 订阅 JSON。

- 详细说明：[docs/release-v2.7.7.md](docs/release-v2.7.7.md)

## 2.7.6 - 正式版现在会被识别为高于同数字测试版：`2.7.5` > `2.7.5-playlist.2`。

- 详细说明：[docs/release-v2.7.6.md](docs/release-v2.7.6.md)

## 2.7.5 - 歌单内可直接搜索歌名、歌手或专辑；搜索结果不影响原歌单顺序和内容。

- 详细说明：[docs/release-v2.7.5.md](docs/release-v2.7.5.md)

## 2.7.4 - “扫描文件夹 / 下载位置”采用并排圆角按钮，直接调用系统目录选择。

- 详细说明：[docs/release-v2.7.4.md](docs/release-v2.7.4.md)

## 2.7.3 - 音质、新建歌单、删除下载等入口：一次点击只执行一次，但 Vue 入场结束后旧 CSS keyframe 又重新启动，使弹层回跳约 28px，看起来像打开两遍。

- 详细说明：[docs/release-v2.7.3.md](docs/release-v2.7.3.md)

## 2.7.2 - 播放页手动选择音质后不再显示回「自动」；所选档位会继续传给音源插件并保存到设置。

- 详细说明：[docs/release-v2.7.2.md](docs/release-v2.7.2.md)

## 2.7.1 - 移除路由每次切换都会触发的 `window.scrollTo(0, 0)`。页面使用自己的滚动容器，这个窗口滚动没有必要，而且会带来额外排版。

- 详细说明：[docs/release-v2.7.1.md](docs/release-v2.7.1.md)

## 2.7.0 - 自动更新不再只检查 `sourceUrl`。本地文件安装的插件现在使用独立的 `updateUrl`，同样参与启动检查和「检查全部更新」。

- 详细说明：[docs/release-v2.7.0.md](docs/release-v2.7.0.md)

## 2.6.31 - Tab 切换保留旧页参与短交叉淡入，不再先移除旧页导致只剩背景的空帧。

- 详细说明：[docs/release-v2.6.31.md](docs/release-v2.6.31.md)

## 2.6.30 - 跟随系统字体现在同时应用到播放器两行歌词和全屏歌词，不再回退成歌词单独的衬线字体。

- 详细说明：[docs/release-v2.6.30.md](docs/release-v2.6.30.md)

## 2.6.29 - 播放器时钟改用单调本地时钟推进，`timeupdate` 不再每 250ms 把时间回写造成歌词锯齿；倍速按 `playbackRate` 推进。

- 详细说明：[docs/release-v2.6.29.md](docs/release-v2.6.29.md)

## 2.6.28 - 发现页音源弹层增加 `80vh` 回退，在不支持 `dvh` 的旧 WebView 上仍能限制高度。

- 详细说明：[docs/release-v2.6.28.md](docs/release-v2.6.28.md)

## 2.6.27 - 删除「登录音乐平台」Sheet、平台账号状态、平台歌单目录和公开链接导入界面。

- 详细说明：[docs/release-v2.6.27.md](docs/release-v2.6.27.md)

## 2.6.26 - **网易云**：保留账号歌单目录读取；`account/get` 确认身份 → `user/playlist` 读取目录 → `v6/playlist/detail` 读取有序曲目 → `song/detail` 补全详情页缺失曲目。

- 详细说明：[docs/release-v2.6.26.md](docs/release-v2.6.26.md)

## 2.6.25 - 本次修复登录入口和会话保存，补充网易云平台歌单读取/导入，并实装 WebDAV 双向同步与平板布局；其他平台歌单仍不伪造成功结果。

- 详细说明：[docs/release-v2.6.25.md](docs/release-v2.6.25.md)

## 2.6.24 - 酷狗默认打开官方手机登录专页，不再进入整站首页；保留官方协议确认、手机号/账号和验证码流程。

- 详细说明：[docs/release-v2.6.24.md](docs/release-v2.6.24.md)

## 2.6.23 - 同步页对齐既有方案的信息层级：澜音云卡、服务列表、WebDAV配置摘要、备份模式和绿色“添加连接”。大段技术说明移到帮助，配置表单移到弹层；显式目录授权与HTTP风险确认保留。

- 详细说明：[docs/release-v2.6.23.md](docs/release-v2.6.23.md)

## 2.6.22 - 删除独立“账号与服务”页及“我的”工具区的重复入口；旧 `/accounts` 链接转到“我的”并打开平台选择。

- 详细说明：[docs/release-v2.6.22.md](docs/release-v2.6.22.md)

## 2.6.21 - **账号与服务中心**：可以选择澜音、QQ音乐、酷狗、酷我、网易云等；按音源实际声明开放账号入口。支持已声明且注册动作的 v2 音源 Native/Web 登录界面、公开账号摘要和退出，来源会话隔离。

- 详细说明：[docs/release-v2.6.21.md](docs/release-v2.6.21.md)

## 2.6.19 - 修复 Android 12 / WebView Chrome 99 日志中的 `AbortSignal.throwIfAborted is not a function`，避免榜单和音源 HTTP 请求在发出前失败。

- 详细说明：[docs/release-v2.6.19.md](docs/release-v2.6.19.md)

## 2.6.17 - 本次包含自 v2.6.14 以来的 QQ 音乐式布局、播放器交互及更新提示改进。

- 详细说明：[docs/release-v2.6.17.md](docs/release-v2.6.17.md)

## 2.6.14 - 用 MediaStore 扫描：mp3 / flac / m4a / aac / ogg / wav 等系统能识别的音频都会列出来，

- 详细说明：[docs/release-v2.6.14.md](docs/release-v2.6.14.md)

## 2.6.13 - 岛上应出现当前歌词行，随时间逐行变化（每行变化都会刷新，不必等整段）。

- 详细说明：[docs/release-v2.6.13.md](docs/release-v2.6.13.md)

## 2.6.12 - 通知/媒体卡片上的标题会变成当前歌词行（这是这套兼容方案的工作方式，歌名在副标题）。

- 详细说明：[docs/release-v2.6.12.md](docs/release-v2.6.12.md)

## 2.6.11 - 默认开启详细日志：`console.log / info / debug` 都会写进运行日志，不再只有错误。

- 详细说明：[docs/release-v2.6.11.md](docs/release-v2.6.11.md)

## 2.6.10 - `source=plugin(按歌名重搜)`：兜底成功，岛上有歌词了。

- 详细说明：[docs/release-v2.6.10.md](docs/release-v2.6.10.md)

## 2.6.9 - **发现**：连按两次才退出应用（中间会有一次「再按一次退出应用」的提示）。

- 详细说明：[docs/release-v2.6.9.md](docs/release-v2.6.9.md)

## 2.6.8 - **作用范围**：改成界面 + 歌词一起换。选一次，标题、正文、按钮、设置项、播放页、全屏歌词全部跟着变。

- 详细说明：[docs/release-v2.6.8.md](docs/release-v2.6.8.md)

## 2.6.7 - 原生 `MediaPlaybackService` 现在记录当前曲目标识（`songKey`），换歌后的第一帧进度直接采纳并重置时间轴，不再走「禁止倒退」判断。

- 详细说明：[docs/release-v2.6.7.md](docs/release-v2.6.7.md)

## 2.6.6 - 支持从公网 HTTP(S) 链接或本地文件安装洛雪 LX 音源，并保留澜音 v2 插件支持。

- 详细说明：[docs/release-v2.6.6.md](docs/release-v2.6.6.md)

## 2.6.5 - 输入完整歌名时只给同名/同名开头的结果，不再把「歌名里带这个字」的几十首一起列出来。

- 详细说明：[docs/release-v2.6.5.md](docs/release-v2.6.5.md)

## 2.6.4 - 进度条、歌词、迷你播放器都只显示本次的目标位置（新歌就是 0），不读 `audio.currentTime`；

- 详细说明：[docs/release-v2.6.4.md](docs/release-v2.6.4.md)

## 2.6.3 - **Lyricon / SuperLyric 系**（HyperOS、ColorOS 等 ROM 里那些支持逐字歌词的歌词组件）：读 `RichLyricLine.words` 做逐字填充，**现在会跟着唱**；

- 详细说明：[docs/release-v2.6.3.md](docs/release-v2.6.3.md)

## 2.6.2 - 当前行按 `sungCharCount` 拆成一个个字符的 span，唱到哪亮到哪

- 详细说明：[docs/release-v2.6.2.md](docs/release-v2.6.2.md)

## 2.6.1 - versionCode 24019，versionName 2.6.1

- 详细说明：[docs/release-v2.6.1.md](docs/release-v2.6.1.md)

## 2.6.0 - **主用线路**：默认 `ghfast`（ghfast.top）

- 详细说明：[docs/release-v2.6.0.md](docs/release-v2.6.0.md)

## 2.5.7 - 顶部：抓手 + 标题「播放设置」+ 音源信息，固定不动；

- 详细说明：[docs/release-v2.5.7.md](docs/release-v2.5.7.md)

## 2.5.6 - 封面由 33vh 放大到 37vh（412×907 上是 330px），把竖屏长出来的高度用掉，不再堆在底部；

- 详细说明：[docs/release-v2.5.6.md](docs/release-v2.5.6.md)

## 2.5.5 - 歌词窗固定高度：当前句最多两行（长句换行、超出省略），下一句单行省略，任何长度的歌词都不会把页面撑开；

- 详细说明：[docs/release-v2.5.5.md](docs/release-v2.5.5.md)

## 2.5.4 - 当前句最多两行，长句自动换行并保留省略，不会再撑开页面；

- 详细说明：[docs/release-v2.5.4.md](docs/release-v2.5.4.md)

## 2.5.3 - 封面、标题、进度、控制、次级操作改为**顶部锚定**，彼此间距固定 18–22px，不再随屏幕高度拉开。

- 详细说明：[docs/release-v2.5.3.md](docs/release-v2.5.3.md)

## 2.5.2 - App 的默认封面原来只是一张灰白渐变占位图，任何没有封面的歌单、榜单、歌曲都会显示成一块空白。

- 详细说明：[docs/release-v2.5.2.md](docs/release-v2.5.2.md)

## 2.5.1 - 375×667 的小屏不溢出、不做无效压缩；

- 详细说明：[docs/release-v2.5.1.md](docs/release-v2.5.1.md)

## 2.5.0 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.5.0.md](docs/release-v2.5.0.md)

## 2.4.9 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.9.md](docs/release-v2.4.9.md)

## 2.4.8 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.8.md](docs/release-v2.4.8.md)

## 2.4.7 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.7.md](docs/release-v2.4.7.md)

## 2.4.6 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.6.md](docs/release-v2.4.6.md)

## 2.4.5 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.5.md](docs/release-v2.4.5.md)

## 2.4.4 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.4.md](docs/release-v2.4.4.md)

## 2.4.3 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.3.md](docs/release-v2.4.3.md)

## 2.4.2 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.2.md](docs/release-v2.4.2.md)

## 2.4.1 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.1.md](docs/release-v2.4.1.md)

## 2.4.0 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.4.0.md](docs/release-v2.4.0.md)

## 2.3.1-mobile.47 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.47.md](docs/release-v2.3.1-mobile.47.md)

## 2.3.1-mobile.46 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.46.md](docs/release-v2.3.1-mobile.46.md)

## 2.3.1-mobile.45 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.45.md](docs/release-v2.3.1-mobile.45.md)

## 2.3.1-mobile.44 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.44.md](docs/release-v2.3.1-mobile.44.md)

## 2.3.1-mobile.43 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.43.md](docs/release-v2.3.1-mobile.43.md)

## 2.3.1-mobile.42 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.42.md](docs/release-v2.3.1-mobile.42.md)

## 2.3.1-mobile.41 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.41.md](docs/release-v2.3.1-mobile.41.md)

## 2.3.1-mobile.40 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.40.md](docs/release-v2.3.1-mobile.40.md)

## 2.3.1-mobile.39 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.39.md](docs/release-v2.3.1-mobile.39.md)

## 2.3.1-mobile.38 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.38.md](docs/release-v2.3.1-mobile.38.md)

## 2.3.1-mobile.37 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.37.md](docs/release-v2.3.1-mobile.37.md)

## 2.3.1-mobile.36 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.36.md](docs/release-v2.3.1-mobile.36.md)

## 2.3.1-mobile.35 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.35.md](docs/release-v2.3.1-mobile.35.md)

## 2.3.1-mobile.34 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.34.md](docs/release-v2.3.1-mobile.34.md)

## 2.3.1-mobile.33 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.33.md](docs/release-v2.3.1-mobile.33.md)

## 2.3.1-mobile.32 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.32.md](docs/release-v2.3.1-mobile.32.md)

## 2.3.1-mobile.31 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.31.md](docs/release-v2.3.1-mobile.31.md)

## 2.3.1-mobile.30 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.30.md](docs/release-v2.3.1-mobile.30.md)

## 2.3.1-mobile.29 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.29.md](docs/release-v2.3.1-mobile.29.md)

## 2.3.1-mobile.28 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.28.md](docs/release-v2.3.1-mobile.28.md)

## 2.3.1-mobile.27 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.27.md](docs/release-v2.3.1-mobile.27.md)

## 2.3.1-mobile.26 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.26.md](docs/release-v2.3.1-mobile.26.md)

## 2.3.1-mobile.25 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.25.md](docs/release-v2.3.1-mobile.25.md)

## 2.3.1-mobile.24 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.24.md](docs/release-v2.3.1-mobile.24.md)

## 2.3.1-mobile.23 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.23.md](docs/release-v2.3.1-mobile.23.md)

## 2.3.1-mobile.22 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.22.md](docs/release-v2.3.1-mobile.22.md)

## 2.3.1-mobile.21 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.21.md](docs/release-v2.3.1-mobile.21.md)

## 2.3.1-mobile.20 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.20.md](docs/release-v2.3.1-mobile.20.md)

## 2.3.1-mobile.19 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.19.md](docs/release-v2.3.1-mobile.19.md)

## 2.3.1-mobile.18 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.18.md](docs/release-v2.3.1-mobile.18.md)

## 2.3.1-mobile.17 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.17.md](docs/release-v2.3.1-mobile.17.md)

## 2.3.1-mobile.16 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.16.md](docs/release-v2.3.1-mobile.16.md)

## 2.3.1-mobile.15 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.15.md](docs/release-v2.3.1-mobile.15.md)

## 2.3.1-mobile.14 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.14.md](docs/release-v2.3.1-mobile.14.md)

## 2.3.1-mobile.13 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.13.md](docs/release-v2.3.1-mobile.13.md)

## 2.3.1-mobile.12 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.12.md](docs/release-v2.3.1-mobile.12.md)

## 2.3.1-mobile.11 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.11.md](docs/release-v2.3.1-mobile.11.md)

## 2.3.1-mobile.10 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.10.md](docs/release-v2.3.1-mobile.10.md)

## 2.3.1-mobile.9 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.9.md](docs/release-v2.3.1-mobile.9.md)

## 2.3.1-mobile.8 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.8.md](docs/release-v2.3.1-mobile.8.md)

## 2.3.1-mobile.7 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.7.md](docs/release-v2.3.1-mobile.7.md)

## 2.3.1-mobile.6 - 基于 [timeshiftsauce/CeruMusic](https://github.com/timeshiftsauce/CeruMusic) v2.3.1 移植的 Android 应用。

- 详细说明：[docs/release-v2.3.1-mobile.6.md](docs/release-v2.3.1-mobile.6.md)

## 2.3.1-mobile.5 - **LrcLib**：按曲名 + 歌手搜索同步歌词

- 详细说明：[docs/release-v2.3.1-mobile.5.md](docs/release-v2.3.1-mobile.5.md)

## 2.3.1-mobile.4 - 修复 Android 状态栏颜色和图标不跟随应用主题的问题

- 详细说明：[docs/release-v2.3.1-mobile.4.md](docs/release-v2.3.1-mobile.4.md)

## 2.3.1-mobile.3 - 底部导航新增独立「歌单」Tab

- 详细说明：[docs/release-v2.3.1-mobile.3.md](docs/release-v2.3.1-mobile.3.md)

## 2.3.1-mobile.2 - 修复开启 VPN / 代理时，插件链接被误判为「本机、回环或局域网地址」而无法导入的问题

- 详细说明：[docs/release-v2.3.1-mobile.2.md](docs/release-v2.3.1-mobile.2.md)

## 2.3.1-mobile.1 - 文件：`CeruMusic-Mobile-v2.3.1-mobile.1.apk`

- 详细说明：[docs/release-v2.3.1-mobile.1.md](docs/release-v2.3.1-mobile.1.md)
