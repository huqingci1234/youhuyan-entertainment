import { LX_PLAYLIST_SOURCES, lxPlaylistImporters, parseLxPlaylistInput, listLxPlaylistCategories, listLxPlaylists, getLxPlaylist } from './lx-playlists'
import { LX_HOME_SOURCES, listLxCharts, getLxChartTracks } from './lx-home'
import { PluginCore, readPluginArtifact } from '@shiqianjiang/ceru-plugin-core'
import { IframePluginSandbox } from './sandbox'
import { requestRemote, validateRemoteUrl } from './network'
import { idb } from '../storage/idb'
import { createLxArtifact, inspectLxPlugin, lxLyrics, lxProviders } from './lx'
import { lxMusicInfo, searchLxCatalog, resolveLxArtwork } from './lx-catalog'
import { selectPlaybackQuality } from '../quality'
import { secureStore } from '../native/secureStore'
import { sha256Hex } from '../storage/idb'
import { authState } from '../auth'
import { refreshMusicFreeAdapter } from './musicfree'
import { logEvent } from '../logs'

const LX_RPC_METHODS = new Set([
  'http.request', 'operations.cancel', 'ui.toast',
  'permissions.query', 'permissions.request', 'permissions.getGranted', 'permissions.requestGroup'
])
const MUSICFREE_RPC_METHODS = new Set([...LX_RPC_METHODS, 'config.get','config.set','storage.get','storage.set','storage.delete'])
let profileSeedPromise: Promise<string> | undefined

/** 把 worker 传来的日志值转成可读文本（插桩用，避免抛错影响主流程）。 */
function safeText(value: any): string {
  try {
    if (typeof value === 'string') return value
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export interface PermissionDeclaration {
  key: string
  name: string
  scope?: Record<string, any>
  reason?: string
  optional?: boolean
}

export interface PluginNotice {
  type: 'toast' | 'notify' | 'error'
  message: string
  level?: string
}

export interface PluginHostHooks {
  onNotice?: (notice: PluginNotice) => void
  onPermissionRequest?: (request: {
    pluginName: string
    key: string
    name: string
    reason: string
  }) => Promise<boolean>
  onNavigate?: (request: any) => void
  player?: Record<string, (args: any[]) => any>
  queue?: Record<string, (args: any[]) => any>
  favorites?: Record<string, (args: any[]) => any>
  history?: () => any[]
  settings?: {
    get: () => Record<string, any>
    update: (patch: Record<string, any>) => any
  }
  library?: {
    list: () => any[]
    getTracks: (id: string) => any[]
  }
  downloads?: Record<string, (args: any[]) => any>
}

export interface PluginHostState {
  pluginId: string
  code: string
  manifest: any
  grants: string[]
  denied: string[]
  saveGrants: (grants: string[], denied: string[]) => Promise<void>
  getConfig: () => Promise<Record<string, any>>
  saveConfig: (config: Record<string, any>) => Promise<void>
  hooks: PluginHostHooks
}

function stable(value: any): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  return (
    '{' +
    Object.keys(value)
      .sort()
      .map((key) => JSON.stringify(key) + ':' + stable(value[key]))
      .join(',') +
    '}'
  )
}

function fingerprint(permission: PermissionDeclaration): string {
  return `${permission.key}:${permission.name}:${stable(permission.scope ?? {})}`
}

function randomId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export class PluginHost {
  readonly pluginId: string
  private code: string
  private state: PluginHostState
  private artifact?: any
  private manifest: any
  private core?: PluginCore
  private sandbox?: IframePluginSandbox
  private context?: any
  private registrations = new Map<string, () => unknown>()
  private providerMethods = new Map<string, Set<string>>()
  /** register 构造的 provider 代理实现（内部走 sandbox.invoke，无 SDK 白名单），供 comments 直调。 */
  private providerImplementations = new Map<string, any>()
  private actionIds = new Set<string>()
  private controllers = new Map<string, Set<AbortController>>()
  private disposed = false
  private lxReady = false
  private config: Record<string, any> = {}
  private httpFailures = new Map<string,string>()

  constructor(state: PluginHostState) {
    this.pluginId = state.pluginId
    this.code = state.code
    this.state = state
    this.manifest = state.manifest
  }

  /**
   * 是否 MusicFree 音源。真机上 this.pluginId 是内容 hash（如 635ae39d...），
   * 不是 'musicfree.hebijunge.kuwo'，只看 pluginId 会让 MF 判定全部失效；
   * manifest.id 才是稳定的 MusicFree 身份来源。
   */
  private get isMusicFreePlugin(): boolean {
    return String(this.manifest?.id ?? '').startsWith('musicfree.')
      || String(this.pluginId).startsWith('musicfree.')
  }

  private get declarations(): PermissionDeclaration[] {
    const list = this.manifest?.permissions
    return Array.isArray(list) ? list : []
  }

  private status(key: string): 'granted' | 'denied' | 'prompt' | 'undeclared' {
    const declaration = this.declarations.find((item) => item.key === key)
    if (!declaration) return 'undeclared'
    const print = fingerprint(declaration)
    if (this.state.grants.includes(print)) return 'granted'
    if (this.state.denied.includes(print)) return 'denied'
    return 'prompt'
  }

  private async requestPermission(key: string): Promise<'granted' | 'denied' | 'prompt' | 'undeclared'> {
    const current = this.status(key)
    if (current !== 'prompt' && current !== 'denied') return current
    const declaration = this.declarations.find((item) => item.key === key)!
    let allowed = false
    if (this.state.hooks.onPermissionRequest) {
      allowed = await this.state.hooks.onPermissionRequest({
        pluginName: this.manifest?.name ?? this.pluginId,
        key: declaration.key,
        name: declaration.name,
        reason: declaration.reason ?? ''
      })
    }
    const print = fingerprint(declaration)
    this.state.grants = this.state.grants.filter((item) => item !== print)
    this.state.denied = this.state.denied.filter((item) => item !== print)
    if (allowed) this.state.grants.push(print)
    else this.state.denied.push(print)
    await this.state.saveGrants(this.state.grants, this.state.denied)
    return allowed ? 'granted' : 'denied'
  }

  async ensureReady(): Promise<void> {
    if (this.core || this.lxReady) return
    if (!this.code) throw new Error('插件文件为空')
    const lxManifest = this.manifest.format === 'lx' ? inspectLxPlugin(this.code) : null
    if (lxManifest) {
      this.manifest = lxManifest
      this.sandbox = new IframePluginSandbox(
        (method, data) => this.rpc(method, data),
        (type, data) => this.handleSandboxEvent(type, data)
      )
      await this.sandbox.start(createLxArtifact(this.code, lxManifest))
      if (!this.manifest.contributes.providers.length) {
        throw new Error('洛雪音源没有声明可用的音乐平台')
      }
      this.lxReady = true
      return
    }
    const executionCode = await refreshMusicFreeAdapter(this.code, this.manifest)
    const parsed = readPluginArtifact(executionCode)
    if (parsed.header.manifest.manifestVersion !== 2) throw new Error('只支持澜音 v2 插件')
    this.artifact = parsed.artifact
    this.manifest = parsed.header.manifest
    this.config = await this.state.getConfig()
    this.sandbox = new IframePluginSandbox(
      (method, data) => this.rpc(method, data),
      (type, data) => this.handleSandboxEvent(type, data)
    )
    this.core = await PluginCore.load(executionCode, {
      host: {
        activate: async (artifact: any, context: any) => {
          this.artifact = artifact
          this.context = context
          await this.sandbox!.start(artifact)
          return () => this.sandbox?.dispose()
        },
        services: {
          permissions: {
            query: async ({ key }: { key: string }) => ({ status: this.status(key) }),
            request: async ({ key }: { key: string }) => ({ status: await this.requestPermission(key) })
          }
        },
        onNotice: (notice: any) => {
          this.state.hooks.onNotice?.({
            type: notice?.type === 'notify' ? 'notify' : 'toast',
            message: String(notice?.data ?? ''),
            level: notice?.level
          })
        }
      } as any
    })
    this.manifest = this.core.manifest
    // 能力声明来源：worker 侧 core.providers.register 会发 register 事件，
    // 其 methods 由 eI() 遍历 provider 对象生成（含 tracks.comments）。
    // 但 register 事件是异步回传，面板若在事件到达前读取 handle，methods 会为空。
    // 这里按 manifest 补一遍 tracks.comments 兜底（仅 MF 插件），供 UI 判定。
    const isMusicFree = this.isMusicFreePlugin
    logEvent('info', 'COMMENTS', 'ensureReady 能力补齐检查', JSON.stringify({
      pluginId: this.pluginId,
      manifestId: this.manifest?.id,
      isMusicFree,
      providerMethods: Object.fromEntries([...this.providerMethods].map(([id, set]) => [id, [...set]])),
      providerIds: (this.manifest.contributes?.providers ?? []).map((p: any) => p.id)
    }))
    if (isMusicFree) {
      for (const provider of this.manifest.contributes?.providers ?? []) {
        const existing = this.providerMethods.get(provider.id) ?? new Set<string>()
        existing.add('tracks.comments')
        this.providerMethods.set(provider.id, existing)
      }
      logEvent('info', 'COMMENTS', 'ensureReady 已补 tracks.comments 能力声明', JSON.stringify({
        providerMethods: Object.fromEntries([...this.providerMethods].map(([id, set]) => [id, [...set]]))
      }))
    }
  }

  private handleSandboxEvent(type: string, data: any): void {
    if (this.disposed) return
    if (this.manifest.id?.startsWith('musicfree.')) {
      if (!['log','notify','register','unregister'].includes(type)) return
      if ((type==='register'||type==='unregister') &&
          !((data?.kind==='provider'&&this.manifest.contributes.providers.some((p:any)=>p.id===data.id)) ||
            (data?.kind==='playlist-importer'&&this.manifest.contributes.playlistImporters?.some((p:any)=>p.id===data.id)))) return
    }
    if (this.manifest.format === 'lx' && !['lx-inited', 'log', 'notify'].includes(type)) return
    if (type === 'lx-inited' && this.manifest.format === 'lx') {
      if (this.lxReady) return
      const providers = lxProviders(data?.sources)
      this.manifest.contributes.providers = providers
      this.manifest.contributes.playlistImporters = lxPlaylistImporters(providers)
      for (const provider of providers) {
        this.providerMethods.set(provider.id, new Set([
          'tracks.search',
          'tracks.resolve',
          ...(provider.actions.includes('lyric') ? ['tracks.lyrics'] : []),
          'tracks.artwork',
          ...(LX_HOME_SOURCES.includes(provider.id) ? ['charts.list','charts.getTracks'] : []),
          ...(LX_PLAYLIST_SOURCES.includes(provider.id) ? ['playlists.categories','playlists.list','playlists.get'] : [])
        ]))
      }
      return
    }
    if (type === 'log') {
      const level = data?.level ?? 'info'
      const prefix = `[插件 ${this.manifest?.name ?? this.pluginId}]`
      const values = data?.values ?? []
      /* 插桩 D：worker 侧日志到达宿主的证据（MF 适配层的 COMMENTS 前缀日志从这里进入运行日志） */
      const text = values.map((value: any) => (typeof value === 'string' ? value : safeText(value))).join(' ')
      if (text.includes('COMMENTS')) {
        logEvent(level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info', 'COMMENTS', 'D-worker 日志到达宿主', JSON.stringify({
          pluginId: this.pluginId,
          pluginName: this.manifest?.name ?? null,
          level,
          text: text.slice(0, 1500)
        }))
      }
      if (level === 'error') console.error(prefix, ...values)
      else if (level === 'warn') console.warn(prefix, ...values)
      else if (level === 'debug') console.debug(prefix, ...values)
      else console.log(prefix, ...values)
      return
    }
    if (type === 'notify') {
      this.state.hooks.onNotice?.({
        type: 'notify',
        message: String(data?.message ?? data?.content ?? ''),
        level: data?.level
      })
      return
    }
    if (type === 'register') {
      void this.registerContribution(data)
      return
    }
    if (type === 'unregister') {
      const key = `${data?.kind}:${data?.id}`
      this.registrations.get(key)?.()
      this.registrations.delete(key)
      if (data?.kind === 'provider') { this.providerMethods.delete(data.id); this.providerImplementations.delete(data.id) }
      if (data?.kind === 'action') this.actionIds.delete(data.id)
      return
    }
    if (type === 'state' || type === 'open-view' || type === 'close-view') {
      this.state.hooks.onNavigate?.({ ...data, type, pluginId: this.pluginId })
      return
    }
  }

  private async registerContribution(data: any): Promise<void> {
    if (!this.context || !data?.id) return
    const key = `${data.kind}:${data.id}`
    this.registrations.get(key)?.()
    try {
      if (data.kind === 'provider') {
        const methods = new Set<string>(data.methods ?? [])
        // MF 音源的 getMusicComments 实现在 worker 内，eI() 通常已把
        // tracks.comments 放进 methods；若运行时版本漏报，这里按 MF 身份补上，
        // 保证 UI 判定与直调都不被误伤。
        if (this.isMusicFreePlugin) methods.add('tracks.comments')
        this.providerMethods.set(data.id, methods)
        const implementation: any = {}
        for (const path of methods) {
          const match = String(path).match(/^(tracks|playlists|charts|sharing)\.([a-zA-Z]+)$/)
          if (!match) continue
          const [, group, name] = match
          implementation[group] ??= {}
          implementation[group][name] = (...args: any[]) => {
            const operation = args.pop()
            /* 插桩 E：打印实际要调的 path，以及 sandbox.invoke 的 kind/target/method/args */
            logEvent('info', 'COMMENTS', 'E-provider 代理调用', JSON.stringify({
              pluginId: this.pluginId,
              providerId: data.id,
              group,
              name,
              path,
              operationId: operation?.id ?? null,
              hasOperation: !!operation,
              invokeKind: 'provider',
              invokeTarget: data.id,
              invokeMethod: path,
              invokeArgs: args,
              invokeArgCount: args.length,
              sandboxInvokeSignature: "sandbox.invoke('provider', target, path, args, signal, operationId)"
            }))
            return this.sandbox!.invoke(
              'provider',
              data.id,
              path,
              args,
              operation?.signal,
              operation?.id
            )
          }
        }
        // 保存代理实现：内部走 sandbox.invoke 到 worker 的 rI()（无方法白名单），
        // 评论直调从这里取，避开主线程 PluginCore.invokeProvider 的白名单限制。
        this.providerImplementations.set(data.id, implementation)
        logEvent('info', 'COMMENTS', 'register provider', JSON.stringify({
          pluginId: this.pluginId, providerId: data.id,
          isMusicFree: this.isMusicFreePlugin,
          methods: [...methods], hasComments: typeof implementation?.tracks?.comments === 'function'
        }))
        this.registrations.set(key, this.context.providers.register(data.id, implementation))
        return
      }
      if (data.kind === 'action') {
        this.actionIds.add(data.id)
        this.registrations.set(
          key,
          this.context.actions.register(data.id, (input: any, operation: any) =>
            this.sandbox!.invoke('action', data.id, '', [input], operation?.signal, operation?.id)
          )
        )
        return
      }
      if (data.kind === 'playlist-importer') {
        this.registrations.set(
          key,
          this.context.playlistImporters.register(data.id, {
            getTracks: (input: any, operation: any) =>
              this.sandbox!.invoke(
                'playlist-importer',
                data.id,
                'getTracks',
                [input],
                operation?.signal,
                operation?.id
              )
          })
        )
        return
      }
      if (data.kind === 'lyric-converter') {
        this.registrations.set(
          key,
          this.context.lyricConverters.register(data.id, {
            parse: (input: any, operation: any) =>
              this.sandbox!.invoke('lyric-converter', data.id, 'parse', [input], operation?.signal),
            export: (input: any, operation: any) =>
              this.sandbox!.invoke('lyric-converter', data.id, 'export', [input], operation?.signal)
          })
        )
      }
    } catch (error) {
      this.state.hooks.onNotice?.({
        type: 'error',
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }

  private async rpc(method: string, data: any = {}): Promise<any> {
    if (this.disposed) throw new Error('插件已停止')
    if (this.manifest.id?.startsWith('musicfree.') && !MUSICFREE_RPC_METHODS.has(method)) throw new Error('MusicFree 插件无权调用宿主接口: '+method)
    if (this.manifest.format === 'lx' && !LX_RPC_METHODS.has(method)) {
      throw new Error('洛雪音源无权调用宿主接口: ' + method)
    }

    if (method === 'permissions.query') return { status: this.status(data.key) }
    if (method === 'permissions.request') return { status: await this.requestPermission(data.key) }
    if (method === 'permissions.getGranted') {
      return this.declarations
        .filter((item) => this.status(item.key) === 'granted')
        .map((item) => ({ ...item, scope: item.scope ?? {}, status: 'granted' }))
    }
    if (method === 'permissions.requestGroup') {
      const entries = this.declarations.filter(
        (item) => !data.keys || data.keys.includes(item.key)
      )
      for (const item of entries) await this.requestPermission(item.key)
      return {
        group: data.group,
        status: entries.every((item) => this.status(item.key) === 'granted') ? 'granted' : 'denied',
        grants: await this.rpc('permissions.getGranted')
      }
    }
    if (method === 'config.get') {
      this.config = await this.state.getConfig()
      return { ...this.configDefaults(), ...this.config }
    }
    if (method === 'config.set') {
      this.config = { ...this.config, ...(data.values ?? data.config ?? {}) }
      await this.state.saveConfig(this.config)
      return { ...this.configDefaults(), ...this.config }
    }
    if (method === 'http.request') {
      if (this.status(data.permissionKey) !== 'granted') {
        throw new Error('插件未获得网络访问权限')
      }
      const url = validateRemoteUrl(String(data.url))
      const controller = new AbortController()
      const operationId = String(data.operation?.id ?? randomId())
      const controllers = this.controllers.get(operationId) ?? new Set<AbortController>()
      controllers.add(controller)
      this.controllers.set(operationId, controllers)
      const timer = setTimeout(() => controller.abort(), 60_000)
      try {
        const headers = { ...(data.headers && typeof data.headers === 'object' ? data.headers : {}) }
        let requestBody = data.body
        if (requestBody != null && typeof requestBody !== 'string') {
          if (typeof URLSearchParams !== 'undefined' && requestBody instanceof URLSearchParams) {
            requestBody = requestBody.toString()
            if (!Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
              headers['Content-Type'] = 'application/x-www-form-urlencoded'
            }
          } else {
            requestBody = JSON.stringify(requestBody)
            if (!Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
              headers['Content-Type'] = 'application/json'
            }
          }
        }
        const response = await requestRemote({
          url: url.href,
          method: data.method,
          headers,
          body: requestBody,
          timeoutMs: data.timeoutMs,
          raw: data.raw === true,
          responseType: data.responseType === 'arraybuffer' ? 'arraybuffer' : undefined,
          signal: controller.signal
        })
        const body = response.body
        const code = typeof body === 'object' && body ? Number(body.error_code || body.errno || 0) : 0
        if (response.status >= 400 || code > 0) this.httpFailures.set(operationId, `HTTP ${response.status}${code ? ' / 接口错误 ' + code : ''}`)
        if (this.httpFailures.size > 100) this.httpFailures.delete(this.httpFailures.keys().next().value!)
        return response
      } catch (error: any) { this.httpFailures.set(operationId,error.message || '请求失败');throw error }
      finally {
        clearTimeout(timer)
        controllers.delete(controller)
        if (!controllers.size) this.controllers.delete(operationId)
      }
    }
    if (method === 'operations.cancel') {
      for (const controller of this.controllers.get(data.id) ?? []) controller.abort()
      return null
    }
    if (method === 'storage.get') {
      if (this.manifest.contributes?.accountItems?.length) {
        const key = await sha256Hex(String(data.key))
        const value = await secureStore.get('plugin.account.' + this.pluginId, key)
        return value === null ? null : JSON.parse(value)
      }
      return (await idb.get('pluginStorage', `${this.pluginId}:${data.key}`)) ?? null
    }
    if (method === 'storage.set') {
      const serialized = JSON.stringify(data.value ?? null)
      if (serialized.length > 1024 * 1024) throw new Error('插件存储内容过大')
      if (this.manifest.contributes?.accountItems?.length) { await secureStore.set('plugin.account.' + this.pluginId, await sha256Hex(String(data.key)), serialized); return null }
      await idb.set('pluginStorage', `${this.pluginId}:${data.key}`, data.value ?? null)
      return null
    }
    if (method === 'storage.delete') {
      if (this.manifest.contributes?.accountItems?.length) { await secureStore.remove('plugin.account.' + this.pluginId, await sha256Hex(String(data.key))); return null }
      await idb.del('pluginStorage', `${this.pluginId}:${data.key}`)
      return null
    }
    if (method === 'services.app.getInfo') {
      return {
        name: '澜音',
        version: __APP_VERSION__,
        platform: 'android',
        locale: navigator.language || 'zh-CN',
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        hostApi: '2.0.0'
      }
    }
    if (method === 'services.app.openExternal') {
      const url = validateRemoteUrl(String(data.args?.[0] ?? ''))
      window.open(url.href, '_blank', 'noopener')
      return null
    }
    if (method === 'services.account.openLogin') { this.state.hooks.onNavigate?.({ type: 'navigate', request: { page: 'account' }, pluginId: this.pluginId }); return null }
    if (method === 'services.account.getSession' || method === 'services.account.getProfile') {
      const allowed = this.declarations.some(p => p.name === 'account.profile' && this.status(p.key) === 'granted')
      if (!allowed) throw new Error('音源未获澜音公开账号摘要权限')
      const profile = authState.authenticated && authState.user ? { id: await this.profileIdentity(authState.user.sub), displayName: String(authState.user.nickname || authState.user.name || authState.user.username || '澜音用户').slice(0,200), identityScope: 'plugin' } : null
      return method.endsWith('getSession') ? { loggedIn: authState.authenticated, profile } : profile
    }
    if (method.startsWith('services.player.') || method.startsWith('services.queue.')) {
      const name = method.slice(method.lastIndexOf('.') + 1)
      const table = method.startsWith('services.player.')
        ? this.state.hooks.player
        : this.state.hooks.queue
      const fn = table?.[name]
      if (!fn) throw new Error('手机版暂不支持该播放器操作')
      return await fn(data.args ?? [])
    }
    if (method.startsWith('services.favorites.')) {
      const name = method.slice(method.lastIndexOf('.') + 1)
      const fn = this.state.hooks.favorites?.[name]
      if (!fn) throw new Error('手机版暂不支持收藏服务')
      return await fn(data.args ?? [])
    }
    if (method === 'services.history.list') {
      return this.state.hooks.history?.() ?? []
    }
    if (method === 'services.settings.get') {
      return this.state.hooks.settings?.get() ?? {}
    }
    if (method === 'services.settings.update') {
      if (!this.state.hooks.settings) throw new Error('设置服务不可用')
      return this.state.hooks.settings.update(data.args?.[0] ?? {})
    }
    if (method.startsWith('services.downloads.')) {
      const name = method.slice(method.lastIndexOf('.') + 1)
      const fn = this.state.hooks.downloads?.[name]
      if (!fn) throw new Error('手机版暂不支持该下载操作')
      return await fn(data.args ?? [])
    }
    if (method.startsWith('services.library.') || method.startsWith('library.playlists.')) {
      const name = method.slice(method.lastIndexOf('.') + 1)
      if (name === 'list') return { items: this.state.hooks.library?.list() ?? [] }
      if (name === 'getTracks' || name === 'get') {
        const id = String(data.args?.[0]?.playlistId ?? data.args?.[0]?.id ?? data.target?.id ?? data.id ?? '')
        return { items: this.state.hooks.library?.getTracks(id) ?? [] }
      }
      throw new Error('手机版暂不支持修改本地歌单')
    }
    if (method.startsWith('services.capabilities.')) {
      const services = [
        { service: 'account', methods: ['getSession', 'getProfile', 'openLogin'] },
        { service: 'app', methods: ['getInfo', 'openSettings', 'openExternal'] },
        { service: 'player', methods: ['getState', 'play', 'pause', 'next', 'previous', 'seek', 'setVolume', 'setMode'] },
        { service: 'queue', methods: ['get', 'append', 'replace', 'remove', 'reorder'] },
        { service: 'favorites', methods: ['contains', 'add', 'remove'] },
        { service: 'history', methods: ['list'] },
        {
          service: 'downloads',
          methods: ['list', 'create', 'pause', 'resume', 'cancel', 'retry', 'reveal']
        }
      ]
      if (method.endsWith('.list')) return services.map((item) => ({ ...item, version: '1.0.0', available: true, permissionGroups: [] }))
      return services.find((item) => item.service === data.args?.[0]) ?? { service: data.args?.[0], available: false }
    }
    if (method === 'ui.toast') {
      this.state.hooks.onNotice?.({
        type: 'toast',
        message: String(data.message ?? data.data ?? ''),
        level: data.level
      })
      return null
    }
    if (method === 'ui.notifications.show') {
      this.state.hooks.onNotice?.({
        type: 'notify',
        message: String(data.message ?? data.content ?? ''),
        level: data.level
      })
      return null
    }
    if (method === 'ui.navigation.open') {
      this.state.hooks.onNavigate?.({ type: 'navigate', request: data })
      return null
    }
    if (method.startsWith('ui.dialogs.')) return null
    if (method.startsWith('ui.progress.')) return null
    if (method === 'ui.playlistImport.open' || method === 'ui.pluginUpdate.request') return null
    if (method === 'ui.setState') return null
    if (method.startsWith('sockets.')) throw new Error('手机版暂不支持插件实时连接')
    if (method.startsWith('guests.')) throw new Error('手机版暂不支持子插件')
    if (method === 'services.clipboard.readText') {
      try {
        return await navigator.clipboard.readText()
      } catch {
        return ''
      }
    }
    if (method === 'services.clipboard.writeText') {
      await navigator.clipboard.writeText(String(data.args?.[0] ?? ''))
      return null
    }
    throw new Error('手机版暂不支持该插件接口: ' + method)
  }

  async invokeProvider(providerId: string, method: string, args: any[] = [], signal?: AbortSignal): Promise<any> {
    await this.ensureReady()
    if (this.lxReady) return this.invokeLxProvider(providerId, method, args, signal)
    if (!this.core) throw new Error('插件未启动')
    const controller = new AbortController()
    const abort = () => controller.abort(signal?.reason)
    signal?.addEventListener('abort', abort, { once: true }); if (signal?.aborted) abort()
    const timer = setTimeout(() => controller.abort(), 60_000)
    const operationId = randomId()
    try {
      const result = await this.core.invokeProvider(providerId, method, args, {
        id: operationId,
        deadlineAt: Date.now() + 60_000,
        signal: controller.signal
      })
      if (Array.isArray(result?.items) && !result.items.length && this.httpFailures.has(operationId)) throw new Error('音源接口请求失败：' + this.httpFailures.get(operationId))
      return result
    } finally {
      this.httpFailures.delete(operationId)
      clearTimeout(timer); signal?.removeEventListener('abort', abort)
    }
  }

  private async invokeLxProvider(providerId: string, method: string, args: any[], signal?: AbortSignal): Promise<any> {
    if (!this.providerMethods.get(providerId)?.has(method)) throw new Error('洛雪音源不支持该操作')
    const provider = this.manifest.contributes.providers.find((item: any) => item.id === providerId)
    if (method.startsWith('playlists.')) {
      if (this.status('network') !== 'granted') throw new Error('插件未获得网络访问权限')
      if (method === 'playlists.categories') return listLxPlaylistCategories(providerId, signal)
      if (method === 'playlists.list') return listLxPlaylists(providerId, args[0], args[1], signal)
      return this.limitLxQualities(provider, await getLxPlaylist(providerId, args[0], args[1], 100, signal))
    }
    if (method === 'charts.list' || method === 'charts.getTracks') { if(this.status('network')!=='granted')throw new Error('插件未获得网络访问权限');return method==='charts.list'?listLxCharts(providerId):getLxChartTracks(providerId,args[0],args[1]) }
    if (method === 'tracks.search') {
      if (this.status('network') !== 'granted') throw new Error('插件未获得网络访问权限')
      const query = args[0] ?? {}
      const result = await searchLxCatalog(providerId, String(query.query ?? ''), Number(query.cursor) || 1, query.limit)
      for (const item of result.items) {
        item.metadata.qualities = item.metadata.qualities.filter(
          (quality: string) => provider.qualities.includes(quality)
        )
      }
      return result
    }
    if (method === 'tracks.artwork') {
      if (this.status('network') !== 'granted') throw new Error('插件未获得网络访问权限')
      const url = await resolveLxArtwork(providerId, args[0], Boolean(args[1]?.ignoreSupplied))
      return { url }
    }
    const actions: Record<string, string> = {
      'tracks.resolve': 'musicUrl', 'tracks.lyrics': 'lyric', 'tracks.artwork': 'pic'
    }
    const musicInfo = lxMusicInfo(args[0], providerId)
    const trackQualities = musicInfo.types.map((item: any) => item?.type).filter(
      (quality: any) => typeof quality === 'string' && quality
    )
    const available = trackQualities.length
      ? provider.qualities.filter((quality: string) => trackQualities.includes(quality))
      : provider.qualities
    if (method === 'tracks.resolve' && !available.length) {
      throw new Error('歌曲与当前洛雪音源没有共同支持的音质，请切换音源')
    }
    const controller = new AbortController()
    const abort = () => controller.abort(signal?.reason)
    signal?.addEventListener('abort', abort, { once: true }); if (signal?.aborted) abort()
    const timer = setTimeout(() => controller.abort(), 60_000)
    let result: any
    try {
      result = await this.sandbox!.invoke('action', 'lx-request', '', [{
        source: providerId,
        action: actions[method],
        info: {
          musicInfo,
          type: selectPlaybackQuality(provider.qualities, available, args[1] ?? '')
        }
      }], controller.signal)
    } finally {
      clearTimeout(timer); signal?.removeEventListener('abort', abort)
    }
    if (method === 'tracks.lyrics') return lxLyrics(result)
    const url = typeof result === 'string' ? result : result?.url
    if (!url) throw new Error(result?.error?.message || result?.error || '洛雪音源没有返回有效地址')
    validateRemoteUrl(url)
    return { ok: true, url, requestHeaders: result?.headers ?? result?.requestHeaders }
  }

  private limitLxQualities(provider: any, result: any): any {
    for (const item of result.items || []) if (item.metadata?.qualities) item.metadata.qualities = item.metadata.qualities.filter((q: string) => provider.qualities.includes(q))
    return result
  }

  getManifest(): any {
    return this.manifest
  }

  private async profileIdentity(subject: string): Promise<string> {
    profileSeedPromise ??= (async () => { let seed = await secureStore.get('host.profile.identity', 'seed'); if (!seed) { seed = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2,'0')).join(''); await secureStore.set('host.profile.identity','seed',seed) }; return seed })().catch(error => { profileSeedPromise = undefined; throw error })
    const seed = await profileSeedPromise
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(seed), {name:'HMAC',hash:'SHA-256'}, false, ['sign'])
    const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(this.pluginId + ':' + subject))
    return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')
  }

  /**
   * MusicFree 评论直调：绕过 ceru-plugin-core 的 invokeProvider 方法白名单
   * （白名单不含 tracks.comments），直接执行适配层注册的 provider 实现。
   * 仅对确实注册了 getMusicComments 的 MF 音源有效，其他音源返回 undefined。
   */
  async invokeMusicFreeComments(providerId: string, args: any[] = [], signal?: AbortSignal): Promise<any> {
    await this.ensureReady()
    const implEntry: any = this.providerImplementations.get(providerId)
    const impl: any = implEntry?.tracks?.comments
    const isMusicFree = this.isMusicFreePlugin
    // 直调兜底：register 事件可能未到达/未声明 comments，导致 providerImplementations
    // 里没有代理实现。MF 插件直接走 sandbox.invoke('provider', ..., 'tracks.comments')，
    // worker 侧 rI() 按路径取函数、无 SDK 白名单，与 register 代理等价。
    const fallback = isMusicFree && typeof impl !== 'function' && !!this.sandbox
      ? async () => {
        /* 插桩 E：兜底路径直连 sandbox.invoke（绕过 register 代理） */
        logEvent('info', 'COMMENTS', 'E-兜底 sandbox.invoke(provider)', JSON.stringify({
          pluginId: this.pluginId, providerId,
          invokeKind: 'provider', invokeTarget: providerId, invokeMethod: 'tracks.comments',
          invokeArgs: args, invokeArgCount: args.length,
          note: 'providerImplementations 里没有 tracks.comments 代理实现，直接走 worker rI()'
        }))
        return this.sandbox!.invoke('provider', providerId, 'tracks.comments', args, signal)
      }
      : undefined
    /* 插桩 C1：providerImplementations 结构（递归两层），确认 tracks.comments 是否被建出来 */
    logEvent('info', 'COMMENTS', 'C-providerImplementations 结构', JSON.stringify({
      pluginId: this.pluginId,
      providerId,
      topKeys: Object.keys(this.providerImplementations ?? {}),
      implEntryKeys: implEntry && typeof implEntry === 'object' ? Object.keys(implEntry) : [],
      implGroupKeys: implEntry && typeof implEntry === 'object'
        ? Object.fromEntries(Object.entries(implEntry).map(([group, value]) => [
          group,
          value && typeof value === 'object' ? Object.keys(value as any) : typeof value
        ]))
        : {},
      tracksKeys: Object.keys(implEntry?.tracks ?? {}),
      hasTracksComments: typeof implEntry?.tracks?.comments === 'function',
      hasTracksLyrics: typeof implEntry?.tracks?.lyrics === 'function',
      implType: typeof impl,
      hasFallback: !!fallback,
      isMusicFree
    }))
    logEvent('debug', 'COMMENTS', 'invokeMusicFreeComments 调用', JSON.stringify({
      pluginId: this.pluginId, providerId,
      hasCore: !!this.core,
      hasMethods: !!this.providerMethods.get(providerId),
      implType: typeof impl,
      hasFallback: !!fallback,
      implKeys: Object.keys(this.providerImplementations ?? {}),
      argCount: args.length,
      argsRaw: args
    }))
    if (!this.core || (!this.providerMethods.get(providerId) && !isMusicFree)) {
      logEvent('warn', 'COMMENTS', 'invokeMusicFreeComments 提前返回：宿主未就绪或无方法声明', JSON.stringify({
        providerId, pluginId: this.pluginId, hasCore: !!this.core,
        hasMethods: !!this.providerMethods.get(providerId), isMusicFree
      }))
      return undefined
    }
    if (typeof impl !== 'function' && !fallback) {
      logEvent('warn', 'COMMENTS', 'invokeMusicFreeComments 提前返回：无 comments 实现', JSON.stringify({
        providerId, pluginId: this.pluginId, implType: typeof impl, hasFallback: !!fallback
      }))
      return undefined
    }
    signal?.throwIfAborted()
    try {
      // 实现内部调用 sandbox.invoke('provider', providerId, 'tracks.comments', args)，
      // worker 侧 rI() 直接取函数执行，不经主线程 SDK 白名单。
      /* 插桩 C2：调用 impl 前后的状态 */
      logEvent('info', 'COMMENTS', 'C-调用 impl 前', JSON.stringify({
        providerId, viaFallback: !impl && !!fallback, argCount: args.length,
        providerMethods: [...(this.providerMethods.get(providerId) ?? [])],
        hasSandbox: !!this.sandbox
      }))
      const result = await (impl ?? fallback!)(...args)
      logEvent('info', 'COMMENTS', 'C-调用 impl 后', JSON.stringify({
        providerId, viaFallback: !impl && !!fallback, isUndefined: result === undefined,
        resultRaw: result,
        itemCount: Array.isArray(result?.items) ? result.items.length : null,
        total: Number(result?.total) || 0
      }))
      return result
    } catch (e: any) {
      logEvent('error', 'COMMENTS', 'C-invokeMusicFreeComments 实现抛错', JSON.stringify({
        message: String(e?.message ?? e), name: e?.name ?? null, stack: e?.stack ?? null,
        viaFallback: !impl && !!fallback, providerId
      }))
      throw e
    }
  }

  getProviderMethods(): Record<string, string[]> {
    // COMMENTS 能力列表唯一出口：UI 判定（manager.descriptorFor → ProviderHandle.methods）
    // 最终读这里。历史两轮只在 ensureReady/registerContribution 补充，都会被
    // register 事件的 providerMethods.set(...) 覆盖或赶上时序窗口，导致 UI 读到
    // 的列表缺 tracks.comments。这里在出口集中兜底：MF 插件无条件补，任何时序
    // 下 UI 都能读到真实存在的能力（worker 侧 getMusicComments 已实现）。
    const isMusicFree = this.isMusicFreePlugin
    const result = Object.fromEntries([...this.providerMethods].map(([id, methods]) => [id, [...methods]]))
    if (isMusicFree) {
      const providers = (this.manifest?.contributes?.providers ?? []).map((p: any) => p.id)
      for (const id of providers) {
        const list = result[id] ?? (result[id] = [])
        if (!list.includes('tracks.comments')) list.push('tracks.comments')
      }
    }
    logEvent('info', 'COMMENTS', '能力列表来源/内容(getProviderMethods)', JSON.stringify({
      pluginId: this.pluginId,
      isMusicFree,
      source: isMusicFree ? 'providerMethods(register)+MF出口兜底' : 'providerMethods(register)',
      providerMethods: result
    }))
    return result
  }

  getActionIds(): string[] {
    return [...this.actionIds]
  }

  private configDefaults(): Record<string, any> {
    return { ...(this.manifest?.config ?? {}), ...(this.core?.config ?? {}) }
  }

  getConfigDefaults(): Record<string, any> {
    return this.configDefaults()
  }

  getConfigSchema(): any[] {
    const config = this.configDefaults()
    if (!config || typeof config !== 'object') return []
    return Object.entries(config).map(([key, value]) => ({
      key,
      label: key,
      type: typeof value === 'boolean' ? 'switch' : typeof value === 'number' ? 'number' : 'text',
      default: value
    }))
  }

  getProviderIconUrls(): Record<string, string> {
    const icons: Record<string, string> = {}
    for (const provider of this.manifest?.contributes?.providers ?? []) {
      if (provider.icon?.kind !== 'asset') continue
      const resource = this.artifact?.resources?.[provider.icon.resource]
      if (!resource || (resource.type !== 'text' && resource.type !== 'base64')) continue
      const mime = resource.mime
      if (!mime || !['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mime)) continue
      if (typeof resource.value !== 'string' || resource.value.length > 128 * 1024) continue
      icons[provider.id] =
        `data:${mime};base64,` +
        (resource.type === 'base64' ? resource.value : btoa(unescape(encodeURIComponent(resource.value))))
    }
    return icons
  }

  async invokeAction(actionId: string, input: any = {}, signal?: AbortSignal): Promise<any> {
    await this.ensureReady()
    if (!this.core) throw new Error('插件未启动')
    if (!this.actionIds.has(actionId)) throw new Error('音源没有注册该账号动作')
    const controller = new AbortController()
    const abort = () => controller.abort(signal?.reason)
    if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(() => controller.abort(), 60000)
    try { return await this.core.invokeAction(actionId, input, {
      id: randomId(),
      deadlineAt: Date.now() + 60_000,
      signal: controller.signal
    }) } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort) }
  }

  getAccountSurface(accountId: string): any {
    const item = this.manifest.contributes?.accountItems?.find((a: any) => a.id === accountId)
    const surface = this.manifest.modules?.surfaces?.find((s: any) => s.id === item?.view)
    if (!item || !surface) throw new Error('该音源未声明平台登录界面')
    if (!['web', 'native'].includes(surface.kind)) throw new Error('该音源登录界面的 Schema 凭据流程尚待适配')
    return { pluginId: this.pluginId, accountId, title: item.title, surface: JSON.parse(JSON.stringify(surface)),
      manifest: JSON.parse(JSON.stringify({ ...this.manifest, config: {} })), code: surface.kind === 'web' ? this.artifact?.modules?.[surface.entry] : undefined,
      resources: this.artifact?.resources || {} }
  }

  async importPlaylist(
    importerId: string,
    value: string,
    cursor?: string,
    limit = 100
  ): Promise<any> {
    await this.ensureReady()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 120_000)
    try {
      if (this.lxReady) {
        const importer = this.manifest.contributes.playlistImporters?.find((i: any) => i.id === importerId)
        const provider = this.manifest.contributes.providers?.find((p: any) => p.id === importer?.providerId)
        if (!provider) throw new Error('该 LX 平台未提供歌单导入能力')
        if (this.status('network') !== 'granted') throw new Error('插件未获得网络访问权限')
        const id = parseLxPlaylistInput(provider.id, value)
        return this.limitLxQualities(provider, await getLxPlaylist(provider.id, {id}, cursor, limit, controller.signal))
      }
      if (!this.core) throw new Error('插件未启动')
      return await this.core.importPlaylist(importerId, value, cursor, limit, {
        id: randomId(),
        deadlineAt: Date.now() + 120_000,
        signal: controller.signal
      })
    } finally {
      clearTimeout(timer)
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) return
    this.disposed = true
    for (const controller of [...this.controllers.values()].flatMap((set) => [...set])) {
      controller.abort()
    }
    this.controllers.clear()
    await this.core?.dispose().catch(() => undefined)
    this.sandbox?.dispose()
    this.core = undefined
    this.lxReady = false
  }
}
