# 澜音plus（CeruMusic-Mobile-Plus）开源检查清单

> 面向 lead 审阅。生成时间：2026-12-17；仓库：`/root/workspace/CeruMusic-Mobile`
> 目标仓库：https://github.com/zeroyong/CeruMusic-Mobile-Plus
> **当前 origin remote 已指向 `zeroyong/CeruMusic-Mobile-Plus`，尚未 push；`upstream` 保留原项目地址用于跟随上游。**
> 详细结论见项目笔记 `66. 档案：开源准备与隐私审查.md`。

## A. 阻塞项（不解决就不能开源）

- [x] **A1. `android/keystore/debug.keystore` 出库** ✅ 已完成
      - 该文件在提交 `9335b2a` 被引入，**当前已从 git 索引移除**（`git status` 显示 `D` + `??`，
        文件仍在本地磁盘但不再被跟踪）。
      - lead 已同时补上 `.gitignore` 规则 `android/keystore/`、`*.keystore`、`*.jks` ✅。
      - 遗留：历史 pack 里仍可检出该 blob，是否重写历史见 A5（**非必须**）。
- [x] **A2. 源码里剩余的旧仓库地址** ✅ 已完成
      - lead 已改好 `Settings.vue` / `updater.ts` / `update-mirror.ts` / `Update.vue` / `lyrics/cloud.ts` / README / LICENSE
      - 收尾批次已改好 `scripts/` 下 5 处：`scripts/release.mjs:278`、`scripts/test-update.mjs:13,18`、`scripts/test-app-update-version.mjs:8,13`
      - 另已把 `docs/` 历史发布文档与根目录 md 里的旧仓库名统一改写为 `zeroyong/CeruMusic-Mobile-Plus`
      - 全量搜索旧仓库昵称已无残留（仅 `upstream` remote 保留原项目地址，用于跟随上游）
- [x] **A3. 第三方插件元数据快照的授权口径确认** ✅ 已按「保留 + 来源标注」处理
      - 说明文件：`src/core/plugin/THIRD_PARTY_METADATA.md`（JSON 无法加注释，故同目录新建说明文件）
      - `src/core/plugin/catalogManifests.ts` 顶部已加来源注释块
      - README 新增「第三方内容与致谢」一节
      - 数据一条未删，只做来源标注与归属声明
      - `src/core/plugin/musicfree-manifests.json`（64 KB，114 个 platform 条目）、
        `musicfree-seed.json`、`catalogManifests.ts`、`ceru3-seed.json`（55 条）打包了
        **他人插件的元数据**（平台名、作者名、版本号、keys 列表、官方 URL）。
      - 判断：**元数据本身不构成代码侵权**（不是他人插件源码，是清单字段快照），
        但集中罗列他人插件作者名/版本有「未授权聚合他人作品信息」的观感风险。
      - 建议（lead 三选一）：
        1. **保留 + 加来源标注**（推荐，最低成本）：文件头加注释说明来源
           （MusicFree 公开插件市场 / `hebijunge/musicfree-plugins`）与抓取时间，
           README「许可与致谢」声明「不含任何插件代码，仅元数据」。
        2. **改为运行时下载**（最干净）：种子只留 ID + 官方 URL。
        3. 脱敏：删除 author 字段。
      - 已确认**没有**打包第三方插件源码：`public/plugin-runtime/musicfree-libraries.js`（493 KB）、
        `sandbox.js`（260 KB）等运行时来自 npm 依赖 `@shiqianjiang/ceru-plugin-core` 与
        axios/crypto-js/cheerio/he/big-integer/qs，已被 `.gitignore` 排除，不入库。
- [x] **A4. `release.sh` 的本机路径与正式签名指纹** ✅ 已可移植化
      - `ANDROID_HOME` / `ANDROID_SDK_ROOT` 改为读环境变量（默认 `$HOME/Android/Sdk`）
      - `OUT_DIR` 改为 `CERU_OUT_DIR` 可配置（默认 `$PWD/out`）
      - `EXPECT_SIG` 改为 `CERU_EXPECT_SIG` 可配置（默认值保留原正式指纹；置空则只提示不中止）
      - `GRADLE` 改为 `GRADLE` 环境变量可配置（默认用 PATH 里的 `gradle`）
      - 脚本行为逻辑（版本 bump → 构建 → 签名校验 → 复制 APK → 写版本管理.md → git commit）未变
- [ ] **A5. 决定是否重写历史**
      - 历史中除字体二进制（`public/fonts/*.woff2`，约 2.1 MB，v2.9.8 已删）外，
        **无任何凭据/个人信息泄露**（`git log --all -p` 全文搜过密码/密钥/token/Cookie/路径）。
      - 因此 **不是必须**，但若要彻底清掉字体二进制与 debug keystore，
        用 `git filter-repo --path public/fonts --invert-paths --path android/keystore --invert-paths`
        后 `git gc --aggressive`（当前仅 16 个提交，改写成本低，hash 会变）。

## B. 建议项（可后补）

- [ ] **B1. `.gitignore` 再补几项**（lead 已加 `android/keystore/`、`*.keystore`、`*.jks` ✅）：
      建议再加 `*.p12`、`*.pem`、`*.key`、`.env`、`.env.*`、`*.log`、`t_*.mts`
- [ ] **B2. `docs/` 里 130 份发版文档** 引用旧仓库链接 —— 属历史事实链接，风险低；
      `CHANGELOG.md` 顶部已加说明「2.9.11 及更早版本发布在旧仓库」，可保持
- [ ] **B3. `scripts/*.png`（6 张测试截图，1.5 MB）** 非必要产物，可删或移到 `docs/`
- [ ] **B4. `CHANGELOG.md`** ✅ 已新建（117 个版本条目 + 2.9.12–2.9.18 补充条目）
- [ ] **B5. `CONTRIBUTING.md`** ✅ 已新建（环境要求、从零构建、提交规范、插件安全红线、发版）
- [ ] **B6. `SECURITY.md`** ✅ 已新建（漏洞报告渠道、支持版本、响应时限）
- [ ] **B7. `.github/`** ✅ 已新建（CI workflow：vue-tsc + build:only；Issue/PR 模板 ×3）
- [ ] **B8. 补 tag**：当前只有 `v2.9.2`，落后于实际 2.9.18
- [ ] **B9. README 复核**：字体段已更新为「系统默认/等宽/自定义字体（SAF）」✅；
      「随包提供 55 个 v3 目录条目」已核对**正确**；
      建议补 Linux 构建写法（`./gradlew assembleRelease`）与 JDK 17 说明
- [ ] **B10. 提交作者** `CeruPlus Builder <ceruplus@local.dev>` 为伪邮箱，可保留

## C. 已核查确认无问题

- [x] 无真实姓名 / 手机号 / 身份证 / QQ / 微信号 / 住址
- [x] 无个人账号密码、Cookie、OAuth token、私钥（`client_id` 为公开 OIDC 客户端标识，非密钥）
- [x] 无 `.env`、无 `local.properties`、无 `keystore.properties` 入库
- [x] 无 APK、无 `dist/`、无 `android/app/build/`、无 `assets/public/` 入库
- [x] 无 `t_*.mts`、`debug-check.mjs` 入库
- [x] 历史无「先提交后删除」的敏感内容泄露
- [x] 仓库体积 7.3 MB（pack），无异常大二进制
- [x] LICENSE 为 AGPL-3.0-only，与上游 `timeshiftsauce/CeruMusic` **逐字一致**（已核对上游原文）；
      当前版权行已同时署名上游（时迁酱）与二开作者（躬行小舟）✅

## D. 本轮已执行的动作

- [x] README 版本号 v2.9.2 → **v2.9.18**（其余 README 改动为 lead 侧并发修改，已保留）
- [x] 新建并 `git add`：`CHANGELOG.md`、`CONTRIBUTING.md`、`SECURITY.md`、`.github/**`、
      `OPEN_SOURCE_CHECKLIST.md`（**未 commit**，由 lead 统一提交）
- [x] `android/keystore/debug.keystore` 已从索引移除（由 lead 侧操作）

> 约束：本轮未 push、未改 remote、未 commit、未改 `build.gradle`/`package.json`/`release.sh`、
> 未执行任何构建（未跑 npm build / vite build / gradle）。
