import { reactive } from 'vue'
import { registerHostHooks } from './plugin/manager'
import { logEvent, setLoggingEnabled, setLogToFile, setVerboseConsoleCapture } from './logs'

export type AccentColor = 'green' | 'blue' | 'purple' | 'orange'

/** 全应用字体：默认跟随系统，其余会替换界面与歌词的字体族。 */
export type AppFont = 'system' | 'mono' | 'custom'

export interface AppSettings {
  theme: 'system' | 'light' | 'dark'
  accent: AccentColor
  /** Multiplier applied to the player lyric font size. */
  lyricScale: number
  blurInactiveLyrics: boolean
  /** 当前歌词行是否加粗（播放设置面板开关，默认开）。 */
  currentLineBold: boolean
  /** Font family used by the whole app (UI and lyrics). */
  fontFamily: AppFont
  /** 自定义字体在固定目录里的文件名；fontFamily 为 custom 时使用。 */
  customFontId: string
  playbackRate: number
  downloadFilenameTemplate: string
  /** Show translation lines under the original lyric text. */
  showLyricTranslation: boolean
  /** Positive values delay the lyric highlight (milliseconds). */
  lyricOffsetMs: number
  /** Empty means automatic: use the highest quality the current track offers. */
  quality: string
  showLyrics: boolean
  /** Search LrcLib / QQ Music / NetEase when the plugin provides no lyrics. */
  cloudLyrics: boolean
  keepScreenOn: boolean
  /** Pause when wired headphones or Bluetooth audio disconnect. */
  playOnHeadset: boolean
  /** Keep playing while other apps use audio; default on. */
  allowAudioMix: boolean
  /** Try another enabled provider when the current one cannot play a track. */
  autoSourceFallback: boolean
  /** Swipe left/right on the player page to change tracks. */
  swipePlayer: boolean
  /** Swipe left/right between the three main tabs. */
  swipeTabs: boolean
  /** Publish the current lyric line to the system / lyricon consumers. */
  systemLyrics: boolean
  /** Include translations in the shared lyrics. */
  systemLyricsTranslation: boolean
  /** Master switch for the in-app run log. */
  logsEnabled: boolean
  /** Auto-append every new log line to a local UTF-8 text file. */
  logsToFile: boolean
  /** Capture console.log/info/debug into the run log. */
  verboseLogs: boolean
  /** Re-download URL-installed plugins when a newer version is published. */
  pluginAutoUpdate: boolean
  /** Keep played audio on disk so replaying a song costs no traffic. */
  playbackCache: boolean
  /** Put the current lyric line into the media title for ROM islands that ignore Lyricon. */
  islandCompat: boolean
  /** Empty means follow the playback quality. */
  downloadQuality: string
  /** How many downloads run at the same time (1-3). */
  downloadConcurrency: number
  /**
   * 「歌单 / 专辑搜索」单独记忆的音源 key（`pluginId:providerId`）。
   * 与歌曲聚合搜索范围（searchSources）、音源启用/停用（plugins.enabled）互不影响。
   * 只存一个 key：歌单搜索面板一次只用一个音源。
   */
  playlistSearchSource: string
  version?: number
}

const KEY = 'ceru.settings.v1'

export const settingsState = reactive<AppSettings>({
  theme: 'system',
  accent: 'green',
  lyricScale: 24,
  blurInactiveLyrics: true,
  currentLineBold: true,
  fontFamily: 'system',
  customFontId: '',
  playbackRate: 1,
  downloadFilenameTemplate: '%t - %s',
  showLyricTranslation: true,
  lyricOffsetMs: 0,
  quality: '',
  showLyrics: true,
  cloudLyrics: true,
  keepScreenOn: true,
  playOnHeadset: true,
  allowAudioMix: true,
  autoSourceFallback: true,
  swipePlayer: true,
  swipeTabs: true,
  systemLyrics: true,
  systemLyricsTranslation: true,
  logsEnabled: true,
  logsToFile: true,
  verboseLogs: true,
  pluginAutoUpdate: true,
  playbackCache: true,
  islandCompat: false,
  downloadQuality: '',
  downloadConcurrency: 2,
  playlistSearchSource: '',
  version: 3
})

export function restoreSettings(): void {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      if (saved && saved.version !== 2 && saved.version !== 3) {
        // v1 defaulted to 128k, which made plugins with higher tiers feel low.
        if (saved.quality === '128k') saved.quality = ''
        saved.version = 2
      }
      if (!saved || Number(saved.version) < 3) {
        // v3 makes "play alongside other apps" the safe default. Older builds
        // requested exclusive focus and could pause immediately when it was denied.
        saved.allowAudioMix = true
        saved.version = 3
      }
      if (Number(saved.version) < 4) {
        // v4: 歌词字号从倍率（0.9/1/1.12/1.25）改成直接 px（16~40）。
        // 旧值都 < 8，按 24px 基准换算，避免升级后变成 1px 看不见字。
        if (saved.lyricScale !== undefined && Number(saved.lyricScale) < 8) {
          saved.lyricScale = Math.round(Number(saved.lyricScale) * 24)
        }
        saved.version = 4
      }
      if (Number(saved.version) < 5) {
        // v5: 新增「当前歌词行加粗」开关，旧配置缺省视为开（沿用旧版一直加粗的行为）。
        if (typeof saved.currentLineBold !== 'boolean') saved.currentLineBold = true
        saved.version = 5
      }
      // 旧版本只有歌词字体；升级后沿用为全局字体
      if (!saved.fontFamily && saved.lyricFont) {
        saved.fontFamily = saved.lyricFont
        delete saved.lyricFont
      }
      if (saved.fontFamily === 'kai' || saved.fontFamily === 'round') saved.fontFamily = 'wenkai'
      // 全链路定位日志：tag 统一 PLAYLIST-SOURCE，日志页可直接搜索。
      // savedRaw 为磁盘里读到的值，stateBefore 为覆盖前的内存值，stateAfter 为覆盖后的值，
      // 用来回答「点选写进去了 / 重启后有没有读出来 / 有没有被迁移逻辑重置」。
      const playlistSourceBefore = settingsState.playlistSearchSource || ''
      const playlistSourceSaved = saved.playlistSearchSource === undefined ? '<undefined>' : String(saved.playlistSearchSource)
      Object.assign(settingsState, saved)
      try {
        logEvent('info', 'PLAYLIST-SOURCE',
          `RESTORE_SETTINGS savedRaw=${playlistSourceSaved} stateBefore=${playlistSourceBefore || '<empty>'} stateAfter=${settingsState.playlistSearchSource || '<empty>'} version=${String(saved.version ?? '')}`)
      } catch {}
      delete (settingsState as unknown as Record<string, unknown>).lyricFont
      // custom 的字体栈是动态生成的，不在静态 FONT_STACKS 里，需放行。
      if (settingsState.fontFamily !== 'custom' && !FONT_STACKS[settingsState.fontFamily]) {
        settingsState.fontFamily = 'system'
      }
      if (settingsState.fontFamily === 'custom' && !settingsState.customFontId) {
        settingsState.fontFamily = 'system'
      }
    }
  } catch {}
  applyTheme()
  applyLoggingEnabled()
  applyLogToFile()
  applyVerboseLogs()
  persist()
  // 自定义字体尽早注册，避免启动先闪系统默认字体再切回选中的字体（目标：启动即显示所选字体）。
  // 不 await、不占 bridge 主线程：importFont 的字节复制/Base64 已在原生 executor 后台线程，
  // 只回传一条 dataUrl（见 FontPlugin/46 号档案），这里只发起异步、让出首屏给搜索/播放。
  // applyTheme()→applyFontFamily() 已同步把 CeruFont_<id> 写进字体栈；FontFace 就绪后
  // 用 display:'block' 瞬间切换。loaded Map 与 App.vue/Player.vue 的注册去重，不会重复导入。
  if (settingsState.fontFamily === 'custom' && settingsState.customFontId) {
    void applyCustomFontFamily(settingsState.customFontId)
  }
}

function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settingsState))
  } catch {}
}

export function updateSettings(patch: Partial<AppSettings>): void {
  const verboseChanged =
    patch.verboseLogs !== undefined && patch.verboseLogs !== settingsState.verboseLogs
  const logsChanged =
    patch.logsEnabled !== undefined && patch.logsEnabled !== settingsState.logsEnabled
  const logsToFileChanged =
    patch.logsToFile !== undefined && patch.logsToFile !== settingsState.logsToFile
  // 全链路定位日志（tag 统一 PLAYLIST-SOURCE）：写 playlistSearchSource 时打印
  // key / value / 写入前后 settingsState，并确认 localStorage 真的落盘。
  const tracePlaylistSource = patch.playlistSearchSource !== undefined
  const beforeSource = settingsState.playlistSearchSource || ''
  Object.assign(settingsState, patch)
  persist()
  if (tracePlaylistSource) {
    try {
      const diskValue = (() => {
        const raw = localStorage.getItem(KEY)
        return raw ? String(JSON.parse(raw).playlistSearchSource ?? '') : '<no-key>'
      })()
      logEvent('info', 'PLAYLIST-SOURCE',
        `UPDATE_SETTINGS key=playlistSearchSource value=${String(patch.playlistSearchSource)} before=${beforeSource || '<empty>'} after=${settingsState.playlistSearchSource || '<empty>'} disk=${diskValue || '<empty>'} flush=sync`,
        { settingsBefore: beforeSource, settingsAfter: settingsState.playlistSearchSource, diskValue })
    } catch {}
  }
  if (patch.theme || patch.accent || patch.lyricScale !== undefined) applyTheme()
  if (patch.fontFamily !== undefined) applyFontFamily()
  if (logsChanged) applyLoggingEnabled()
  if (logsToFileChanged) applyLogToFile()
  if (verboseChanged) applyVerboseLogs()
  try {
    const changed = Object.entries(patch)
      .map(([key, value]) => `${key}=${String(value)}`)
      .join('，')
    logEvent('info', 'SETTINGS', `设置已更新：${changed}`, fontProbe())
  } catch {}
}

/** 记录当前字体令牌，用来判断「选了字体但界面没变」到底卡在哪一层。 */
function fontProbe(): string {
  try {
    const style = getComputedStyle(document.documentElement)
    const body = document.body ? getComputedStyle(document.body).fontFamily : 'no-body'
    return [
      `fontFamily=${settingsState.fontFamily}`,
      `--sans=${style.getPropertyValue('--sans').trim().slice(0, 90)}`,
      `--serif=${style.getPropertyValue('--serif').trim().slice(0, 90)}`,
      `body=${body.slice(0, 90)}`
    ].join('；')
  } catch {
    return ''
  }
}

export function applyLoggingEnabled(): void {
  setLoggingEnabled(settingsState.logsEnabled)
}

/** Push the "write logs to local file" switch into the log subsystem. */
export function applyLogToFile(): void {
  setLogToFile(settingsState.logsToFile)
}

/**
 * Re-applies the verbose console capture. Debug builds wire this at startup
 * so the switch can be flipped without reinstalling a separate APK.
 */
export function applyVerboseLogs(): void {
  setVerboseConsoleCapture(settingsState.verboseLogs)
}

const ACCENTS: Record<AccentColor, { brand: string; strong: string; soft: string; softer: string }> = {
  green: {
    brand: '#11bb84',
    strong: '#087b57',
    soft: 'rgba(17, 187, 132, 0.12)',
    softer: 'rgba(17, 187, 132, 0.06)'
  },
  blue: {
    brand: '#2f7cf6',
    strong: '#1f66d8',
    soft: 'rgba(47, 124, 246, 0.12)',
    softer: 'rgba(47, 124, 246, 0.06)'
  },
  purple: {
    brand: '#7c5cff',
    strong: '#6848e8',
    soft: 'rgba(124, 92, 255, 0.13)',
    softer: 'rgba(124, 92, 255, 0.06)'
  },
  orange: {
    brand: '#f08a24',
    strong: '#d97706',
    soft: 'rgba(240, 138, 36, 0.14)',
    softer: 'rgba(240, 138, 36, 0.07)'
  }
}

function applyAccent(): void {
  const accent = ACCENTS[settingsState.accent] ?? ACCENTS.green
  const root = document.documentElement
  root.style.setProperty('--brand', accent.brand)
  root.style.setProperty('--brand-strong', accent.strong)
  root.style.setProperty('--brand-soft', accent.soft)
  root.style.setProperty('--brand-softer', accent.softer)
}

function applyLyricScale(): void {
  // v4：直接是 px 字号，钳制 16~40，写进 CSS 变量供歌词页使用。
  const px = Math.max(16, Math.min(40, Math.round(Number(settingsState.lyricScale) || 24)))
  settingsState.lyricScale = px
  document.documentElement.style.setProperty('--lyric-scale', String(px))
}

/**
 * 字体：系统默认 / 全衬线 / 楷体 / 等宽。
 *
 * 直接覆盖 --sans 与 --serif 两个根令牌，界面和歌词一起换。
 * 每个字体栈末尾都落到 CSS 通用族（serif / monospace / sans-serif），
 * 所以手机上即便没有里面列的具体字体，观感也一定跟系统默认不同，
 * 不会出现「选了没反应」。
 */
// 跟随系统：只留平台自带的通用名，绝不引用随包内置的字体，
// 这样「系统默认」在任何机型上都是手机本来的 UI 字体。
const SANS_STACK =
  "system-ui, -apple-system, 'Roboto', 'Noto Sans SC', 'Noto Sans CJK SC', 'PingFang SC', 'HarmonyOS Sans SC', 'Microsoft YaHei', sans-serif"
const SYSTEM_SERIF_STACK =
  "Georgia, 'Times New Roman', 'Songti SC', STSong, SimSun, serif"
const MONO_STACK =
  "'JetBrains Mono', 'SF Mono', ui-monospace, 'Cascadia Mono', Consolas, 'Noto Sans Mono CJK SC', monospace"

const FONT_STACKS: Record<'system' | 'mono', { sans: string; serif: string; lyric: string }> = {
  // 跟随系统时歌词也用系统 UI 字体；--serif 仍只负责标题/衬线装饰。
  system: { sans: SANS_STACK, serif: SYSTEM_SERIF_STACK, lyric: SANS_STACK },
  mono: { sans: MONO_STACK, serif: MONO_STACK, lyric: MONO_STACK }
}

function currentFontStack(): { sans: string; serif: string; lyric: string } {
  const font = settingsState.fontFamily
  if (font === 'custom' && settingsState.customFontId) {
    // 唯一 family 名打头，后面接系统栈兜底，缺字时自动 fallback。
    const face = `CeruFont_${settingsState.customFontId}`
    return {
      sans: `'${face}', ${SANS_STACK}`,
      serif: `'${face}', ${SYSTEM_SERIF_STACK}`,
      lyric: `'${face}', ${SANS_STACK}`
    }
  }
  return FONT_STACKS[font as 'system' | 'mono'] ?? FONT_STACKS.system
}

function applyFontFamily(): void {
  const stack = currentFontStack()
  const root = document.documentElement
  root.style.setProperty('--sans', stack.sans)
  root.style.setProperty('--serif', stack.serif)
  // 歌词跟着同一个字体走；跟随系统时必须使用 sans，而不是衬线标题字体。
  root.style.setProperty('--lyric-font', stack.lyric)
}

/**
 * 选中自定义字体后由 Settings 调用：先异步加载/注册 FontFace，再重刷根令牌。
 * 加载失败返回 false，调用方据此回退到系统字体。
 */
export async function applyCustomFontFamily(id: string): Promise<boolean> {
  const { applyCustomFont } = await import('./fonts')
  const family = await applyCustomFont(id)
  if (!family) return false
  applyFontFamily()
  return true
}

/** Android reports night mode through the SystemBars plugin; WebView media queries lag. */
let nativeDarkOverride: boolean | null = null

export function setNativeDarkOverride(dark: boolean | null): void {
  nativeDarkOverride = dark
}

export function applyTheme(): void {
  const systemDark =
    nativeDarkOverride ?? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  const dark = settingsState.theme === 'dark' || (settingsState.theme === 'system' && systemDark)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.classList.toggle('dark', dark)
  applyAccent()
  applyLyricScale()
  applyFontFamily()
}

export function registerSettingsHostHooks(): void {
  registerHostHooks({
    settings: {
      get: () => ({ ...settingsState }),
      update: (patch: Record<string, any>) => {
        const allowed: Partial<AppSettings> = {}
        if (patch.theme === 'light' || patch.theme === 'dark' || patch.theme === 'system')
          allowed.theme = patch.theme
        if (typeof patch.showLyrics === 'boolean') allowed.showLyrics = patch.showLyrics
        if (typeof patch.cloudLyrics === 'boolean') allowed.cloudLyrics = patch.cloudLyrics
        if (typeof patch.keepScreenOn === 'boolean') allowed.keepScreenOn = patch.keepScreenOn
        if (typeof patch.playOnHeadset === 'boolean') allowed.playOnHeadset = patch.playOnHeadset
        if (typeof patch.allowAudioMix === 'boolean') allowed.allowAudioMix = patch.allowAudioMix
        if (typeof patch.autoSourceFallback === 'boolean') {
          allowed.autoSourceFallback = patch.autoSourceFallback
        }
        if (typeof patch.systemLyrics === 'boolean') allowed.systemLyrics = patch.systemLyrics
        if (typeof patch.systemLyricsTranslation === 'boolean') {
          allowed.systemLyricsTranslation = patch.systemLyricsTranslation
        }
        updateSettings(allowed)
        return { ...settingsState }
      }
    }
  })
}
