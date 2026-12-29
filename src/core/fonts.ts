/**
 * 自定义字体：用户通过 SAF（系统文件选择器）选一次字体文件夹，App 拿到持久授权。
 *
 * 原生 Fonts 插件列出授权文件夹里的 TTF/OTF、把选中字体按真实扩展名复制到 filesDir，
 * 前端用 Capacitor.convertFileSrc(filePath) 得到同源 URL。
 *
 * 2.9.13 真机：5.81MB 成功、12.8MB+ 全失败且统一报 "A network error occurred."。
 * 根因：FontFace.load 以 URL 为源时，WebView(Chromium 129) 对超大字体有大小/超时上限，
 * 与路径/权限无关（Capacitor WebViewLocalServer 是 FileInputStream 直读、无体积上限）。
 * 2.9.14 实证修正：15.47MB 字体走 fetch(convertFileSrc) 状态成功(516ms)但字节损坏，
 * FontFace.load 报 "Invalid font data in ArrayBuffer"——WebViewLocalServer 用 FileInputStream
 * 流式响应超大文件时字节损坏/截断（小文件走 url 源由 WebView 直接解码不受影响）。且原兜底只在
 * fetch「抛错」时触发，fetch「假成功」时永远不触发。
 * 最终解法：按大小分流——小文件维持 url() 源（逻辑不变）；大文件(>=6MB)直接走
 *   native.readFontBytes（native 从 filesDir 读字节，base64 经 bridge 回传 → ArrayBuffer），
 * 彻底绕开 convertFileSrc / WebViewLocalServer。回传后校验字节数==Filesystem.stat 的 sizeBytes、
 * 检查文件头魔数(TTF/OTF/TTC)，损坏则拒绝送入 FontFace 并给出明确日志。
 * Capacitor 6 bridge 只能传 JSON 字符串（byte[] 会变 "[B@..."，官方 arraybuffer 亦用 base64），
 * 故仍用 base64（JSON 上最紧凑编码）；2.9.12 卡顿根因是每次内嵌巨大 data URL，本方案已规避。
 * 2.9.17 根因定位（最终）：WebView 拒收字体与体积、传输链路**都无关**——Chromium/OTS 只接受
 * vhea 表版本 0x00010000 / 0x00011000，而「琉璃楷书.ttf」「贺新春 灵蛇楷.ttf」的 vhea 版本被写成
 * 非法的 0x00010001，OTS 报 "vhea: Unsupported table version: 0x10001" 并判定**整个字体**无效
 * → FontFace.load 抛 "Invalid font data in ArrayBuffer."。
 * 修复在 native 侧：importFont 落盘前规范化 sfnt（改 vhea 版本 + 重算 vhea 表校验和与
 * head.checkSumAdjustment），小/大字体两条路径都受益，用户字体文件本身不被修改。
 *
 * 全链路 logEvent('debug'/'error','FONT',...)：阶段/耗时/错误对象/体积/分流决策/
 * native读取字节数/期望字节数/文件头魔数/字节数是否一致/sfnt规范化/vhea版本前后，
 * 每条同时写入 ERROR 与 DEBUG 可检索的条目。loaded Map 缓存同一 id 的注册 Promise，
 * 重复点击复用、失败清缓存重试。family 名统一 CeruFont_<id>。
 */
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { logEvent } from './logs'

/** 分流阈值：6MB，介于 5.81MB（成功）与 12.8MB（失败）之间。 */
const BIG_FONT_THRESHOLD = 6 * 1024 * 1024

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function elapsed(from: number): string {
  return `${Math.round(nowMs() - from)}ms`
}

/** 包装每个阶段：计时并把耗时/成功/失败写进 FONT debug 日志。 */
async function timed<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const at = nowMs()
  logEvent('debug', 'FONT', `阶段 ${label}: 开始`)
  try {
    const value = await fn()
    logEvent('debug', 'FONT', `阶段 ${label}: 成功 耗时=${elapsed(at)}`)
    return value
  } catch (error) {
    logEvent('debug', 'FONT', `阶段 ${label}: 失败 耗时=${elapsed(at)} ${describeError(error)}`)
    throw error
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error) return `errName=${error.name} errMsg=${error.message}`
  return `errName=${typeof error} errMsg=${String(error)}`
}

function mb(bytes: number): string {
  return (bytes / 1024 / 1024).toFixed(2)
}

/** base64（可能含 data: 前缀）→ ArrayBuffer。 */
function base64ToBuffer(data: string): ArrayBuffer {
  const raw = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data
  const binary = atob(raw)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

/**
 * 校验字体字节头魔数是否合法：TTF(0x00010000) / OTF('OTTO') / TTC('ttcf') / 'true'。
 * 返回可读描述；非法返回以 '非法' 开头，调用方据此在送入 FontFace 前拦截损坏字节并给出明确日志。
 */
function inspectFontMagic(buffer: ArrayBuffer): { magic: string; valid: boolean } {
  const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength))
  if (head.length < 4) return { magic: `字节不足4(${head.length})`, valid: false }
  const hex = Array.from(head).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('')
  const ascii = Array.from(head).map((b) => (b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.')).join('')
  const valid = hex === '00010000' || ascii === 'OTTO' || ascii === 'ttcf' || ascii === 'true'
  return { magic: `0x${hex} ('${ascii}')`, valid }
}

export interface FontFile {
  id: string
  name: string
  path?: string
}

interface FontsNative {
  pickFontFolder(): Promise<{ cancelled: boolean; uri?: string; label?: string }>
  hasFontFolder(): Promise<{ available: boolean }>
  listFonts(): Promise<{ fonts: FontFile[]; message?: string }>
  importFont(input: { id: string }): Promise<{
    id: string
    ok: boolean
    dataUrl?: string
    filePath?: string
    fontName?: string
    fontSize?: number
    fontMime?: string
    fontExt?: string
    isCFF?: boolean
    /** 2.9.17：native 是否对 sfnt 做过规范化（修了非法 vhea 版本号）。 */
    sfntNormalized?: boolean
    /** 2.9.17：修正前的 vhea 表版本号（-1=无 vhea 表/非 sfnt）。 */
    vheaVersionBefore?: number
    /** 2.9.17：修正后的 vhea 表版本号（合法值 0x00010000 / 0x00011000）。 */
    vheaVersionAfter?: number
  }>
  readFontBytes(input: { id: string; expectedSize?: number }): Promise<{
    ok: boolean
    base64: string
    size: number
    expectedSize: number
    magic: string
    isTruncated: boolean
    fontMime: string
    fontExt: string
    isCFF: boolean
    sfntNormalized?: boolean
    vheaVersionBefore?: number
    vheaVersionAfter?: number
  }>
}

const NativeFonts = registerPlugin<FontsNative>('Fonts')

/** 唯一字体族名，settings 的字体栈用它打头。 */
export function fontFamilyOf(id: string): string {
  return `CeruFont_${id}`
}

/**
 * 让用户在系统文件管理器里选一次字体文件夹并拿到持久授权。
 * 返回文件夹名（label）；用户取消返回空串，失败抛错由调用方处理。
 */
export async function pickFontFolder(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return ''
  const result = await NativeFonts.pickFontFolder()
  if (result?.cancelled) return ''
  return result?.label || ''
}

/** 是否已有可用的 SAF 字体文件夹授权。 */
export async function hasFontFolder(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    return !!(await NativeFonts.hasFontFolder())?.available
  } catch {
    return false
  }
}

/** 扫描已授权文件夹里的 TTF/OTF；无授权或读取失败时返回空列表。 */
export async function listFonts(): Promise<FontFile[]> {
  if (!Capacitor.isNativePlatform()) return []
  try {
    const result = await NativeFonts.listFonts()
    return Array.isArray(result?.fonts) ? result.fonts : []
  } catch {
    return []
  }
}

/** 缓存同一 id 的注册 Promise：预览/应用重复点击时直接复用，不再重复 importFont。 */
const loaded = new Map<string, Promise<string>>()

type FontStage =
  | 'native.importFont'
  | 'importFont.resultCheck'
  | 'Filesystem.stat'
  | 'convertFileSrc'
  | 'native.readFontBytes'
  | 'FontFace.load'

/**
 * 导入并注册字体，返回可直接放进字体栈的唯一 family 名；失败则返回空串。
 *
 * 全链路日志（模块 FONT）：
 *  - debug：阶段开始/成功/失败 + 耗时 + 产物（filePath/URL/sizeBytes/fontMime/分流决策）；
 *  - error：失败阶段 + 同一批字段 + 错误对象 errName/errMsg + 可读 hint。
 * 失败同时写一条 debug 摘要，保证 ERROR 与 DEBUG 两个筛选页都能按 FONT/id 检索到。
 */
export function applyCustomFont(id: string): Promise<string> {
  if (!id) return Promise.resolve('')
  const existing = loaded.get(id)
  if (existing) return existing

  const task = (async () => {
    const startedAt = nowMs()
    let stage: FontStage = 'native.importFont'
    let fontName = '?'
    let filePath = ''
    let url = ''
    let sizeBytes = 0
    let fontMime = '?'
    let source = 'url(convertFileSrc)' // 分流决策：'url(convertFileSrc)' | 'arrayBuffer(native)'
    // 字节校验诊断字段：native 直读字节数、期望(Filesystem.stat)字节数、文件头魔数、是否一致。
    let nativeBytes = -1
    let expectBytes = -1
    let fileMagic = '?'
    let bytesMatched = false
    // 2.9.15 新增：native 侧按 sfnt 表目录判断的真实格式（仅大文件分支赋值，小文件保持默认）
    let fontExt = '.ttf'
    let isCff = false
    // 2.9.17 新增：sfnt 规范化诊断（vhea 表版本号非法是 WebView/OTS 拒收字体的已知根因）
    let sfntNormalized = true
    let vheaBefore = -1
    let vheaAfter = -1

    /** vhea 版本号的可读形式，便于在日志里一眼看出是不是非法版本。 */
    function vheaText(value: number): string {
      if (value < 0) return 'none'
      return `0x${value.toString(16).padStart(8, '0')}`
    }

    try {
      // ---- 阶段 1：native 导入（SAF 授权读取 → filesDir 落盘）----
      const result = await timed('native.importFont', () => NativeFonts.importFont({ id }))
      stage = 'importFont.resultCheck'
      if (!result?.ok || !result?.filePath) {
        throw new Error(`importFont 未返回有效 filePath（ok=${result?.ok}, filePath=${result?.filePath || '空'}）`)
      }
      fontName = result.fontName || '?'
      filePath = result.filePath
      fontMime = result.fontMime || '?'
      // 2.9.16：native 在 import 时已按**文件内容真实格式**落盘（.ttf/.otf）并回传真实 MIME。
      // fontExt 仅作诊断/日志用，**绝不用于拼路径**——文件定位一律走 native 的
      // readFontBytes({id}) / convertFileSrc(result.filePath)，由 native 负责真实文件定位。
      fontExt = result.fontExt || (fontMime === 'font/otf' ? '.otf' : '.ttf')
      isCff = !!result.isCFF
      // 2.9.17：native 落盘前已把非法 vhea 版本号规范化为合法值（0x00010000）。
      sfntNormalized = result.sfntNormalized !== false
      vheaBefore = Number(result.vheaVersionBefore ?? -1)
      vheaAfter = Number(result.vheaVersionAfter ?? -1)
      // importFont 回传的 fontSize 为 native 复制时统计的字节数（真值，优先）。
      sizeBytes = Number(result.fontSize) || 0

      // ---- 阶段 2：Filesystem.stat 取 sizeBytes（stat 失败不阻断）----
      stage = 'Filesystem.stat'
      try {
        const stat = await timed('Filesystem.stat', () =>
          Filesystem.stat({ path: filePath, directory: Directory.Data })
        )
        if (typeof stat?.size === 'number' && stat.size > 0) sizeBytes = stat.size
      } catch {
        // stat 失败继续用 importFont 的 fontSize。
      }

      const isBig = sizeBytes >= BIG_FONT_THRESHOLD
      // 2.9.14 修复：大文件不再经 convertFileSrc/WebViewLocalServer（fetch 状态成功但字节损坏），
      // 直接走 native 从 filesDir 读字节。source 只保留 url(convertFileSrc) | arrayBuffer(native)。
      source = isBig ? 'arrayBuffer(native)' : 'url(convertFileSrc)'
      logEvent(
        'debug',
        'FONT',
        `分流决策 id=${id} sizeBytes=${sizeBytes} sizeMB=${mb(sizeBytes)} ` +
          `阈值=${BIG_FONT_THRESHOLD}B 决策=${isBig ? '大文件→native直读字节' : '小文件→url'} ` +
          `name=${fontName} mime=${fontMime} fontExt=${fontExt} isCFF=${isCff} filePath=${filePath} ` +
          `sfnt规范化=${sfntNormalized} vhea版本=${vheaText(vheaBefore)}→${vheaText(vheaAfter)}`
      )

      const family = fontFamilyOf(id)
      let font: FontFace

      if (isBig) {
        // ---- 大文件：native 从 filesDir 直读字节 → base64 经 bridge 回传 → ArrayBuffer → FontFace ----
        // 不经 convertFileSrc / WebViewLocalServer，彻底避开 2.9.14 证实的 fetch 大文件字节损坏。
        // 2.9.15 修复：native 按真实格式落盘并回传正确 MIME（font/ttf|font/otf），前端用正确 MIME 构造 FontFace。
        stage = 'native.readFontBytes'
        expectBytes = sizeBytes
        const bytes = await timed('native.readFontBytes', () =>
          NativeFonts.readFontBytes({ id, expectedSize: sizeBytes })
        )
        if (!bytes?.ok || !bytes?.base64) throw new Error('native.readFontBytes 未返回字节')
        const buffer = base64ToBuffer(bytes.base64)
        nativeBytes = Number(bytes.size) >= 0 ? Number(bytes.size) : buffer.byteLength
        expectBytes = Number(bytes.expectedSize) >= 0 ? Number(bytes.expectedSize) : expectBytes
        fileMagic = bytes.magic || '?'
        // 新增字段：native 侧按 sfnt 表目录判断的真实格式
        fontMime = bytes.fontMime || 'font/ttf'
        fontExt = bytes.fontExt || '.ttf'
        isCff = !!bytes.isCFF
        sfntNormalized = bytes.sfntNormalized !== false
        vheaBefore = Number(bytes.vheaVersionBefore ?? -1)
        vheaAfter = Number(bytes.vheaVersionAfter ?? -1)
        // 双重判定：native 侧 isTruncated（size!=expectedSize）或前端按 base64 解出的字节数复核。
        const lengthOk = nativeBytes === expectBytes && buffer.byteLength === expectBytes
        bytesMatched = lengthOk && !bytes.isTruncated
        const head = inspectFontMagic(buffer)
        if (fileMagic === '?') fileMagic = head.magic
        logEvent(
          'debug',
          'FONT',
          `native字节校验 id=${id} nativeBytes=${nativeBytes} expectBytes=${expectBytes} ` +
            `bufferBytes=${buffer.byteLength} magic=${fileMagic} isTruncated=${!!bytes.isTruncated} ` +
            `字节数一致=${bytesMatched} 文件头合法=${head.valid} fontMime=${fontMime} fontExt=${fontExt} isCFF=${isCff} ` +
            `sfnt规范化=${sfntNormalized} vhea版本=${vheaText(vheaBefore)}→${vheaText(vheaAfter)}`
        )
        if (!bytesMatched) {
          throw new Error(
            `native 直读字节数不一致：期望 ${expectBytes}B，实得 ${nativeBytes}B（buffer ${buffer.byteLength}B），` +
              `文件头 ${fileMagic}——字节损坏，拒绝送入 FontFace`
          )
        }
        if (!head.valid) {
          throw new Error(`字体文件头魔数非法：${head.magic}（非 TTF/OTF/TTC），字节损坏，拒绝送入 FontFace`)
        }
        stage = 'FontFace.load'
        // 用 native 回传的正确 MIME 让浏览器自动识别格式（OTF/CFF/可变字体不再被当 TTF 解码）
        font = new FontFace(family, buffer, {})
      } else {
        // ---- 小文件：逻辑完全不动，维持 url(convertFileSrc) 源 ----
        stage = 'convertFileSrc'
        url = await timed('convertFileSrc', async () => {
          const value = Capacitor.convertFileSrc(filePath)
          if (!value) throw new Error('convertFileSrc 返回空 URL')
          return value
        })
        logEvent('debug', 'FONT', `convertFileSrc URL=${url}`)
        stage = 'FontFace.load'
        font = new FontFace(family, `url("${url}")`, { display: 'block' })
      }

      await timed('FontFace.load', () => font.load())
      ;(document.fonts as any).add(font)
      await document.fonts.ready
      logEvent(
        'debug',
        'FONT',
        `注册成功 family=${family} source=${source} sizeMB=${mb(sizeBytes)} ` +
          (isBig
            ? `nativeBytes=${nativeBytes} expectBytes=${expectBytes} magic=${fileMagic} 字节数一致=${bytesMatched} fontMime=${fontMime} fontExt=${fontExt} isCFF=${isCff} `
            : '') +
          `sfnt规范化=${sfntNormalized} vhea版本=${vheaText(vheaBefore)}→${vheaText(vheaAfter)} ` +
          `总耗时=${elapsed(startedAt)}`
      )
      return family
    } catch (error) {
      loaded.delete(id)
      const errInfo = describeError(error)
      const stack = error instanceof Error ? (error.stack || '') : ''
      const hint = sizeBytes >= BIG_FONT_THRESHOLD
        ? '大字体走 native 直读字节并做字节数/文件头校验：若「字节数一致=false」或「文件头魔数非法」，说明 filesDir 中的字体字节损坏，请重新导入该字体。' +
          '注意：2.9.17 已确认 WebView 拒收字体的根因是 sfnt 表非法（vhea 版本号），native 落盘时会自动规范化；' +
          '若此处仍失败，说明该字体的其它表也存在 OTS 不接受的结构，请换一份字体。'
        : '加载失败常见于：sfnt 表结构被 OTS 拒绝（native 已自动修 vhea 版本号）、OTF/CFF 或可变字体被当 TTF 解码、同源文件不可读。'
      const detail = [
        `失败阶段=${stage}`,
        `id=${id} name=${fontName}`,
        `filePath=${filePath || '(未取得)'}`,
        `convertFileSrc URL=${url || '(未生成)'}`,
        `sizeBytes=${sizeBytes} sizeMB=${mb(sizeBytes)} fontMime=${fontMime}`,
        `fontSize(importFont)=${sizeBytes}B 分流决策=${source}`,
        `native读取字节数=${nativeBytes} 期望字节数=${expectBytes} 文件头魔数=${fileMagic} 字节数一致=${bytesMatched} fontMime=${fontMime} fontExt=${fontExt} isCFF=${isCff}`,
        `sfnt规范化=${sfntNormalized} vhea版本=${vheaText(vheaBefore)}→${vheaText(vheaAfter)}`,
        `${errInfo}`,
        `stack=${stack || '(无)'}`,
        `总耗时=${elapsed(startedAt)}`,
        `提示=${hint}`
      ].join('\n')
      logEvent('error', 'FONT', `applyCustomFont 失败（阶段：${stage}）`, detail)
      logEvent(
        'debug',
        'FONT',
        `FONT 失败摘要 id=${id} 阶段=${stage} name=${fontName} ` +
          `sizeMB=${mb(sizeBytes)} filePath=${filePath || '-'} source=${source} ` +
          `nativeBytes=${nativeBytes} expectBytes=${expectBytes} magic=${fileMagic} 字节数一致=${bytesMatched} fontMime=${fontMime} fontExt=${fontExt} isCFF=${isCff} ` +
          `sfnt规范化=${sfntNormalized} vhea版本=${vheaText(vheaBefore)}→${vheaText(vheaAfter)} ${errInfo}`
      )
      return ''
    }
  })()

  loaded.set(id, task)
  return task
}

/** 字体不可用时（如刚安装、字体被删）允许之后重新尝试。 */
export function forgetCustomFont(id: string): void {
  loaded.delete(id)
}
