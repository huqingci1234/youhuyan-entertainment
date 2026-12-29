import { LX_SOURCE_NAMES } from './plugin/lx-catalog'
import { validateRemoteUrl } from './plugin/network'

/**
 * 方案 A：剪贴板/分享文本里的歌单链接自动识别。
 * 域名白名单复用 LX 的 kuwo/kugou/qq/163/migu（lx-playlists.ts:53），只认公开歌单链接，
 * 歌曲链接与短链返回 null。平台中文名复用 LX_SOURCE_NAMES（musicfree 适配器的展示名由 importer.title 提供）。
 */
export type PlaylistPlatform = 'kw' | 'kg' | 'tx' | 'wy' | 'mg'

export interface PlaylistLinkDetection {
  platform: PlaylistPlatform
  /** 中文平台名，用于「检测到 XX 歌单」文案。 */
  platformName: string
  /** 规范化后的完整歌单 URL。导入器按自己规则从文本里再提取链接/ID。 */
  url: string
  /** 匹配的 LX 导入器 id 后缀（lx-playlist-<platform>）。 */
  importerHint: string
}

const HOST_PLATFORM: Record<string, PlaylistPlatform> = {
  'www.kuwo.cn': 'kw', 'kuwo.cn': 'kw', 'm.kuwo.cn': 'kw', 'h5app.kuwo.cn': 'kw',
  'www.kugou.com': 'kg', 'kugou.com': 'kg', 'm.kugou.com': 'kg',
  'y.qq.com': 'tx', 'i.y.qq.com': 'tx', 'c.y.qq.com': 'tx',
  'music.163.com': 'wy', 'y.music.163.com': 'wy',
  'music.migu.cn': 'mg', 'm.music.migu.cn': 'mg', 'h5.nf.migu.cn': 'mg'
}

// 只接受歌单 path，避免把单曲/专辑/搜索链接当成歌单弹窗。
const PLAYLIST_PATH: Record<PlaylistPlatform, RegExp> = {
  kw: /\/playlist(?:_detail)?\/\d+/i,
  kg: /\/special\/single\/\d+\.html|\/plist\/list\/\d+/i,
  tx: /\/playlist\/\d+|\/taoge\b|[?&](?:id|disstid)=\d+/i,
  wy: /\/playlist(?:\/|\?|$)|[?&#]id=\d+/i,
  mg: /\/playlist(?:\/|\?|$)|[?&#](?:playlistId|id)=\d+/i
}

const SHARE_URL_RE = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/i
const TRAILING_PUNCT_RE = /[)\]）】,，。;；!！?？"'”’]+$/

/**
 * 从分享文案里提取第一个合法歌单链接并识别平台。
 * 短链、无法识别的域名、非歌单链接（歌曲/搜索）一律返回 null。
 */
export function detectPlaylistLink(raw: string): PlaylistLinkDetection | null {
  const text = String(raw ?? '').trim()
  if (!text || text.length > 8192) return null
  // 分享文案可能含多个链接（短链/广告在前，歌单完整链接在后）；逐个尝试取首个命中的歌单链接。
  const matched = text.match(new RegExp(SHARE_URL_RE.source, 'gi'))
  if (!matched?.length) return null
  for (const candidate of matched) {
    let url: URL
    try {
      url = validateRemoteUrl(candidate.replace(TRAILING_PUNCT_RE, ''))
    } catch {
      continue
    }
    const platform = HOST_PLATFORM[url.hostname.toLowerCase()]
    if (!platform) continue
    const path = url.pathname + url.hash
    if (!PLAYLIST_PATH[platform].test(path) && !/\bid=\d+|disstid=\d+/i.test(url.search)) continue
    return {
      platform,
      platformName: LX_SOURCE_NAMES[platform] || platform,
      url: url.href,
      importerHint: 'lx-playlist-' + platform
    }
  }
  return null
}
