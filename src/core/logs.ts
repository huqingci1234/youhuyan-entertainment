import { reactive } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'

export type LogLevel = 'error' | 'warn' | 'info' | 'debug'

export interface LogEntry {
  id: number
  time: number
  level: LogLevel
  module: string
  message: string
  detail?: string
}

const STORAGE_KEY = 'ceru.logs.v1'
const MAX_ENTRIES = 3000
const MAX_DETAIL = 4000

export const logState = reactive({
  entries: [] as LogEntry[]
})

let nextId = 1
let saveTimer: ReturnType<typeof setTimeout> | null = null
let installed = false

function safeString(value: unknown): string {
  if (value instanceof Error) return redactLogText(value.stack || value.message)
  if (typeof value === 'string') return redactLogText(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return redactLogText(JSON.stringify(value, (key, v) => /^(?:password|passwd|cookie|authorization|token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|client[_-]?secret|secret|credential|seed|capability)$/i.test(key) ? '[redacted]' : v))
  } catch {
    return String(value)
  }
}
export function redactLogText(text: string): string {
  return text.replace(/CERU_KEY-[A-Za-z0-9_-]+/g,'[redacted]')
    .replace(/([?&](?:key|api_key|apikey|auth|token|access_token|refresh_token|password|secret|client_secret|code|nonce|state)=)[^&\s"'<>]+/gi,'$1[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi,'$1[redacted]')
    .replace(/(\bAuthorization\s*[:=]\s*)Basic\s+[A-Za-z0-9._~+/=-]+/gi,'$1[redacted]')
    .replace(/(\b(?:Cookie|Set-Cookie|Password)\s*[:=]\s*)[^\r\n]+/gi,'$1[redacted]')
    .replace(/("(?:password|passwd|cookie|authorization|token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|client[_-]?secret|secret|credential|seed|capability)"\s*:\s*")[^"]*"/gi,'$1[redacted]"')
}

function load(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw)
    if (!Array.isArray(saved)) return
    const entries: LogEntry[] = []
    for (const item of saved) {
      if (!item || typeof item !== 'object') continue
      const level = item.level === 'error' || item.level === 'warn' || item.level === 'debug'
        ? item.level
        : 'info'
      const message = redactLogText(String(item.message ?? '')).slice(0, 2000)
      if (!message) continue
      entries.push({
        id: Number(item.id) || nextId++,
        time: Number(item.time) || Date.now(),
        level,
        module: String(item.module ?? 'APP').slice(0, 40),
        message,
        detail: item.detail ? redactLogText(String(item.detail)).slice(0, MAX_DETAIL) : undefined
      })
    }
    logState.entries = entries.slice(-MAX_ENTRIES)
    nextId = Math.max(nextId, ...logState.entries.map((entry) => entry.id + 1))
  } catch {
    logState.entries = []
  }
}

function persistNow(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logState.entries))
  } catch {}
}

function schedulePersist(): void {
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    persistNow()
  }, 250)
}

function trim(): void {
  let totalChars = 0
  for (const entry of logState.entries) {
    totalChars += entry.message.length + (entry.detail?.length ?? 0)
  }
  while (
    logState.entries.length > MAX_ENTRIES ||
    (totalChars > 2_500_000 && logState.entries.length > 1)
  ) {
    const removed = logState.entries.shift()
    if (!removed) break
    totalChars -= removed.message.length + (removed.detail?.length ?? 0)
  }
}

let loggingEnabled = true

/** Master switch for the run log; settings restores it on startup. */
export function setLoggingEnabled(enabled: boolean): void {
  if (loggingEnabled === enabled) return
  if (!enabled) logEvent('debug', 'DEBUG', '运行日志已关闭')
  loggingEnabled = enabled
  if (enabled) logEvent('debug', 'DEBUG', '运行日志已开启')
}

export function logEvent(
  level: LogLevel,
  module: string,
  message: string,
  detail?: unknown
): void {
  if (!loggingEnabled) return
  try {
    const text = redactLogText(String(message ?? '')).trim()
    if (!text) return
    const entry: LogEntry = {
      id: nextId++,
      time: Date.now(),
      level,
      module: String(module || 'APP').slice(0, 40),
      message: text.slice(0, 2000)
    }
    const detailText = detail === undefined || detail === null ? '' : safeString(detail)
    if (detailText) entry.detail = detailText.slice(0, MAX_DETAIL)
    logState.entries.push(entry)
    trim()
    schedulePersist()
    if (fileSinkEnabled) {
      buffer.push(formatLogLine(entry))
      scheduleFlush()
    }
  } catch {}
}

export function clearLogs(): void {
  logState.entries.splice(0, logState.entries.length)
  persistNow()
}

export function logCounts(): { total: number; errors: number; warns: number } {
  let errors = 0
  let warns = 0
  for (const entry of logState.entries) {
    if (entry.level === 'error') errors += 1
    else if (entry.level === 'warn') warns += 1
  }
  return { total: logState.entries.length, errors, warns }
}

export function buildLogReport(meta: Record<string, string | number>): string {
  const lines: string[] = []
  lines.push('尤湖沿娱乐 · YOUHUYAN ENTERTAINMENT 运行日志')
  lines.push('='.repeat(42))
  for (const [key, value] of Object.entries(meta)) {
    lines.push(`${key}: ${value}`)
  }
  lines.push(`导出时间: ${new Date().toISOString()}`)
  lines.push('')
  lines.push(`日志条数: ${logState.entries.length}`)
  lines.push('-'.repeat(42))
  for (const entry of logState.entries) {
    const time = new Date(entry.time)
    const stamp = `${time.getFullYear()}-${String(time.getMonth() + 1).padStart(2, '0')}-${String(
      time.getDate()
    ).padStart(2, '0')} ${String(time.getHours()).padStart(2, '0')}:${String(
      time.getMinutes()
    ).padStart(2, '0')}:${String(time.getSeconds()).padStart(2, '0')}.${String(
      time.getMilliseconds()
    ).padStart(3, '0')}`
    lines.push(`[${stamp}] ${entry.level.toUpperCase().padEnd(5)} ${entry.module}  ${entry.message}`)
    if (entry.detail) {
      for (const line of entry.detail.split('\n')) lines.push(`    ${line}`)
    }
  }
  return lines.join('\n')
}

let verboseOriginals: {
  log: (...args: unknown[]) => void
  info: (...args: unknown[]) => void
  debug: (...args: unknown[]) => void
} | null = null

/**
 * Toggles the info-level breadcrumb of every console.log/info/debug call.
 * Debug builds can flip this at runtime from the settings page; ordinary
 * builds keep the switch disabled.
 */
export function setVerboseConsoleCapture(enabled: boolean): void {
  if (enabled && !verboseOriginals) {
    verboseOriginals = {
      log: console.log.bind(console),
      info: console.info.bind(console),
      debug: console.debug.bind(console)
    }
    const capture = (level: 'log' | 'info' | 'debug', original: (...args: unknown[]) => void) =>
      (...args: unknown[]) => {
        try {
          logEvent('info', 'CONSOLE', args.map(safeString).join(' '), `console.${level}`)
        } catch {}
        original(...args)
      }
    console.log = capture('log', verboseOriginals.log)
    console.info = capture('info', verboseOriginals.info)
    console.debug = capture('debug', verboseOriginals.debug)
    logEvent('debug', 'DEBUG', '详细日志已开启：console.log/info/debug 会写入运行日志')
    return
  }
  if (!enabled && verboseOriginals) {
    console.log = verboseOriginals.log
    console.info = verboseOriginals.info
    console.debug = verboseOriginals.debug
    verboseOriginals = null
    logEvent('debug', 'DEBUG', '详细日志已关闭')
  }
}

/* ------------------------------------------------------------------------- *
 * Local file sink (Markdown, Obsidian-friendly)
 *
 * Writes to the Android public Documents directory, which is readable/writable
 * without SAF or runtime permissions on Android 11+, and — importantly — is
 * directly readable by the lead on the phone (/sdcard/Documents/...).
 * All I/O is fire-and-forget and buffered so the log/UI path never blocks.
 * ------------------------------------------------------------------------- */

/** Directory.Documents maps to Environment.DIRECTORY_DOCUMENTS on Android. */
const LOG_FILE_DIR = Directory.Documents
const LOG_FILE_NAME = '尤湖沿娱乐-日志.md'
/** Human-readable absolute path shown in the UI / used by the lead to read. */
export const LOG_FILE_DISPLAY_PATH = `/sdcard/Documents/${LOG_FILE_NAME}`
const MAX_FILE_BYTES = 2 * 1024 * 1024
const FLUSH_INTERVAL_MS = 300
const FLUSH_BATCH_SIZE = 20

let fileSinkEnabled = false
let fileHeaderWritten = false
let fileWriteFailed = false
let buffer: string[] = []
let flushTimer: ReturnType<typeof setTimeout> | null = null
let flushChain: Promise<void> = Promise.resolve()

/** Escape a value so it cannot break Markdown inline/code formatting. */
function mdEscape(text: string): string {
  return text
    .replace(/`/g, 'ˋ')
    .replace(/\*/g, '＊')
    .replace(/_/g, '＿')
    .replace(/\r?\n/g, ' ⏎ ')
    .replace(/\|/g, '｜')
}

function formatTimestamp(time: number): string {
  const d = new Date(time)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
    d.getMinutes()
  )}:${p(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`
}

/** One line: `[时间] **级别** `TAG` 消息 {key:value,...}` (Markdown inline). */
function formatLogLine(entry: LogEntry): string {
  const extras: string[] = []
  if (entry.detail) extras.push(`detail:${entry.detail}`)
  const tail = extras.length ? ` {${extras.map(mdEscape).join(',')}}` : ''
  return `\`[${formatTimestamp(entry.time)}]\` **${entry.level.toUpperCase()}** \`${mdEscape(
    entry.module
  )}\` ${mdEscape(entry.message)}${tail}`
}

async function ensureHeader(): Promise<void> {
  if (fileHeaderWritten) return
  fileHeaderWritten = true
  const header = [
    '# 尤湖沿娱乐 运行日志',
    '',
    '> 由 Logs.vue「写入本地文件」开关自动生成。每行一条日志，用 Obsidian 打开即可阅读。',
    '',
    ''
  ].join('\n')
  await Filesystem.writeFile({
    path: LOG_FILE_NAME,
    directory: LOG_FILE_DIR,
    data: header,
    encoding: Encoding.UTF8
  })
}

/** Keep the file bounded: if it grew past 2MB, rewrite the tail portion. */
async function trimFileIfNeeded(): Promise<void> {
  try {
    const stat = await Filesystem.stat({ path: LOG_FILE_NAME, directory: LOG_FILE_DIR })
    if (stat.size <= MAX_FILE_BYTES) return
    const { data } = await Filesystem.readFile({
      path: LOG_FILE_NAME,
      directory: LOG_FILE_DIR,
      encoding: Encoding.UTF8
    })
    const lines = String(data).split('\n')
    const kept = lines.slice(-1000).join('\n')
    await Filesystem.writeFile({
      path: LOG_FILE_NAME,
      directory: LOG_FILE_DIR,
      data: `# 尤湖沿娱乐 运行日志（已自动截断，仅保留最近 1000 行）\n\n${kept}`,
      encoding: Encoding.UTF8
    })
  } catch {
    // best-effort; next append still works
  }
}

function flushBuffer(): void {
  if (!fileSinkEnabled || buffer.length === 0) return
  const lines = buffer
  buffer = []
  flushChain = flushChain
    .then(async () => {
      await ensureHeader()
      await trimFileIfNeeded()
      await Filesystem.appendFile({
        path: LOG_FILE_NAME,
        directory: LOG_FILE_DIR,
        data: lines.join('\n') + '\n',
        encoding: Encoding.UTF8
      })
    })
    .catch(() => {
      // One I/O failure disables the sink so we don't spam a broken path.
      fileWriteFailed = true
      fileSinkEnabled = false
      buffer = []
    })
}

function scheduleFlush(force = false): void {
  if (!fileSinkEnabled) return
  if (force) {
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    flushBuffer()
    return
  }
  if (buffer.length >= FLUSH_BATCH_SIZE) {
    flushBuffer()
    return
  }
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null
      flushBuffer()
    }, FLUSH_INTERVAL_MS)
  }
}

/** Enable/disable the local Markdown file sink (called from settings). */
export function setLogToFile(enabled: boolean): void {
  if (fileSinkEnabled === enabled) return
  fileSinkEnabled = enabled
  if (!enabled) {
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    flushBuffer()
    return
  }
  if (fileWriteFailed) return // do not retry a path that already failed
  fileHeaderWritten = false
  // Persist every log already in memory so the file is useful immediately.
  buffer = logState.entries.map(formatLogLine)
  scheduleFlush(true)
}

/** Absolute path (as seen on the phone) where the Markdown log lives. */
export function logFilePath(): string {
  return Capacitor.isNativePlatform()
    ? LOG_FILE_DISPLAY_PATH
    : `${LOG_FILE_DISPLAY_PATH}（网页预览：浏览器 IndexedDB，路径仅示意）`
}

/** Flush pending lines now — call before the app is backgrounded/closed. */
export function flushLogFile(): void {
  if (flushTimer) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  flushBuffer()
}

/**
 * Installs global capture once.
 *
 * 2026-12-17 修复：此前只劫持 console.error / console.warn，插件 worker 的
 * info 级日志（MF 适配层加载、comments provider 被调用）走
 * core.log.info → sandbox console.info → 宿主 console.info → 无人捕获 → 丢失，
 * 导致真机日志里相关计数恒为 0。现已把 console.info / console.log /
 * console.debug 一并纳入捕获，worker 侧日志才能落进 /sdcard/Documents/尤湖沿娱乐-日志.md。
 */
export function installLogCapture(): void {
  if (installed) return
  installed = true
  load()

  const originalError = console.error.bind(console)
  const originalWarn = console.warn.bind(console)
  const originalInfo = console.info.bind(console)
  const originalLog = console.log.bind(console)
  const originalDebug = console.debug.bind(console)

  console.error = (...args: unknown[]) => {
    try {
      logEvent('error', 'CONSOLE', args.map(safeString).join(' '))
    } catch {}
    originalError(...args)
  }
  console.warn = (...args: unknown[]) => {
    try {
      logEvent('warn', 'CONSOLE', args.map(safeString).join(' '))
    } catch {}
    originalWarn(...args)
  }
  console.info = (...args: unknown[]) => {
    try {
      logEvent('info', 'CONSOLE', args.map(safeString).join(' ').slice(0, 800))
    } catch {}
    originalInfo(...args)
  }
  console.log = (...args: unknown[]) => {
    try {
      // console.log 量大（worker 的每条 info 都走这里），截断到 400 字符防日志撑爆
      logEvent('info', 'CONSOLE', args.map(safeString).join(' ').slice(0, 400))
    } catch {}
    originalLog(...args)
  }
  console.debug = (...args: unknown[]) => {
    try {
      logEvent('debug', 'CONSOLE', args.map(safeString).join(' '))
    } catch {}
    originalDebug(...args)
  }

  window.addEventListener('error', (event) => {
    logEvent(
      'error',
      'RUNTIME',
      event.message || '未捕获的运行错误',
      event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : ''
    )
  })
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    logEvent('error', 'PROMISE', safeString(reason?.message ?? reason ?? '未处理的 Promise 拒绝'))
  })
  window.addEventListener('pagehide', () => {
    persistNow()
    flushLogFile()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      persistNow()
      flushLogFile()
    }
  })
}
