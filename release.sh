#!/bin/bash
# ============================================================================
# 澜音plus 一键发版脚本（参考知识库《歌词配词》项目的 release.sh）
#
# 用法：
#   ./release.sh                         # 自动升版本号（2.9.2 → 2.9.3）
#   ./release.sh "修好了XX"               # 自动升版本号 + 一句话说明
#   ./release.sh 2.9.4 "修好了XX"         # 指定版本号 + 说明
#
# ★ 为什么要有这个脚本：
#   之前手动发版漏过「升版本号」——装机时提示「手机已有相同版本」，装不上。
#   脚本把容易漏的步骤串起来，失败即停（set -e），不出半成品版本。
#
# 做的事（按顺序）：
#   1. 读当前版本号 +1（或指定版本）
#   2. 先升版本号（build.gradle / package.json）——必须在构建前！
#   3. 构建 Web（npm run build:only，__APP_VERSION__ 此时已是新版本）+ cap sync
#   4. gradle assembleDebug --offline 打包（离线，避免联网卡住）
#   5. 校验签名（必须还是固定 keystore 的 SHA-256，否则中止）
#   6. 复制 APK 到输出目录（默认 ./out/）
#   7. 追加版本管理.md
#   8. git commit
#   9. 输出校验报告
#
# 可配置项（全部走环境变量，开源用户可直接用）：
#   ANDROID_HOME / ANDROID_SDK_ROOT  Android SDK 路径（默认 $HOME/Android/Sdk）
#   GRADLE                            gradle 可执行文件（默认用 PATH 里的 gradle）
#   CERU_OUT_DIR                      APK 输出目录（默认 $PWD/out）
#   CERU_EXPECT_SIG                   期望的签名证书 SHA-256
#                                    （默认本项目正式签名；置空 CERU_EXPECT_SIG="" 则跳过校验、只提示）
# ============================================================================
set -euo pipefail

cd "$(dirname "$0")"

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$ANDROID_HOME}"
GRADLE="${GRADLE:-gradle}"

OUT_DIR="${CERU_OUT_DIR:-$PWD/out}"
CHANGELOG="$OUT_DIR/澜音plus-版本管理.md"
EXPECT_SIG="${CERU_EXPECT_SIG:-2b54f414c8c6ceb78c7d59a39d34071e01cbc57d1711e8c348a59e03ac8fcecc}"

say() { printf '\033[36m▸\033[0m %s\n' "$*"; }
ok()  { printf '\033[32m✓\033[0m %s\n' "$*"; }
bad() { printf '\033[31m✗\033[0m %s\n' "$*"; }

# ---------- 耗时统计 ----------
# 用法：timed "步骤名" 命令...
# 记录到 TIMINGS（"秒数|步骤名"），最后排序输出最耗时的是哪一步。
declare -a TIMINGS=()
now_s() { date +%s; }
timed() {
  local label="$1"; shift
  local t0 t1 dur
  t0=$(now_s)
  "$@"
  local rc=$?
  t1=$(now_s)
  dur=$((t1 - t0))
  TIMINGS+=("$dur|$label")
  printf '\033[35m⏱\033[0m %s 耗时 %ds\n' "$label" "$dur"
  return $rc
}
show_timings() {
  printf '\n\033[36m──── 耗时统计 ────\033[0m\n'
  local total=0 row dur label
  for row in "${TIMINGS[@]}"; do
    dur="${row%%|*}"; label="${row#*|}"
    total=$((total + dur))
    printf '  %5ds  %s\n' "$dur" "$label"
  done
  printf '  %5ds  %s\n' "$total" "合计"
  printf '\033[36m──────────────────\033[0m\n'
}

# ---------- 0. 前置检查 ----------
mkdir -p "$OUT_DIR" || { bad "输出目录创建失败: $OUT_DIR"; exit 1; }
if [[ "$GRADLE" == */* ]]; then
    [ -x "$GRADLE" ] || { bad "gradle 不存在: $GRADLE"; exit 1; }
else
    command -v "$GRADLE" >/dev/null 2>&1 || { bad "PATH 里找不到 gradle: $GRADLE"; exit 1; }
fi

# ---------- 1. 决定版本号 ----------
CUR_CODE=$(grep -oP 'versionCode\s+\K\d+' android/app/build.gradle | head -1)
CUR_NAME=$(grep -oP 'versionName\s+"\K[^"]+' android/app/build.gradle | head -1)
[ -n "$CUR_CODE" ] && [ -n "$CUR_NAME" ] || { bad "读不出当前版本号"; exit 1; }

NEW_CODE=$((CUR_CODE + 1))
# 递增最后一段：2.9.2 → 2.9.3（原来用 $1.$2+1 会错误变成 2.10）
bump_last() { printf '%s' "$1" | awk -F. 'BEGIN{OFS="."} {$(NF)=$NF+1; print}'; }
NOTE=""
if [ $# -ge 1 ] && [ -n "${1:-}" ]; then
    if printf '%s' "$1" | grep -qE '^[0-9]+(\.[0-9]+)*$'; then
        NEW_NAME="$1"
        NOTE="${2:-}"
    else
        NEW_NAME=$(bump_last "$CUR_NAME")
        NOTE="$1"
    fi
else
    NEW_NAME=$(bump_last "$CUR_NAME")
fi

say "当前版本 $CUR_NAME (code $CUR_CODE) → 新版本 $NEW_NAME (code $NEW_CODE)"

# ---------- 2. 先升版本号（必须在构建前） ----------
sed -i "s/versionCode $CUR_CODE/versionCode $NEW_CODE/" android/app/build.gradle
sed -i "s/versionName \"$CUR_NAME\"/versionName \"$NEW_NAME\"/" android/app/build.gradle
# package.json 的 version 同步（README: __APP_VERSION__ 构建时注入，先改再构建）
sed -i "s/\"version\": \"$CUR_NAME\"/\"version\": \"$NEW_NAME\"/" package.json
grep -q "versionCode $NEW_CODE" android/app/build.gradle || { bad "改 versionCode 失败"; exit 1; }
grep -q "versionName \"$NEW_NAME\"" android/app/build.gradle || { bad "改 versionName 失败"; exit 1; }
grep -q "\"version\": \"$NEW_NAME\"" package.json || { bad "改 package.json 失败"; exit 1; }
ok "版本号已更新（build.gradle + package.json）"

# ---------- 3. 构建 Web + 同步（此时 __APP_VERSION__ 已是新版本） ----------
say "构建 Web 资源…"
T0=$(now_s)
if ! npm run build:only > /tmp/ceru-release-web.log 2>&1; then
    bad "Web 构建失败"; tail -20 /tmp/ceru-release-web.log; exit 1;
fi
TIMINGS+=("$(( $(now_s) - T0 ))|Web 构建 (vite build)")
printf '\033[35m⏱\033[0m Web 构建耗时 %ds\n' "$(( $(now_s) - T0 ))"

T0=$(now_s)
if ! npx cap sync android > /tmp/ceru-release-sync.log 2>&1; then
    bad "cap sync 失败"; tail -20 /tmp/ceru-release-sync.log; exit 1;
fi
TIMINGS+=("$(( $(now_s) - T0 ))|cap sync")
ok "Web 资源已同步到 Android"

# ---------- 4. 打包（--offline，避免联网拉依赖卡住） ----------
say "打包中…"
T0=$(now_s)
BUILD_LOG=$(mktemp)
if ! (cd android && "$GRADLE" :app:assembleDebug --console=plain --offline > "$BUILD_LOG" 2>&1); then
    bad "打包失败，gradle 输出："
    grep -vE "license|License|WARNING|^$" "$BUILD_LOG" | tail -25
    rm -f "$BUILD_LOG"
    exit 1
fi
rm -f "$BUILD_LOG"
TIMINGS+=("$(( $(now_s) - T0 ))|Gradle 打包")
printf '\033[35m⏱\033[0m Gradle 打包耗时 %ds\n' "$(( $(now_s) - T0 ))"
APK=android/app/build/outputs/apk/debug/app-debug.apk
[ -f "$APK" ] || { bad "APK 没生成"; exit 1; }
APK_SIZE=$(du -h "$APK" | cut -f1)
ok "打包完成 ($APK_SIZE)"

# ---------- 5. 校验签名（最容易漏的一步） ----------
APKSIGNER=$(ls "$ANDROID_HOME"/build-tools/*/apksigner 2>/dev/null | tail -1)
if [ -n "$APKSIGNER" ]; then
    SIG=$("$APKSIGNER" verify --print-certs "$APK" 2>/dev/null \
          | grep -oP 'SHA-256 digest:\s*\K[0-9a-fA-F]{64}' | head -1)
    if [ -z "$EXPECT_SIG" ]; then
        say "未设置期望签名指纹（CERU_EXPECT_SIG 为空），跳过签名校验"
        say "当前签名：${SIG:-未知}（用自有 keystore 时请自行确认可覆盖安装）"
    elif [ "$SIG" != "$EXPECT_SIG" ]; then
        bad "签名不对！期望 $EXPECT_SIG，实际 $SIG"
        bad "换签名会装不上，已中止（APK 未复制）"
        exit 1
    else
        ok "签名校验通过（可覆盖安装）"
    fi
else
    bad "找不到 apksigner，中止"; exit 1
fi

# ---------- 6. 复制 APK ----------
APK_NAME="澜音plus-$NEW_NAME.apk"
cp "$APK" "$OUT_DIR/$APK_NAME"
MD5=$(md5sum "$OUT_DIR/$APK_NAME" | awk '{print $1}')
ok "已复制 → $OUT_DIR/$APK_NAME"
ok "MD5 $MD5"

# ---------- 7. 追加版本管理.md ----------
# 攫取改动统计要在 git commit 之前（commit 后 diff 变空）
DIFF_STAT=$(git --no-pager diff --stat HEAD 2>/dev/null | tail -20 || true)
[ -n "$DIFF_STAT" ] || DIFF_STAT="（无代码改动）"

{
  echo ""
  echo "---"
  echo ""
  echo "## $NEW_NAME（versionCode $NEW_CODE）"
  echo ""
  echo "**日期**：$(date '+%Y-%m-%d %H:%M')"
  echo "**产物**：\`$APK_NAME\`（$APK_SIZE，MD5 \`$MD5\`）"
  echo "**包名**：com.ceru.music.mobile.plus（可与原版并存）"
  echo "**签名**：\`${EXPECT_SIG:-$SIG}\`（未变，可覆盖旧版 plus）"
  if [ -n "$NOTE" ]; then
    echo ""
    echo "### 本次改动"
    echo ""
    echo "$NOTE"
  fi
  echo ""
  echo "### 改动文件"
  echo ""
  echo '```'
  echo "$DIFF_STAT"
  echo '```'
} >> "$CHANGELOG"
ok "版本管理.md 已追加"

# ---------- 8. git commit ----------
git add -A
if git diff --cached --quiet; then
    say "没有代码改动，跳过提交"
else
    MSG="$NEW_NAME"
    [ -n "$NOTE" ] && MSG="$NEW_NAME：$(echo "$NOTE" | head -1)"
    git commit -q -m "$MSG" || { bad "git commit 失败"; exit 1; }
    COMMIT=$(git rev-parse --short HEAD)
    ok "已提交 $COMMIT"
fi

# ---------- 9. 报告 ----------
echo ""
echo "════════════════════════════════════════"
ok "发布完成"
echo "════════════════════════════════════════"
printf '  版本    : %s (code %s)\n' "$NEW_NAME" "$NEW_CODE"
printf '  APK     : %s\n' "$OUT_DIR/$APK_NAME"
printf '  大小    : %s\n' "$APK_SIZE"
printf '  MD5     : %s\n' "$MD5"
if [ -n "$EXPECT_SIG" ]; then
    printf '  签名    : %s… (已校验)\n' "${EXPECT_SIG:0:8}"
else
    printf '  签名    : %s… (未校验)\n' "${SIG:0:8}"
fi
printf '  文档    : %s\n' "$CHANGELOG"
show_timings
echo ""
echo "  安装：点交付卡片，或 adb install -r \"$OUT_DIR/$APK_NAME\""
echo ""
