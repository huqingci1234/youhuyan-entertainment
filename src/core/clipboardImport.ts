import { Capacitor } from '@capacitor/core'
import { Clipboard } from '@capacitor/clipboard'
import { confirmState, confirmAction } from './confirm'
import { allImporters, importPlaylist, notify, pluginState, type PlaylistImporterHandle } from './plugin/manager'
import { commitPlaylistImport } from './library'
import { detectPlaylistLink } from './playlistLinkDetect'
import type { Router } from 'vue-router'

/**
 * 方案 A：前台恢复后读剪贴板，命中已安装插件支持的歌单链接就弹确认窗，
 * 确认则复用现有 importPlaylist → commitPlaylistImport 链路（保留手动导入入口）。
 */
const DEDUPE_KEY = 'ceru.clipboardImport.lastUrl.v1'
const IGNORED_KEY = 'ceru.clipboardImport.ignoredUrl.v1'
const READ_DELAY_MS = 250

let inFlight = false
let lastTimer: ReturnType<typeof setTimeout> | undefined

function readStored(key: string): string {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}
function writeStored(key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* 隐私模式下忽略 */ }
}
function clearStored(key: string): void {
  try { localStorage.removeItem(key) } catch { /* 忽略 */ }
}

async function readClipboard(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    try {
      const { value } = await Clipboard.read()
      return value || ''
    } catch {
      // Capacitor WebView 在前台/获焦限制下读不到时静默跳过。
      return ''
    }
  }
  try {
    return await navigator.clipboard?.readText?.() ?? ''
  } catch {
    return ''
  }
}

/** 按平台选导入器：LX 优先（不依赖插件登录态），其次 MusicFree providerId。 */
function pickImporter(platform: string, importerHint: string): PlaylistImporterHandle | undefined {
  const importers = allImporters()
  return importers.find(item => item.id === importerHint)
    ?? importers.find(item => item.providerId === platform)
    ?? importers.find(item => item.providerId === ({
      kw: 'kuwo', kg: 'kugou', tx: 'qq', wy: 'netease', mg: 'migu'
    } as Record<string, string>)[platform])
}

/** 前台恢复的入口：延迟 250ms 后读一次剪贴板并编排确认导入。 */
export function scheduleClipboardImportCheck(router?: Router): void {
  if (inFlight) return
  if (lastTimer) clearTimeout(lastTimer)
  lastTimer = setTimeout(() => {
    lastTimer = undefined
    void runClipboardImportCheck(router)
  }, READ_DELAY_MS)
}

export function stopClipboardImportWatch(): void {
  if (lastTimer) clearTimeout(lastTimer)
  lastTimer = undefined
}

export async function runClipboardImportCheck(router?: Router): Promise<void> {
  if (inFlight) return
  // 全局单例 confirm 可能被登录/删除确认占用，或本流程自己正在弹窗，必须跳过。
  if (confirmState.open) return
  if (!pluginState.initialized || pluginState.loading) return
  if (!pluginState.plugins.some(plugin => plugin.running && (plugin.playlistImporters?.length ?? 0) > 0)) return

  inFlight = true
  try {
    const detected = detectPlaylistLink(await readClipboard())
    if (!detected) return
    // 已成功导入过的链接不再打扰；用户取消过的链接也不再重复弹。
    if (readStored(DEDUPE_KEY) === detected.url || readStored(IGNORED_KEY) === detected.url) return
    const importer = pickImporter(detected.platform, detected.importerHint)
    // 没装对应平台插件就不弹空窗。
    if (!importer) return

    const confirmed = await confirmAction({
      title: `检测到${detected.platformName}歌单`,
      body: '是否导入这个歌单？',
      confirmText: '确认导入',
      cancelText: '取消'
    })
    if (!confirmed) {
      writeStored(IGNORED_KEY, detected.url)
      return
    }

    try {
      const result = await importPlaylist(importer, detected.url)
      if (!result.tracks.length) throw new Error('没有解析到歌曲：歌单可能为空或未公开')
      const committed = commitPlaylistImport([{ name: result.name || importer.title, tracks: result.tracks }])
      // 只在成功后写去重 key；失败清掉，允许下次复制后重试（一苇载音事故 5 的教训）。
      clearStored(IGNORED_KEY)
      writeStored(DEDUPE_KEY, detected.url)
      notify(`已导入「${result.name || importer.title}」`, 'success')
      if (router) {
        const failure = router.push('/playlist/' + committed.createdIds[0])
        if (failure && typeof failure.catch === 'function') void failure.catch(() => undefined)
      }
    } catch (error: any) {
      clearStored(DEDUPE_KEY)
      clearStored(IGNORED_KEY)
      notify(`自动导入失败：${error?.message ?? error}`, 'error')
    }
  } finally {
    inFlight = false
  }
}
