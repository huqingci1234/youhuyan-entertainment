<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '@/components/Icon.vue'
import OptionSheet from '@/components/OptionSheet.vue'
import {
  settingsState,
  updateSettings,
  applyCustomFontFamily
} from '@/core/settings'
import { listFonts, pickFontFolder, applyCustomFont, fontFamilyOf, type FontFile } from '@/core/fonts'
import {
  clearHistory,
  clearQueue,
  playerState,
  refreshBackgroundMetadata,
  setMode,
  setQuality
} from '@/core/playback/player'
import { notify, pluginState } from '@/core/plugin/manager'
import { availableQualities, qualityDescription, qualityLabel } from '@/core/quality'
import { authState, displayName, login, logout } from '@/core/auth'
import { downloadSummary, formatDownloadTemplate } from '@/core/downloads'
import { libraryState } from '@/core/library'
import { updateState } from '@/core/updater'
import type { Track } from '@/core/track'
import type { AccentColor, AppFont } from '@/core/settings'
import { confirmAction } from '@/core/confirm'
import { audioCacheSize, clearAudioCache } from '@/core/cache/audioCache'

const router = useRouter()
const route = useRoute()
const appVersion = __APP_VERSION__
const REPO_URL = 'https://github.com/huqingci1234/youhuyan-entertainment'
const UPSTREAM_URL = 'https://github.com/zeroyong/CeruMusic-Mobile-Plus'
const LICENSE_URL = 'https://github.com/huqingci1234/youhuyan-entertainment/blob/main/LICENSE'
const AUTHOR_URL = 'https://space.bilibili.com/2046013021'
const REWARD_CODE_URL = '/reward.png'
const showRewardCode = ref(false)

const downloads = computed(() => downloadSummary())
const cloudCount = computed(
  () => libraryState.playlists.filter((playlist) => playlist.cloudId).length
)

async function signIn(): Promise<void> {
  try {
    await login()
  } catch (error: any) {
    notify(error?.message ?? '打开登录页失败', 'error')
  }
}

async function signOut(): Promise<void> {
  const ok = await confirmAction({
    title: '退出澜音账号？',
    body: '电脑端的登录状态不受影响，本机歌单与下载仍会保留。',
    confirmText: '退出',
    danger: true
  })
  if (!ok) return
  logout()
  notify('已退出登录')
}

const sections = [
  { id: 'account', label: '账号', icon: 'user', description: '澜音账号与云端歌单' },
  { id: 'appearance', label: '外观', icon: 'image', description: '主题、背景、主题色与字体' },
  { id: 'playback', label: '播放', icon: 'volume', description: '音质、播放行为与混音' },
  { id: 'lyrics', label: '歌词', icon: 'lyrics', description: '字号、偏移、匹配与共享' },
  { id: 'download', label: '下载', icon: 'download', description: '音质、文件名与并发数量' },
  { id: 'data', label: '数据', icon: 'cloud', description: '音源、同步、下载与日志' },
  { id: 'about', label: '关于', icon: 'info', description: '版本、更新与开源信息' }
]

const activeSection = computed(() => {
  const value = String(route.query.section ?? '')
  return sections.some(section => section.id === value) ? value : ''
})
const activeLabel = computed(() => sections.find(section => section.id === activeSection.value)?.label ?? '设置')
const directoryHome = computed(() => !activeSection.value)
const searching = computed(() => Boolean(settingsQuery.value.trim()))

function jumpTo(id: string): void {
  settingsQuery.value = ''
  searchOpen.value = false
  void router.push({ path: '/settings', query: { section: id } })
}

function goBack(): void {
  if (activeSection.value) {
    if (window.history.state?.back) router.back()
    else void router.replace('/settings')
  } else {
    router.back()
  }
}

function sectionVisible(id: string): boolean {
  if (searching.value) return groupVisible(id)
  return activeSection.value === id
}

const searchOpen = ref(false)
const settingsQuery = ref('')

function toggleSearch(): void {
  searchOpen.value = !searchOpen.value
  if (!searchOpen.value) settingsQuery.value = ''
}

const ROW_TERMS: Record<string, string> = {
  'account:login': '账号 登录 退出 澜音 云端 歌单',
  'appearance:theme': '外观 主题 跟随系统 浅色 深色 夜间',
  'appearance:background': '背景 自定义 图片 视频 壁纸 遮罩 模糊',
  'appearance:accent': '主题色 强调色 青绿 蓝色 紫色 橙色 配色',
  'playback:quality': '播放 默认音质 音质 自动 最高 无损',
  'playback:mode': '播放模式 顺序播放 列表循环 单曲循环 随机播放',
  'playback:speed': '播放速度 倍速 0.75 1.5 2',
  'lyrics:scale': '歌词字号 字号 大小 特大',
  'appearance:font': '字体 字体族 宋体 楷体 等宽 系统',
  'lyrics:offset': '歌词偏移 延迟 提前 校准 秒',
  'lyrics:show': '显示歌词 歌词',
  'lyrics:currentBold': '当前歌词行加粗 加粗 字重 歌词',
  'lyrics:cloud': '自动匹配云歌词 云歌词 歌词',
  'lyrics:shared': '启用歌词共享 歌词共享 共享',
  'lyrics:sharedTranslation': '共享翻译 翻译 歌词',
  'playback:keepScreenOn': '播放时保持亮屏 亮屏 屏幕',
  'playback:cache': '播放缓存 缓存 流量 离线 重听',
  'playback:cacheClear': '清理播放缓存 缓存 清理 删除 占用',
  'playback:island': '岛歌词 歌词 岛 灵动 锁屏 车载 媒体标题 兼容',
  'playback:headset': '耳机拔出时暂停 耳机 暂停',
  'playback:mix': '与其他应用同时播放 同时播放 混音 音频焦点 其他应用',
  'playback:fallback': '播放失败自动切换音源 音源 失败 切换',
  'playback:swipePlayer': '播放页左右滑动切歌 手势 滑动 切歌',
  'playback:swipeTabs': '主页面左右滑动切换 手势 滑动 页面',
  'download:quality': '下载音质 音质 下载',
  'download:template': '下载文件名 文件名 模板 命名',
  'download:concurrency': '同时下载数量 并发 数量 下载',
  'data:plugins': '音源插件 插件 音源',
  'data:cloud': '云端歌单 歌单 同步 云',
  'data:sync': '同步 WebDAV 备份 恢复 安全凭据 NAS',
  'data:downloads': '下载管理 下载 离线',
  'data:logs': '运行日志 日志',
  'data:verbose': '详细日志 日志 调试',
  'data:clear': '清除播放记录 清除 队列 历史 播放记录',
  'data:reset': '恢复默认设置 恢复 默认 重置',
  'about:scope': '版本 关于 应用 插件协议',
  'about:autoUpdate': '自动检查音源更新 插件 更新',
  'about:update': '检查更新 版本 更新 升级'
}

function show(key: string): boolean {
  const term = settingsQuery.value.trim().toLowerCase()
  if (!term) return true
  return (ROW_TERMS[key] ?? '').toLowerCase().includes(term)
}

function groupVisible(group: string): boolean {
  const term = settingsQuery.value.trim().toLowerCase()
  if (!term) return true
  return Object.entries(ROW_TERMS).some(
    ([key, terms]) => key.startsWith(`${group}:`) && terms.toLowerCase().includes(term)
  )
}

const hasVisibleRows = computed(() => {
  const term = settingsQuery.value.trim().toLowerCase()
  if (!term) return true
  return Object.values(ROW_TERMS).some((terms) => terms.toLowerCase().includes(term))
})

const themes = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' }
] as const

const playModes = [
  { value: 'order', label: '顺序播放' },
  { value: 'repeat-all', label: '列表循环' },
  { value: 'repeat-one', label: '单曲循环' },
  { value: 'shuffle', label: '随机播放' }
] as const

const concurrencies = [1, 2, 3]

const accents: Array<{ value: AccentColor; label: string }> = [
  { value: 'green', label: '青绿' },
  { value: 'blue', label: '蓝色' },
  { value: 'purple', label: '紫色' },
  { value: 'orange', label: '橙色' }
]

const speedOptions = [0.75, 1, 1.25, 1.5, 2]
const offsetOptions = Array.from({ length: 21 }, (_, index) => (index - 10) / 10)
const appFonts: Array<{ value: AppFont; label: string; hint: string }> = [
  { value: 'system', label: '系统默认', hint: '跟随手机 UI 字体，最稳妥' },
  { value: 'mono', label: '等宽', hint: '字距均匀，像歌词本打出来的' },
  { value: 'custom', label: '自定义字体', hint: '使用 SAF 授权文件夹里的 TTF/OTF' }
]

const customFonts = ref<FontFile[]>([])
async function refreshCustomFonts(): Promise<void> {
  customFonts.value = await listFonts()
}
const customFontLabel = computed(() => {
  if (settingsState.fontFamily !== 'custom') return ''
  const id = settingsState.customFontId
  if (!id) return '自定义字体'
  // 外观页那行显示字体「名称」（用户导入时的文件名），不再显示 customFontId（一长串编码）。
  return customFonts.value.find((font) => font.id === id)?.name || '自定义字体'
})

/* ---------- 字体选择面板（风格 B · 黑胶） ---------- */
const baseFonts = appFonts.filter((font) => font.value !== 'custom')
const fontSheetOpen = ref(false)
const fontListExpanded = ref(false)

function isCustomFontActive(id: string): boolean {
  return settingsState.fontFamily === 'custom' && settingsState.customFontId === id
}

// 面板内「预览」只改上方预览区，不写 settings、不改全局字体令牌。
const previewFamily = ref('')
const previewingId = ref('')
const previewStyle = computed<Record<string, string>>(() => ({
  '--preview-font': previewFamily.value ? `'${previewFamily.value}', var(--serif)` : ''
}))

/** 点列表项只在预览区试用：注册 FontFace 后把 family 指向预览区，不动全局设置。 */
async function previewFont(id: string): Promise<void> {
  const family = await applyCustomFont(id)
  if (!family) {
    notify('字体加载失败：该字体的表结构不被 WebView 字体引擎接受（或格式不兼容）。详情见运行日志 FONT 条目', 'error')
    return
  }
  previewingId.value = id
  previewFamily.value = family
}

/** 点右侧「应用」才把字体写到全局设置并关闭面板。 */
function applyFont(id: string): void {
  chooseFont(`custom:${id}`)
}

function openFontSheet(): void {
  fontSheetOpen.value = true
  fontListExpanded.value = false
  // 打开时预览区回显当前已应用的自定义字体；系统/等宽则回到衬线默认。
  previewingId.value = settingsState.fontFamily === 'custom' ? settingsState.customFontId : ''
  previewFamily.value = previewingId.value ? fontFamilyOf(previewingId.value) : ''
  // 黑胶面板走 chooseFont -> applyPick，applyPick 靠 picker.value 分派；
  // 这里同步选中 fontFamily，否则点到字体只会关窗（picker 为 null，无 case 命中）。
  picker.value = 'fontFamily'
  void refreshCustomFonts()
}

function closeFontSheet(): void {
  fontSheetOpen.value = false
  // 关黑胶面板时同步清掉 picker，否则 OptionSheet 的 :open="picker!==null && !fontSheetOpen"
  // 会在面板一关、picker 仍是 fontFamily 时立刻弹出旧的通用长列表。
  // 注意：chooseFont 里 applyPick 已先执行完（字体分支已分派），此处再清不影响应用逻辑。
  picker.value = null
}

/** 复用 applyPick 里既有的字体应用语义（含加载失败兜底、缺字回退）。 */
function chooseFont(value: string): void {
  applyPick(value)
  closeFontSheet()
}

/** 复用 pickFontFolder + refreshCustomFonts，取消与失败处理语义不变。 */
async function importFontFolder(): Promise<void> {
  try {
    const label = await pickFontFolder()
    await refreshCustomFonts()
    if (label) {
      notify(`已选择字体文件夹：${label}`)
      fontListExpanded.value = true
    }
  } catch {
    notify('选择字体文件夹失败，请重试', 'error')
  }
}

const cacheBytes = ref(0)
const cacheSizeLabel = computed(() => {
  const bytes = cacheBytes.value
  if (!bytes) return '暂无缓存 · 播过的歌会自动留在这里'
  const mb = bytes / 1024 / 1024
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`
})

async function refreshCache(): Promise<void> {
  cacheBytes.value = await audioCacheSize()
}

async function clearCache(): Promise<void> {
  if (!cacheBytes.value) return
  await clearAudioCache()
  cacheBytes.value = 0
  notify('播放缓存已清理')
}

/** 岛歌词兼容会影响媒体标题，切换后立刻让原生重算一次。 */
function toggleIslandCompat(): void {
  updateSettings({ islandCompat: !settingsState.islandCompat })
  refreshBackgroundMetadata()
}

onMounted(() => {
  void refreshCache()
  // 外观页字体行要回显字体名称（按 customFontId 查 FontFile.name），进入页面先刷一次列表。
  void refreshCustomFonts()
})

const previewTrack = {
  id: 'preview',
  providerId: 'demo',
  providerName: '示例音源',
  pluginId: '',
  ref: { providerId: 'demo', kind: 'track', id: 'preview' },
  title: '夜曲',
  artist: '周杰伦',
  album: '十一月的萧邦',
  durationMs: 0,
  artwork: '',
  qualities: []
} as unknown as Track

const templatePreview = computed(
  () =>
    formatDownloadTemplate(
      settingsState.downloadFilenameTemplate,
      previewTrack,
      settingsState.downloadQuality || settingsState.quality
    ) + '.mp3'
)

function onTemplateInput(event: Event): void {
  updateSettings({ downloadFilenameTemplate: (event.target as HTMLInputElement).value })
}

const qualities = computed(() => availableQualities())
const qualityHint = computed(() =>
  settingsState.quality ? qualityDescription(settingsState.quality) : '自动取当前歌曲的最高档'
)
const currentQualityLabel = computed(() =>
  settingsState.quality ? qualityLabel(settingsState.quality) : '自动（最高）'
)
const downloadQualityLabel = computed(() =>
  settingsState.downloadQuality ? qualityLabel(settingsState.downloadQuality) : '跟随播放音质'
)
const themeLabel = computed(
  () => themes.find((theme) => theme.value === settingsState.theme)?.label ?? '跟随系统'
)
const modeLabel = computed(
  () => playModes.find((mode) => mode.value === playerState.mode)?.label ?? '列表循环'
)
const speedLabel = computed(
  () =>
    `${Number.isInteger(settingsState.playbackRate) ? settingsState.playbackRate.toFixed(1) : settingsState.playbackRate}×`
)
function stepLyricFont(delta: number): void {
  const next = Math.max(16, Math.min(40, (Number(settingsState.lyricScale) || 24) + delta))
  updateSettings({ lyricScale: next })
}
function onLyricFontInput(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) stepLyricFont(Math.round(value) - (Number(settingsState.lyricScale) || 24))
}
const fontFamilyLabel = computed(() => {
  if (settingsState.fontFamily === 'custom') return customFontLabel.value || '自定义字体'
  return appFonts.find((font) => font.value === settingsState.fontFamily)?.label ?? '系统默认'
})
const lyricOffsetLabel = computed(() =>
    `${settingsState.lyricOffsetMs >= 0 ? '+' : ''}${(settingsState.lyricOffsetMs / 1000).toFixed(1)} 秒`
)
const concurrencyLabel = computed(() => `${settingsState.downloadConcurrency} 个`)
const runningPlugins = computed(() => pluginState.plugins.filter((plugin) => plugin.running).length)

function sectionValue(id: string): string {
  if (id === 'account') return authState.authenticated ? displayName() : '未登录'
  if (id === 'appearance') return themeLabel.value
  if (id === 'playback') return '12 项'
  if (id === 'lyrics') return '6 项'
  if (id === 'download') return '3 项'
  if (id === 'data') return `${pluginState.plugins.length} 个音源`
  return `v${appVersion}`
}

/* ---------- 选择器 ---------- */
type PickOption = { value: string | number; label: string; desc?: string }
type PickerKey =
  | 'theme'
  | 'quality'
  | 'mode'
  | 'speed'
  | 'lyricScale'
  | 'fontFamily'
  | 'lyricOffset'
  | 'downloadQuality'
  | 'concurrency'

const picker = ref<PickerKey | null>(null)

const qualityPickerOptions = computed<PickOption[]>(() => [
  { value: '', label: '自动（最高）', desc: '每次播放都取当前歌曲可用的最高档' },
  ...qualities.value.map((quality) => ({
    value: quality,
    label: qualityLabel(quality),
    desc: qualityDescription(quality)
  }))
])

const downloadPickerOptions = computed<PickOption[]>(() => [
  { value: '', label: '跟随播放音质', desc: '和上面「默认音质」保持一致' },
  ...qualities.value.map((quality) => ({
    value: quality,
    label: qualityLabel(quality),
    desc: qualityDescription(quality)
  }))
])

const pickerMeta = computed<{
  title: string
  sub: string
  options: PickOption[]
  value: string | number
  layout: 'list' | 'chips'
}>(() => {
  switch (picker.value) {
    case 'theme':
      return {
        title: '主题',
        sub: '跟随系统时随手机的深浅色切换',
        options: themes.map((theme) => ({ value: theme.value, label: theme.label })),
        value: settingsState.theme,
        layout: 'list'
      }
    case 'quality':
      return {
        title: '默认音质',
        sub: '没有该档位时自动回退',
        options: qualityPickerOptions.value,
        value: settingsState.quality,
        layout: 'list'
      }
    case 'downloadQuality':
      return {
        title: '下载音质',
        sub: '离线文件保存的档位',
        options: downloadPickerOptions.value,
        value: settingsState.downloadQuality,
        layout: 'list'
      }
    case 'mode':
      return {
        title: '播放模式',
        sub: '播放页底部左侧按钮可快速切换',
        options: playModes.map((mode) => ({ value: mode.value, label: mode.label })),
        value: playerState.mode,
        layout: 'list'
      }
    case 'speed':
      return {
        title: '播放速度',
        sub: '不改变音高',
        options: speedOptions.map((rate) => ({ value: rate, label: `${rate}×` })),
        value: settingsState.playbackRate,
        layout: 'list'
      }
    case 'fontFamily': {
      const base = appFonts
        .filter((font) => font.value !== 'custom')
        .map((font) => ({ value: font.value as string, label: font.label, desc: font.hint }))
      const customOptions: PickOption[] = [
        { value: '__pick_font_folder', label: '选择字体文件夹', desc: '用系统文件管理器选一次，永久授权' },
        ...(customFonts.value.length
          ? customFonts.value.map((font) => ({
              value: `custom:${font.id}`,
              label: `自定义 · ${font.name}`,
              desc: '已授权的字体文件夹'
            }))
          : [{ value: '__no_custom_font', label: '未扫描到字体', desc: '点上面的按钮选择字体文件夹' }])
      ]
      return {
        title: '字体',
        sub: '界面与歌词一起换，缺字时自动兜底',
        options: [...base, ...customOptions],
        value: settingsState.fontFamily === 'custom'
          ? `custom:${settingsState.customFontId}`
          : settingsState.fontFamily,
        layout: 'list'
      }
    }
    case 'lyricOffset':
      return {
        title: '歌词偏移',
        sub: '正数让歌词延后，负数为提前',
        options: offsetOptions.map((seconds) => ({
          value: seconds,
          label: `${seconds > 0 ? '+' : ''}${seconds.toFixed(1)} 秒`
        })),
        value: settingsState.lyricOffsetMs / 1000,
        layout: 'chips'
      }
    case 'concurrency':
      return {
        title: '同时下载数量',
        sub: '同时进行的下载任务上限',
        options: concurrencies.map((count) => ({ value: count, label: `${count} 个` })),
        value: settingsState.downloadConcurrency,
        layout: 'list'
      }
    default:
      return { title: '', sub: '', options: [], value: '', layout: 'list' }
  }
})

function openPicker(key: PickerKey): void {
  picker.value = key
  if (key === 'fontFamily') void refreshCustomFonts()
}

function onAccent(value: AccentColor): void {
  updateSettings({ accent: value })
}

function closePicker(): void {
  picker.value = null
}

function applyPick(value: string | number): void {
  switch (picker.value) {
    case 'theme':
      if (value === 'system' || value === 'light' || value === 'dark') {
        updateSettings({ theme: value })
      }
      break
    case 'quality':
      setQuality(String(value))
      break
    case 'mode':
      if (
        value === 'order' ||
        value === 'repeat-all' ||
        value === 'repeat-one' ||
        value === 'shuffle'
      ) {
        setMode(value)
      }
      break
    case 'speed': {
      const rate = Number(value)
      if (Number.isFinite(rate)) updateSettings({ playbackRate: rate })
      break
    }
    case 'lyricScale': {
      const scale = Number(value)
      if (Number.isFinite(scale)) updateSettings({ lyricScale: scale })
      break
    }
    case 'fontFamily': {
      const font = String(value)
      if (font === 'system' || font === 'mono') {
        updateSettings({ fontFamily: font })
      } else if (font === '__pick_font_folder') {
        void pickFontFolder().then((label) => {
          void refreshCustomFonts().then(() => {
            if (label) {
              notify(`已选择字体文件夹：${label}`)
              openPicker('fontFamily')
            }
          })
        }).catch(() => notify('选择字体文件夹失败，请重试', 'error'))
      } else if (font.startsWith('custom:')) {
        const id = font.slice('custom:'.length)
        if (!id) break
        void applyCustomFontFamily(id).then((ok) => {
          if (!ok) {
            notify('字体加载失败：该字体的表结构不被 WebView 字体引擎接受（或格式不兼容），请换一份字体（详情见运行日志 FONT 条目）', 'error')
            return
          }
          updateSettings({ fontFamily: 'custom', customFontId: id })
          notify('自定义字体已应用')
        })
      }
      break
    }
    case 'lyricOffset': {
      const seconds = Number(value)
      if (Number.isFinite(seconds)) updateSettings({ lyricOffsetMs: Math.round(seconds * 1000) })
      break
    }
    case 'downloadQuality':
      updateSettings({ downloadQuality: String(value) })
      break
    case 'concurrency': {
      const count = Number(value)
      if (count === 1 || count === 2 || count === 3) {
        updateSettings({ downloadConcurrency: count })
      }
      break
    }
  }
}

async function clearPlaybackData(): Promise<void> {
  const ok = await confirmAction({
    title: '清除播放数据？',
    body: '播放队列与播放记录会被清空，无法恢复。',
    confirmText: '清除',
    danger: true
  })
  if (!ok) return
  clearQueue()
  try {
    clearHistory()
  } catch {}
}

async function resetSettings(): Promise<void> {
  const ok = await confirmAction({
    title: '恢复默认设置？',
    body: '外观、音质、播放与下载偏好都会回到初始值。',
    confirmText: '恢复',
    danger: true
  })
  if (!ok) return
  updateSettings({
    theme: 'system',
    quality: '',
    showLyrics: true,
    cloudLyrics: true,
    keepScreenOn: true,
    playOnHeadset: true,
    allowAudioMix: true,
    autoSourceFallback: true
  })
}
</script>

<template>
  <div class="screen">
    <div class="scroll safe-t-lg" :class="{ 'detail-view': !directoryHome || searching }">
      <div class="navrow">
        <button class="iconbtn quiet" aria-label="返回" @click="goBack">
          <Icon name="back" :size="20" />
        </button>
      </div>

      <header class="page-head phead">
        <div>
          <div class="eyebrow">{{ searching ? '设置 · 全局搜索' : directoryHome ? 'CERU MUSIC · 本机' : `设置 / ${activeLabel}` }}</div>
          <h1 class="headline">{{ searching ? '搜索设置' : directoryHome ? '设置' : activeLabel }}</h1>
        </div>
        <div class="page-actions">
          <span v-if="directoryHome && !searching" class="ver">v{{ appVersion }}</span>
          <button
            class="iconbtn soft"
            :aria-label="searchOpen ? '关闭设置搜索' : '搜索设置项'"
            @click="toggleSearch"
          >
            <Icon :name="searchOpen ? 'close' : 'search'" :size="18" />
          </button>
        </div>
      </header>

      <div v-if="searchOpen" class="searchfield">
        <Icon name="search" :size="16" />
        <input
          v-model="settingsQuery"
          type="search"
          placeholder="搜索设置项，例如 歌词 / 音质 / 日志"
          aria-label="搜索设置项"
          autofocus
        />
        <button v-if="settingsQuery" class="clearq" aria-label="清除搜索" @click="settingsQuery = ''">
          <Icon name="close" :size="14" />
        </button>
      </div>

      <section v-if="directoryHome && !searching" class="settings-directory" aria-label="设置分类">
        <div class="pgrp directory-grid">
          <button v-for="section in sections" :key="section.id" class="settingrow tap directory-row" :data-section="section.id" @click="jumpTo(section.id)">
            <span class="ico"><Icon :name="section.icon" :size="16" /></span>
            <div class="body"><div class="lab">{{ section.label }}</div><div class="sub">{{ section.description }}</div></div>
            <span class="val">{{ sectionValue(section.id) }}</span>
            <Icon name="chevron" :size="15" />
          </button>
        </div>
        <p class="directory-note">进入某个类别后，只显示这一类设置。</p>
      </section>

      <section id="settings-account" v-if="sectionVisible('account')">
        <div class="group-title">
          <span class="cn">账号</span>
          <span class="en">Account</span>
        </div>
        <div class="acc">
          <div class="av">
            <img v-if="authState.user?.picture" :src="authState.user.picture" alt="" />
            <template v-else>澜</template>
          </div>
          <div class="accbody">
            <div class="accname">{{ authState.authenticated ? displayName() : '澜音云歌单账号' }}</div>
            <div class="accsub">
              {{ authState.authenticated ? '澜音账号已连接，可读取云歌单' : '登录澜音可读取并导入云歌单' }}
            </div>
          </div>
          <button v-if="authState.authenticated" class="btn btn-ghost btn-sm" @click="signOut">
            退出登录
          </button>
          <button v-else class="btn btn-ghost btn-sm" @click="signIn">登录</button>
        </div>
      </section>

      <section id="settings-appearance" v-if="sectionVisible('appearance')">
        <div class="group-title">
          <span class="cn">外观</span>
          <span class="en">Appearance</span>
        </div>
        <div class="pgrp">
          <button v-if="show('appearance:background')" class="settingrow" @click="router.push('/theme-background')">
            <span class="ico"><Icon name="image" :size="15" /></span><span class="body"><span class="lab">自定义背景</span><span class="sub">本地图片或静音视频 · 可调遮罩与范围</span></span><Icon name="chevron-right" :size="15" />
          </button>
          <div
            v-if="show('appearance:theme')"
            class="settingrow pickrow"
            role="button"
            tabindex="0"
            @click="openPicker('theme')"
            @keydown.enter.prevent="openPicker('theme')"
            @keydown.space.prevent="openPicker('theme')"
          >
            <span class="ico"><Icon name="settings" :size="15" /></span>
            <div class="body">
              <div class="lab">主题</div>
              <div class="sub">跟随系统、浅色或深色</div>
            </div>
            <span class="val">{{ themeLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>

          <div v-if="show('appearance:accent')" class="settingrow">
            <span class="ico"><Icon name="select" :size="15" /></span>
            <div class="body">
              <div class="lab">主题色</div>
              <div class="sub">按钮、进度与高亮的强调色</div>
            </div>
            <div class="dots">
              <button
                v-for="accent in accents"
                :key="accent.value"
                class="acdot"
                :class="[accent.value, { on: settingsState.accent === accent.value }]"
                :aria-label="accent.label"
                :aria-pressed="settingsState.accent === accent.value"
                @click="onAccent(accent.value)"
              />
            </div>
          </div>

          <div
            v-if="show('appearance:font')"
            class="settingrow pickrow"
            role="button"
            tabindex="0"
            @click="openFontSheet"
            @keydown.enter.prevent="openFontSheet"
            @keydown.space.prevent="openFontSheet"
          >
            <span class="ico"><Icon name="size" :size="15" /></span>
            <div class="body">
              <div class="lab">字体</div>
              <div class="sub">界面和歌词一起换</div>
            </div>
            <span class="val">{{ fontFamilyLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>
        </div>
      </section>

      <section id="settings-playback" v-if="sectionVisible('playback')">
        <div class="group-title">
          <span class="cn">播放</span>
          <span class="en">Playback</span>
        </div>
        <div class="pgrp">
          <div
            v-if="show('playback:quality')"
            class="settingrow pickrow tall"
            role="button"
            tabindex="0"
            @click="openPicker('quality')"
            @keydown.enter.prevent="openPicker('quality')"
            @keydown.space.prevent="openPicker('quality')"
          >
            <span class="ico"><Icon name="volume" :size="15" /></span>
            <div class="body">
              <div class="lab">默认音质</div>
              <div class="sub">{{ qualityHint }}</div>
            </div>
            <span class="val">{{ currentQualityLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>

          <div
            v-if="show('playback:mode')"
            class="settingrow pickrow"
            role="button"
            tabindex="0"
            @click="openPicker('mode')"
            @keydown.enter.prevent="openPicker('mode')"
            @keydown.space.prevent="openPicker('mode')"
          >
            <span class="ico"><Icon name="repeat" :size="15" /></span>
            <div class="body">
              <div class="lab">播放模式</div>
              <div class="sub">顺序、循环或随机</div>
            </div>
            <span class="val">{{ modeLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>

          <div
            v-if="show('playback:speed')"
            class="settingrow pickrow"
            role="button"
            tabindex="0"
            @click="openPicker('speed')"
            @keydown.enter.prevent="openPicker('speed')"
            @keydown.space.prevent="openPicker('speed')"
          >
            <span class="ico"><Icon name="timer" :size="15" /></span>
            <div class="body">
              <div class="lab">播放速度</div>
              <div class="sub">不改变音高</div>
            </div>
            <span class="val">{{ speedLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>

          <div v-if="show('playback:keepScreenOn')" class="settingrow">
            <span class="ico"><Icon name="smartphone" :size="15" /></span>
            <div class="body">
              <div class="lab">播放时保持亮屏</div>
              <div class="sub">歌词页不自动息屏</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.keepScreenOn }"
              role="switch"
              :aria-checked="settingsState.keepScreenOn"
              aria-label="播放时保持亮屏"
              @click="updateSettings({ keepScreenOn: !settingsState.keepScreenOn })"
            />
          </div>

          <div v-if="show('playback:cache')" class="settingrow">
            <span class="ico"><Icon name="cloud" :size="15" /></span>
            <div class="body">
              <div class="lab">播放缓存</div>
              <div class="sub">听过的歌留在手机上，重听不再走流量</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.playbackCache }"
              role="switch"
              :aria-checked="settingsState.playbackCache"
              aria-label="播放缓存"
              @click="updateSettings({ playbackCache: !settingsState.playbackCache })"
            />
          </div>

          <div v-if="show('playback:cacheClear')" class="settingrow">
            <span class="ico"><Icon name="trash" :size="15" /></span>
            <div class="body">
              <div class="lab">清理播放缓存</div>
              <div class="sub">{{ cacheSizeLabel }}</div>
            </div>
            <button class="btn btn-ghost btn-sm" @click="clearCache">清理</button>
          </div>

          <div v-if="show('playback:island')" class="settingrow">
            <span class="ico"><Icon name="lyrics" :size="15" /></span>
            <div class="body">
              <div class="lab">岛歌词兼容</div>
              <div class="sub">把歌词发成实时通知，交给系统岛显示</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.islandCompat }"
              role="switch"
              :aria-checked="settingsState.islandCompat"
              aria-label="岛歌词兼容"
              @click="toggleIslandCompat"
            />
          </div>

          <div v-if="show('playback:headset')" class="settingrow">
            <span class="ico"><Icon name="volume" :size="15" /></span>
            <div class="body">
              <div class="lab">耳机拔出时暂停</div>
              <div class="sub">避免外放打扰</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.playOnHeadset }"
              role="switch"
              :aria-checked="settingsState.playOnHeadset"
              aria-label="耳机拔出时暂停"
              @click="updateSettings({ playOnHeadset: !settingsState.playOnHeadset })"
            />
          </div>

          <div v-if="show('playback:mix')" class="settingrow">
            <span class="ico"><Icon name="volume" :size="15" /></span>
            <div class="body">
              <div class="lab">与其他应用同时播放</div>
              <div class="sub">开启后，其他应用播放音乐或视频时，澜音不会被暂停</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.allowAudioMix }"
              role="switch"
              :aria-checked="settingsState.allowAudioMix"
              aria-label="与其他应用同时播放"
              @click="updateSettings({ allowAudioMix: !settingsState.allowAudioMix })"
            />
          </div>

          <div v-if="show('playback:fallback')" class="settingrow">
            <span class="ico"><Icon name="refresh" :size="15" /></span>
            <div class="body">
              <div class="lab">播放失败自动切换音源</div>
              <div class="sub">当前插件拿不到地址时换一个音源重试</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.autoSourceFallback }"
              role="switch"
              :aria-checked="settingsState.autoSourceFallback"
              aria-label="播放失败自动切换音源"
              @click="updateSettings({ autoSourceFallback: !settingsState.autoSourceFallback })"
            />
          </div>

          <div v-if="show('playback:swipePlayer')" class="settingrow">
            <span class="ico"><Icon name="sort" :size="15" /></span>
            <div class="body">
              <div class="lab">播放页左右滑动切歌</div>
              <div class="sub">在封面区域滑动切换上一首 / 下一首</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.swipePlayer }"
              role="switch"
              :aria-checked="settingsState.swipePlayer"
              aria-label="播放页左右滑动切歌"
              @click="updateSettings({ swipePlayer: !settingsState.swipePlayer })"
            />
          </div>

          <div v-if="show('playback:swipeTabs')" class="settingrow">
            <span class="ico"><Icon name="sort" :size="15" /></span>
            <div class="body">
              <div class="lab">主页面左右滑动切换</div>
              <div class="sub">在发现 / 搜索 / 歌单 / 音乐库之间滑动</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.swipeTabs }"
              role="switch"
              :aria-checked="settingsState.swipeTabs"
              aria-label="主页面左右滑动切换"
              @click="updateSettings({ swipeTabs: !settingsState.swipeTabs })"
            />
          </div>
        </div>
      </section>

      <section id="settings-lyrics" v-if="sectionVisible('lyrics')">
        <div class="group-title">
          <span class="cn">歌词</span>
          <span class="en">Lyrics</span>
        </div>
        <div class="pgrp">
          <div v-if="show('lyrics:scale')" class="settingrow font-row">
            <span class="ico"><Icon name="lyrics" :size="15" /></span>
            <div class="body">
              <div class="lab">歌词字号（像素）</div>
              <div class="sub">直接输入 px，16–40，即时生效</div>
            </div>
            <div class="fs-mini">
              <button class="fs-mini-btn" aria-label="减小字号" :disabled="settingsState.lyricScale <= 16" @click="stepLyricFont(-1)">−</button>
              <input class="fs-mini-input" type="number" min="16" max="40" step="1" :value="settingsState.lyricScale" aria-label="歌词字号像素" @change="onLyricFontInput($event)" />
              <button class="fs-mini-btn" aria-label="增大字号" :disabled="settingsState.lyricScale >= 40" @click="stepLyricFont(1)">＋</button>
            </div>
          </div>

          <div
            v-if="show('lyrics:offset')"
            class="settingrow pickrow"
            role="button"
            tabindex="0"
            @click="openPicker('lyricOffset')"
            @keydown.enter.prevent="openPicker('lyricOffset')"
            @keydown.space.prevent="openPicker('lyricOffset')"
          >
            <span class="ico"><Icon name="timer" :size="15" /></span>
            <div class="body">
              <div class="lab">歌词偏移</div>
              <div class="sub">正数让歌词延后高亮，负数为提前</div>
            </div>
            <span class="val">{{ lyricOffsetLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>

          <div v-if="show('lyrics:show')" class="settingrow">
            <span class="ico"><Icon name="scroll-text" :size="15" /></span>
            <div class="body">
              <div class="lab">显示歌词</div>
              <div class="sub">播放页展示滚动歌词</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.showLyrics }"
              role="switch"
              :aria-checked="settingsState.showLyrics"
              aria-label="显示歌词"
              @click="updateSettings({ showLyrics: !settingsState.showLyrics })"
            />
          </div>

          <div v-if="show('lyrics:currentBold')" class="settingrow">
            <span class="ico"><Icon name="size" :size="15" /></span>
            <div class="body">
              <div class="lab">当前歌词行加粗</div>
              <div class="sub">播放时高亮的当前行以更粗字重显示</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.currentLineBold }"
              role="switch"
              :aria-checked="settingsState.currentLineBold"
              aria-label="当前歌词行加粗"
              @click="updateSettings({ currentLineBold: !settingsState.currentLineBold })"
            />
          </div>

          <div v-if="show('lyrics:cloud')" class="settingrow">
            <span class="ico"><Icon name="cloud" :size="15" /></span>
            <div class="body">
              <div class="lab">自动匹配云歌词</div>
              <div class="sub">插件不提供歌词时尝试云端匹配</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.cloudLyrics }"
              role="switch"
              :aria-checked="settingsState.cloudLyrics"
              aria-label="自动匹配云歌词"
              @click="updateSettings({ cloudLyrics: !settingsState.cloudLyrics })"
            />
          </div>

          <div v-if="show('lyrics:shared')" class="settingrow">
            <span class="ico"><Icon name="share" :size="15" /></span>
            <div class="body">
              <div class="lab">启用歌词共享</div>
              <div class="sub">把本机歌词同步到系统与桌面端</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.systemLyrics }"
              role="switch"
              :aria-checked="settingsState.systemLyrics"
              aria-label="启用歌词共享"
              @click="updateSettings({ systemLyrics: !settingsState.systemLyrics })"
            />
          </div>

          <div
            v-if="show('lyrics:sharedTranslation')"
            class="settingrow"
            :class="{ off: !settingsState.systemLyrics }"
          >
            <span class="ico"><Icon name="scroll-text" :size="15" /></span>
            <div class="body">
              <div class="lab">共享翻译</div>
              <div class="sub">歌词共享时会一并推送翻译行</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.systemLyricsTranslation }"
              role="switch"
              :aria-checked="settingsState.systemLyricsTranslation"
              aria-label="共享翻译"
              :disabled="!settingsState.systemLyrics"
              @click="updateSettings({ systemLyricsTranslation: !settingsState.systemLyricsTranslation })"
            />
          </div>
        </div>
      </section>

      <section id="settings-download" v-if="sectionVisible('download')">
        <div class="group-title">
          <span class="cn">下载</span>
          <span class="en">Download</span>
        </div>
        <div class="pgrp">
          <div
            v-if="show('download:quality')"
            class="settingrow pickrow"
            role="button"
            tabindex="0"
            @click="openPicker('downloadQuality')"
            @keydown.enter.prevent="openPicker('downloadQuality')"
            @keydown.space.prevent="openPicker('downloadQuality')"
          >
            <span class="ico"><Icon name="download" :size="15" /></span>
            <div class="body">
              <div class="lab">下载音质</div>
              <div class="sub">离线文件的音质档位</div>
            </div>
            <span class="val">{{ downloadQualityLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>

          <div v-if="show('download:template')" class="settingrow colrow tall">
            <div class="coltop">
              <span class="ico"><Icon name="edit" :size="15" /></span>
              <div class="body">
                <div class="lab">下载文件名</div>
                <div class="sub">%t 歌名 · %s 歌手 · %a 专辑 · %u 平台 · %q 音质 · %d 日期</div>
              </div>
            </div>
            <input
              class="tplinput"
              :value="settingsState.downloadFilenameTemplate"
              maxlength="80"
              placeholder="%t - %s"
              aria-label="下载文件名模板"
              @input="onTemplateInput"
            />
            <div class="tplpreview">预览 · {{ templatePreview }}</div>
          </div>

          <div
            v-if="show('download:concurrency')"
            class="settingrow pickrow"
            role="button"
            tabindex="0"
            @click="openPicker('concurrency')"
            @keydown.enter.prevent="openPicker('concurrency')"
            @keydown.space.prevent="openPicker('concurrency')"
          >
            <span class="ico"><Icon name="queue" :size="15" /></span>
            <div class="body">
              <div class="lab">同时下载数量</div>
              <div class="sub">同时进行的下载任务上限</div>
            </div>
            <span class="val">{{ concurrencyLabel }}</span>
            <Icon name="chevron-down" :size="13" />
          </div>
        </div>
      </section>

      <section id="settings-data" v-if="sectionVisible('data')">
        <div class="group-title">
          <span class="cn">数据与存储</span>
          <span class="en">Data</span>
        </div>
        <div class="pgrp">
          <button v-if="show('data:plugins')" class="settingrow tap" @click="router.push('/plugins')">
            <span class="ico"><Icon name="plugin" :size="15" /></span>
            <div class="body">
              <div class="lab">音源插件</div>
              <div class="sub">已安装 {{ pluginState.plugins.length }} 个插件</div>
            </div>
            <span class="val">{{ runningPlugins }} 个运行中</span>
            <Icon name="chevron" :size="14" />
          </button>

          <button v-if="show('data:sync')" class="settingrow tap" @click="router.push('/sync-services')"><span class="ico"><Icon name="cloud" :size="15" /></span><div class="body"><div class="lab">同步与备份</div><div class="sub">WebDAV 手动备份与安全恢复</div></div><Icon name="chevron-right" :size="15" /></button>
          <button v-if="show('data:cloud')" class="settingrow tap" @click="router.push('/cloud')">
            <span class="ico"><Icon name="cloud" :size="15" /></span>
            <div class="body">
              <div class="lab">云端歌单</div>
              <div class="sub">
                {{
                  authState.authenticated
                    ? `已导入 ${cloudCount} 个 · 登录为 ${displayName()}`
                    : '未登录 · 登录可读取云端歌单'
                }}
              </div>
            </div>
            <span class="val">{{ cloudCount }} 个</span>
            <Icon name="chevron" :size="14" />
          </button>

          <button v-if="show('data:downloads')" class="settingrow tap" @click="router.push('/downloads')">
            <span class="ico"><Icon name="download" :size="15" /></span>
            <div class="body">
              <div class="lab">下载管理</div>
              <div class="sub">
                {{ downloads.completed }} 首已下载 · {{ downloads.active }} 进行中 ·
                {{ downloads.failed }} 失败
              </div>
            </div>
            <span class="val">{{ downloads.total }} 项</span>
            <Icon name="chevron" :size="14" />
          </button>

          <div v-if="show('data:logs')" class="settingrow">
            <span class="ico"><Icon name="history" :size="15" /></span>
            <div class="body">
              <div class="lab">运行日志</div>
              <div class="sub">记录播放、插件与网络事件，便于排查</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.logsEnabled }"
              role="switch"
              :aria-checked="settingsState.logsEnabled"
              aria-label="运行日志"
              @click="updateSettings({ logsEnabled: !settingsState.logsEnabled })"
            />
          </div>

          <div
            v-if="show('data:verbose')"
            class="settingrow"
            :class="{ off: !settingsState.logsEnabled }"
          >
            <span class="ico"><Icon name="scroll-text" :size="15" /></span>
            <div class="body">
              <div class="lab">详细日志</div>
              <div class="sub">同时收录 console 输出，体积更大</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.verboseLogs }"
              role="switch"
              :aria-checked="settingsState.verboseLogs"
              aria-label="详细日志"
              :disabled="!settingsState.logsEnabled"
              @click="updateSettings({ verboseLogs: !settingsState.verboseLogs })"
            />
          </div>

          <button v-if="show('data:clear')" class="settingrow tap tall" @click="clearPlaybackData">
            <span class="ico"><Icon name="trash" :size="15" /></span>
            <div class="body">
              <div class="lab">清除播放记录</div>
              <div class="sub">清空当前播放队列与最近播放历史</div>
            </div>
            <span class="val danger">清除</span>
          </button>

          <button v-if="show('data:reset')" class="settingrow tap tall" @click="resetSettings">
            <span class="ico"><Icon name="refresh" :size="15" /></span>
            <div class="body">
              <div class="lab danger">恢复默认设置</div>
              <div class="sub">外观、音质与开关恢复出厂状态，账号与歌单不受影响</div>
            </div>
            <Icon name="chevron" :size="14" />
          </button>
        </div>
      </section>

      <section id="settings-about" v-if="sectionVisible('about')">
        <div class="group-title">
          <span class="cn">关于</span>
          <span class="en">About</span>
        </div>
        <div class="pgrp">
          <div v-if="show('about:scope')" class="settingrow tall">
            <img class="logo" src="/logo.png" alt="" />
            <div class="body">
              <div class="lab">尤湖沿娱乐 · YOUHUYAN ENTERTAINMENT</div>
              <div class="sub">基于 CeruMusic Mobile Plus 二次开发 · Android</div>
            </div>
            <span class="val">{{ appVersion }}</span>
          </div>

          <a class="settingrow linkrow" :href="REPO_URL" target="_blank" rel="noreferrer">
            <span class="ico"><Icon name="link" :size="15" /></span>
            <div class="body">
              <div class="lab">开源地址</div>
              <div class="sub">GitHub · huqingci1234/youhuyan-entertainment</div>
            </div>
            <Icon name="chevron" :size="14" />
          </a>

          <div v-if="show('about:autoUpdate')" class="settingrow">
            <span class="ico"><Icon name="plugin" :size="15" /></span>
            <div class="body">
              <div class="lab">自动更新音源</div>
              <div class="sub">启动时自动更新有更新地址的已安装插件</div>
            </div>
            <button
              class="switch"
              :class="{ on: settingsState.pluginAutoUpdate }"
              role="switch"
              :aria-checked="settingsState.pluginAutoUpdate"
              aria-label="自动更新音源"
              @click="updateSettings({ pluginAutoUpdate: !settingsState.pluginAutoUpdate })"
            />
          </div>

          <a class="settingrow linkrow" :href="AUTHOR_URL" target="_blank" rel="noreferrer">
            <span class="ico"><Icon name="user" :size="15" /></span>
            <div class="body">
              <div class="lab">上游作者</div>
              <div class="sub">躬行小舟 · B站主页</div>
            </div>
            <Icon name="chevron" :size="14" />
          </a>

          <button v-if="show('about:update')" class="settingrow tap" @click="router.push('/update')">
            <span class="ico"><Icon name="refresh" :size="15" /></span>
            <div class="body">
              <div class="lab">检查更新</div>
              <div class="sub">
                {{
                  updateState.hasUpdate
                    ? `发现新版本 ${updateState.latest?.tag}`
                    : `已安装 ${appVersion}，点击检查新版本`
                }}
              </div>
            </div>
            <span v-if="updateState.hasUpdate" class="reddot" />
            <Icon name="chevron" :size="14" />
          </button>
 
          <button class="settingrow tap" @click="showRewardCode = true">
            <span class="ico"><Icon name="heart" :size="15" /></span>
            <div class="body">
              <div class="lab">赞赏支持</div>
              <div class="sub">感谢支持尤湖沿娱乐 · 查看华明辉赞赏码</div>
            </div>
            <Icon name="chevron" :size="14" />
          </button>
        </div>
      </section>

      <div v-if="searching && !hasVisibleRows" class="empty result-empty">
        <div class="glyph"><Icon name="search" :size="28" /></div>
        <h3>没有匹配的设置</h3>
        <p>换个关键词试试，比如「音质」「歌词」或「日志」。</p>
        <button class="btn btn-ghost" @click="settingsQuery = ''">清空搜索</button>
      </div>

      <div v-if="sectionVisible('about')" class="flinks">
        <a :href="REPO_URL" target="_blank" rel="noreferrer">查看源码</a>
        <span>·</span>
        <a :href="UPSTREAM_URL" target="_blank" rel="noreferrer">上游项目</a>
        <span>·</span>
        <a :href="LICENSE_URL" target="_blank" rel="noreferrer">AGPL-3.0</a>
      </div>
      <p v-if="sectionVisible('about')" class="fnote">设置只保存在本机，改动即时生效，不上传服务器。</p>
      <p v-if="sectionVisible('about')" class="fnote">
        本应用仅提供插件运行框架与播放功能，不存储、不提供任何音乐源文件。音乐信息由你自行安装的合规插件提供。
      </p>
    </div>

    <OptionSheet
      :open="picker !== null && !fontSheetOpen"
      :title="pickerMeta.title"
      :sub="pickerMeta.sub"
      :options="pickerMeta.options"
      :value="pickerMeta.value"
      :layout="pickerMeta.layout"
      @close="closePicker"
      @pick="applyPick"
    />


    <Teleport to="body">
      <transition name="sheet-pop">
        <div v-if="showRewardCode" class="reward-mask" @click.self="showRewardCode = false">
          <section class="reward-dialog" role="dialog" aria-modal="true" aria-label="赞赏支持">
            <header class="reward-head">
              <div>
                <div class="reward-title">赞赏支持</div>
                <div class="reward-sub">感谢你对尤湖沿娱乐的支持</div>
              </div>
              <button class="iconbtn quiet" aria-label="关闭" @click="showRewardCode = false">
                <Icon name="close" :size="18" />
              </button>
            </header>
            <img class="reward-image" :src="REWARD_CODE_URL" alt="华明辉赞赏码" />
            <p class="reward-caption">华明辉赞赏码</p>
          </section>
        </div>
      </transition>
    </Teleport>

    <!-- 字体选择面板 · 风格 B 黑胶：预览卡 + 折叠的已导入字体 + 底部导入按钮 -->
    <Teleport to="body">
      <transition name="sheet-pop">
        <div v-if="fontSheetOpen" class="sheet-mask" @click.self="closeFontSheet">
          <div class="sheet font-sheet" role="dialog" aria-modal="true" aria-label="字体">
            <div class="grab" />
            <div class="sh-head">
              <div class="hdtext">
                <div class="sh-title">字体</div>
                <div class="sh-sub">界面与歌词一起换，缺字时自动兜底系统字体</div>
              </div>
              <button class="iconbtn quiet" aria-label="关闭" @click="closeFontSheet">
                <Icon name="close" :size="18" />
              </button>
            </div>

            <div class="fs-body">
              <!-- 黑胶预览卡：点列表项只在此处预览，不动全局 -->
              <div class="fs-sample" :style="previewStyle">
                <div class="fs-sample-row">
                  <span class="fs-disc" aria-hidden="true" />
                  <span class="fs-lyric">歌声与月光</span>
                </div>
                <div class="fs-sample-sub">
                  字体预览 · 尤湖沿娱乐 歌词效果
                  <span v-if="previewingId" class="fs-preview-tag">预览中 · 未应用</span>
                </div>
                <div class="fs-sample-ui">点下方字体只看预览，点右侧「应用」才生效到整个 APP</div>
              </div>

              <!-- 基础字体：系统 / 等宽 -->
              <div class="fs-base">
                <button
                  v-for="font in baseFonts"
                  :key="font.value"
                  class="fs-base-item"
                  :class="{ on: settingsState.fontFamily === font.value }"
                  :aria-pressed="settingsState.fontFamily === font.value"
                  @click="chooseFont(font.value)"
                >
                  <span>{{ font.label }}</span>
                  <Icon v-if="settingsState.fontFamily === font.value" name="check" :size="13" />
                </button>
              </div>

              <!-- 已导入字体：默认收起，点二级菜单展开 -->
              <button
                class="fs-more"
                :aria-expanded="fontListExpanded"
                @click="fontListExpanded = !fontListExpanded"
              >
                <Icon :name="fontListExpanded ? 'chevron-down' : 'chevron-right'" :size="13" />
                <span>查看已导入字体（{{ customFonts.length }}）</span>
              </button>

              <div v-if="fontListExpanded" class="fs-chips">
                <div
                  v-for="font in customFonts"
                  :key="font.id"
                  class="fs-chip"
                  :class="{ on: isCustomFontActive(font.id) }"
                >
                  <!-- 左侧：字体名称（用户明确要名称，不要路径），点一下只在上方预览 -->
                  <button
                    class="fc-preview"
                    :class="{ 'is-previewing': previewingId === font.id }"
                    :title="`预览：${font.name}`"
                    @click="previewFont(font.id)"
                  >
                    <Icon :name="previewingId === font.id ? 'check' : 'size'" :size="13" class="fc-arrow" />
                    <span class="fc-path" :title="font.name">{{ font.name }}</span>
                  </button>
                  <!-- 右侧：只有点「应用」才把字体生效到整个 APP -->
                  <button class="fc-apply" @click="applyFont(font.id)">应用</button>
                </div>
                <div v-if="!customFonts.length" class="fs-empty">
                  未扫描到字体，点下方按钮选择字体文件夹
                </div>
              </div>
            </div>

            <!-- 底部固定：导入字体文件夹 -->
            <div class="fs-foot">
              <button class="fs-import" @click="importFontFolder">＋ 导入字体文件夹</button>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>
  </div>
</template>

<style scoped>
.reward-mask { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(0,0,0,.58); backdrop-filter: blur(8px); }
.reward-dialog { width: min(100%, 420px); max-height: min(88vh, 760px); overflow: auto; padding: 20px; border: 1px solid var(--line); border-radius: 20px; background: var(--surface); box-shadow: 0 24px 80px rgba(0,0,0,.28); }
.reward-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.reward-title { font-size: 17px; font-weight: 700; color: var(--ink); }
.reward-sub { margin-top: 4px; font-size: 12px; color: var(--ink-4); }
.reward-image { display: block; width: 100%; max-height: 62vh; object-fit: contain; border-radius: 12px; background: #fff; }
.reward-caption { margin: 12px 0 0; text-align: center; font-size: 13px; color: var(--ink-3); }

.navrow {
  display: flex;
  align-items: center;
  padding: 8px var(--pad) 0;
}
.phead {
  padding-top: 9px;
}
.headline {
  margin-top: 7px;
}
.page-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.page-actions .ver {
  padding: 5px 8px;
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--ink-4);
  font-family: var(--mono);
  font-size: 11px;
}
.searchfield {
  margin: 14px var(--pad) 0;
}
.searchfield input {
  flex: 1;
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  outline: none;
  font-family: inherit;
  font-size: 14px;
  color: var(--ink);
}
.searchfield input::placeholder {
  color: var(--ink-4);
}
.clearq {
  width: 28px;
  height: 28px;
  margin-right: -6px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-4);
}
.acc {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 var(--pad);
  padding: 13px 15px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  box-shadow: var(--sh-1);
}
.av {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  flex: none;
  display: grid;
  place-items: center;
  overflow: hidden;
  font-family: var(--serif);
  font-size: 17px;
  font-weight: 600;
  color: var(--tint);
  background: linear-gradient(140deg, var(--tint-softer), var(--tint-soft));
  border: 1px solid var(--line);
}
.av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.accbody {
  flex: 1;
  min-width: 0;
}
.accname {
  font-size: 14.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
}
.accsub {
  margin-top: 3px;
  font-size: 11px;
  color: var(--ink-4);
}
.pgrp {
  margin: 0 var(--pad);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  overflow: hidden;
}
.pgrp .settingrow.tall {
  min-height: 68px;
  align-items: center;
}
.pickrow {
  position: relative;
  cursor: pointer;
}
.pickrow:active {
  background: var(--tint-softer);
}
.pickrow:focus-visible {
  outline: 2px solid var(--tint);
  outline-offset: -2px;
}
.pickrow > .val {
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.pickrow .body .sub {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dots {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
.acdot {
  position: relative;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid var(--line);
  flex: none;
}
.acdot::after {
  content: '';
  position: absolute;
  inset: -10px;
}
.acdot.green {
  background: var(--c500);
}
.acdot.blue {
  background: var(--blue);
}
.acdot.purple {
  background: color-mix(in oklab, var(--blue) 55%, var(--cinnabar));
}
.acdot.orange {
  background: var(--gold);
}
.acdot.on {
  box-shadow:
    0 0 0 2px var(--surface),
    0 0 0 4px var(--tint);
}
.fs-mini { display: flex; align-items: center; gap: 6px; flex: none; }
.fs-mini-btn { display: flex; align-items: center; justify-content: center; padding: 0; width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface-2); color: var(--ink); font-size: 18px; line-height: 1; }
.fs-mini-btn:disabled { opacity: .4; }
.fs-mini-input { width: 52px; height: 32px; padding: 0 4px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface-2); color: var(--ink); font-size: 14px; text-align: center; }
.settingrow .switch {
  position: relative;
  flex: none;
}
.settingrow .switch::before {
  content: '';
  position: absolute;
  inset: -9px 0;
}
.settingrow.off {
  opacity: 0.5;
}
.settingrow.tap {
  width: 100%;
  text-align: left;
  font: inherit;
  color: var(--ink);
  border: 0;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}
.settingrow.tap:last-child {
  border-bottom: 0;
}
.settingrow.tap:active {
  background: var(--porcelain-2);
}
.settingrow .val.danger {
  color: var(--cinnabar);
  font-weight: 600;
}
.settingrow .lab.danger {
  color: var(--cinnabar);
}
.reddot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--cinnabar);
  flex: none;
}
.colrow {
  flex-direction: column;
  align-items: stretch;
  gap: 9px;
  padding-top: 12px;
  padding-bottom: 13px;
}
.colrow .coltop {
  display: flex;
  align-items: center;
  gap: 12px;
}
.colrow .ico {
  flex: none;
}
.tplinput {
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--line-2);
  background: var(--porcelain-2);
  font-family: var(--mono);
  font-size: 12.5px;
  color: var(--ink);
  outline: none;
}
.tplinput:focus {
  border-color: var(--tint);
  box-shadow: 0 0 0 3px var(--tint-soft);
}
.tplpreview {
  font-size: 11px;
  color: var(--ink-4);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.logo {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  flex: none;
  object-fit: contain;
  background: var(--tint-softer);
}
.flinks {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 26px var(--pad) 0;
  font-size: 11px;
  color: var(--ink-4);
}
.flinks a {
  color: var(--ink-3);
  text-decoration: none;
}
.fnote {
  padding: 10px var(--pad) 0;
  font-size: 11px;
  line-height: 1.7;
  color: var(--ink-4);
  text-align: center;
}
.result-empty {
  padding-top: 24px;
}
.settings-directory {
  margin-top: 16px;
}
.directory-row {
  min-height: 70px;
}
.directory-row .ico {
  width: 34px;
  height: 34px;
  border-radius: 11px;
}
.directory-row .val {
  max-width: 92px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11px;
}
.directory-note {
  margin: 12px var(--pad) 0;
  color: var(--ink-4);
  font-size: 11px;
  line-height: 1.7;
  text-align: center;
}
.result-empty .btn {
  margin-top: 4px;
}

/* ---------- 字体选择面板 · 风格 B 黑胶 ---------- */
.font-sheet {
  padding-bottom: calc(10px + var(--safe-bottom));
  background: var(--surface);
}
.font-sheet .sh-head .hdtext { min-width: 0; }
.fs-body {
  padding: 0 var(--pad) 6px;
  max-height: min(60vh, 440px);
  overflow-y: auto;
}
/* 预览卡：深色半透明 + 细描边 + 唱片质感 */
.fs-sample {
  border-radius: var(--r-md);
  padding: 14px;
  background: radial-gradient(circle at 90% 10%, var(--c100), var(--c050) 48%, var(--surface-2));
  border: 1px solid var(--line);
}
.fs-sample-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.fs-disc {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 4px solid var(--surface);
  background: repeating-radial-gradient(circle, var(--line-2) 0 1px, var(--surface) 2px 4px);
  box-shadow: inset 0 0 0 1px var(--line-2);
}
.fs-lyric {
  /* 面板内点字体只改预览区这一个变量，不碰全局 --serif/--sans/--lyric-font。 */
  font-family: var(--preview-font, var(--serif));
  font-size: 21px;
  color: var(--ink);
  letter-spacing: 0.5px;
}
.fs-preview-tag {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 8px;
  background: var(--tint-soft);
  color: var(--tint);
  font-size: 11px;
}
.fs-sample-sub {
  margin-top: 8px;
  font-size: 12.5px;
  color: var(--ink-3);
}
.fs-sample-ui {
  margin-top: 9px;
  padding-top: 9px;
  border-top: 1px dashed var(--line-2);
  font-size: 11.5px;
  color: var(--ink-4);
}
/* 基础字体行 */
.fs-base {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 12px;
}
.fs-base-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-2);
  color: var(--ink);
  font-size: 13.5px;
  text-align: left;
}
.fs-base-item.on {
  border-color: var(--tint);
  background: var(--tint-soft);
  color: var(--tint);
  font-weight: 600;
}
/* 二级菜单入口 */
.fs-more {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  margin-top: 12px;
  padding: 4px 2px;
  color: var(--tint);
  font-size: 12.5px;
  text-align: left;
}
/* 已导入字体：一行一条标签 */
.fs-chips {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.fs-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px 6px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-2);
  color: var(--ink);
  font-size: 13px;
  text-align: left;
}
.fs-chip.on {
  border-color: var(--tint);
  background: var(--tint-soft);
  color: var(--tint);
}
/* 左侧：导入路径按钮，点一下只在上方预览。占满剩余宽度，路径过长省略号截断。 */
.fc-preview {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  padding: 4px 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
}
.fc-preview.is-previewing { color: var(--tint); }
/* 导入路径：完整绝对路径小字显示，过长省略号截断，不撑破布局。 */
.fc-path {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink-3);
  font-size: 11.5px;
}
.fc-preview.is-previewing .fc-path { color: var(--tint); }
.fc-arrow { flex: none; color: var(--ink-4); }
.fc-preview.is-previewing .fc-arrow { color: var(--tint); }
/* 右侧：应用按钮，点它才把字体生效到整个 APP。 */
.fc-apply {
  flex: none;
  padding: 6px 12px;
  border: 1px solid var(--tint);
  border-radius: 8px;
  background: var(--tint);
  color: var(--ink-inv);
  font-size: 12px;
  font-weight: 600;
}
.fc-apply:active { opacity: 0.85; }
.fs-empty {
  padding: 10px 2px;
  color: var(--ink-4);
  font-size: 12px;
  text-align: center;
}
/* 底部固定导入按钮 */
.fs-foot {
  padding: 12px var(--pad) 0;
  border-top: 1px solid var(--line);
}
.fs-import {
  width: 100%;
  padding: 11px;
  border: 0;
  border-radius: 10px;
  background: var(--tint);
  color: var(--ink-inv);
  font-size: 14px;
  font-weight: 700;
}
.fs-import:active { opacity: 0.85; }

@media (min-width: 768px) {
  .scroll {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    column-gap: 28px;
    padding-left: max(var(--pad), calc((100% - 1000px) / 2));
    padding-right: max(var(--pad), calc((100% - 1000px) / 2));
  }
  .navrow,
  .phead,
  .searchfield,
  .result-empty,
  .flinks,
  .fnote {
    grid-column: 1 / -1;
  }
  .navrow { padding-top: 12px; }
  .scroll > section { min-width: 0; }
  .scroll > section .group-title {
    padding-left: 0;
    padding-right: 0;
    padding-top: 18px;
  }
  .scroll > section .pgrp,
  .scroll > section .acc {
    margin-left: 0;
    margin-right: 0;
  }
  .settings-directory {
    grid-column: 1 / -1;
  }
  .directory-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 20px;
    background: transparent;
    border: 0;
    overflow: visible;
  }
  .directory-grid .directory-row {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r-md);
  }
  .scroll.detail-view > section:not(.settings-directory) {
    grid-column: 1 / -1;
    width: min(100%, 760px);
    margin: 0 auto;
  }
  .result-empty {
    width: min(100%, 560px);
    margin: 24px auto 0;
  }
  .flinks { padding-top: 30px; }
}
</style>
