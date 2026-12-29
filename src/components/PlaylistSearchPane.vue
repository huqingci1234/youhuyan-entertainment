<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { allProviders, invokeProvider, pluginState, type ProviderHandle } from '@/core/plugin/manager'
import { libraryState } from '@/core/library'
import { retainResource } from '@/core/resourceNavigation'
import { safeArtworkUrl } from '@/core/artwork'
import { logEvent } from '@/core/logs'
import { settingsState, updateSettings } from '@/core/settings'

const props = defineProps<{ query: string }>()
const router = useRouter()
const providers = computed(() => allProviders(true).filter(p => p.methods.includes('playlists.search')))
// 音源 key 格式历史上是 `pluginId:providerId`，但 pluginId 是 manifest.id 的 sha256，
// 更新/换包后可能变化，导致持久化的 key 重启后匹配不到、被回退覆盖。
// 放宽为：精确匹配 `pluginId:providerId`，或只比 providerId（跨插件版本稳定）。
const keyOf = (p: ProviderHandle): string => `${p.pluginId}:${p.providerId}`
const matchesKey = (p: ProviderHandle, key: string): boolean => {
  if (!key) return false
  if (keyOf(p) === key) return true
  const persistedProvider = key.slice(key.indexOf(':') + 1)
  return Boolean(persistedProvider) && p.providerId === persistedProvider
}
// 记忆歌单/专辑搜索选中的音源：优先用设置里的持久化值，重启/重装后自动恢复。
const source = ref(settingsState.playlistSearchSource || '')
const selected = computed(() => providers.value.find(p => matchesKey(p, source.value)))
// 全链路定位日志：tag 统一 PLAYLIST-SOURCE，用户可在日志页直接搜索。
function logSrc(event: string, fields: Record<string, unknown>): void {
  try { logEvent('info', 'PLAYLIST-SOURCE', `${event} ${JSON.stringify(fields)}`) } catch {}
}
function sourceKeys(list: ProviderHandle[]): string[] { return list.map(p => `${p.pluginId}:${p.providerId}`) }
// 组件挂载时打印：settings 读到的值、providers 列表、最终选中的 source。
onMounted(() => {
  logSrc('MOUNT', {
    setting: settingsState.playlistSearchSource || '',
    source: source.value,
    providerKeys: sourceKeys(providers.value),
    selectedKey: selected.value ? keyOf(selected.value) : '',
    pluginsLoading: pluginState.loading,
    selectedProvider: pluginState.selectedProvider
  })
})
watch(() => selected.value ? pluginState.accountEpochs[selected.value.pluginId] || 0 : 0, () => clear())
const results = ref<any[]>([])
const loading = ref(false)
const error = ref('')
const searched = ref(false)
const applied = ref('')
const cursor = ref<string>()
let sequence = 0
let resumeSearch = false
const local = computed(() => {
  const q = props.query.trim().toLocaleLowerCase()
  return q ? libraryState.playlists.filter(p => `${p.name} ${p.description || ''}`.toLocaleLowerCase().includes(q)) : []
})
/**
 * 音源把专辑与歌单都包装成 ref.kind==='playlist'，仅用 ref.data.mfSearchType
 * 区分原始类型（album / sheet）；且按插件返回顺序 append，专辑常排在歌单前。
 * 这里按该字段派生出「歌单在前、专辑在后」的分组渲染序列，不改搜索请求本身。
 */
type ResultRow = { kind: 'heading'; label: string; item?: any } | { kind: 'item'; label?: string; item: any }
const groupedResults = computed<ResultRow[]>(() => {
  const isAlbum = (item: any) => item?.ref?.data?.mfSearchType === 'album'
  const playlists = results.value.filter(item => !isAlbum(item))
  const albums = results.value.filter(item => isAlbum(item))
  const rows: ResultRow[] = []
  if (playlists.length) {
    rows.push({ kind: 'heading', label: '歌单' })
    for (const item of playlists) rows.push({ kind: 'item', item })
  }
  if (albums.length) {
    rows.push({ kind: 'heading', label: '专辑' })
    for (const item of albums) rows.push({ kind: 'item', item })
  }
  return rows
})
const HISTORY_KEY = 'ceru.search.playlist-history.v1'
const history = ref<string[]>([])
try {
  const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')
  if (Array.isArray(saved)) history.value = saved.filter(x => typeof x === 'string').slice(0, 20)
} catch {}
function remember(q: string): void {
  history.value = [q, ...history.value.filter(x => x !== q)].slice(0, 20)
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value)) } catch {}
}
function art(item: any): string {
  return safeArtworkUrl(String(item?.playlist?.artworkUrl ?? '')) ||
    safeArtworkUrl(String(item?.metadata?.artworkUrl ?? '')) ||
    safeArtworkUrl(String(item?.artworkUrl ?? '')) || '/default-cover.png'
}
function rowKey(item: any): string { return JSON.stringify([item.ref?.providerId, item.ref?.id, item.ref?.connectionId || '']) }
function select(p: ProviderHandle): void {
  const key = keyOf(p)
  logSrc('SELECT_CLICK', {
    clickedKey: key,
    providerId: p.providerId,
    pluginId: p.pluginId,
    name: p.name,
    beforeSource: source.value,
    beforeSetting: settingsState.playlistSearchSource || ''
  })
  if (source.value === key) { logSrc('SELECT_SKIP_SAME', { key }); return }
  clear()
  source.value = key
  const patchResult = updateSettings({ playlistSearchSource: key })
  const reread = (() => { try { return JSON.parse(localStorage.getItem('ceru.settings.v1') || '{}').playlistSearchSource ?? '' } catch { return '<parse-error>' } })()
  logSrc('SELECT_PERSIST', {
    writtenKey: key,
    updateSettingsReturn: patchResult === undefined ? 'void(ok)' : String(patchResult),
    settingsAfter: settingsState.playlistSearchSource || '',
    localStorageAfter: reread,
    match: reread === key
  })
  if (props.query.trim()) void search()
}
async function search(more = false): Promise<void> {
  if (!more && loading.value && applied.value === props.query.trim()) return
  if (more && (loading.value || !cursor.value || applied.value !== props.query.trim())) return
  const q = props.query.trim(), owner = selected.value
  const seq = ++sequence, ownerKey = source.value, usedCursor = more ? cursor.value : undefined
  resumeSearch = false
  if (!more) { results.value = []; cursor.value = undefined; applied.value = q; searched.value = Boolean(q) }
  error.value = ''
  if (!q) { loading.value = false; return }
  if (!owner) { loading.value = false; error.value = '当前没有支持歌单关键词搜索的音源；本地歌单仍可搜索。'; return }
  loading.value = true
  remember(q)
  try {
    const page = await invokeProvider(owner, 'playlists.search', [{ query: q, kinds: ['playlist'], filters: {}, limit: 30, ...(usedCursor ? { cursor: usedCursor } : {}) }])
    if (seq !== sequence || source.value !== ownerKey || props.query.trim() !== q || !selected.value) return
    const items = (page?.items || []).filter((x: any) => x?.ref?.kind === 'playlist' && typeof x.ref.id === 'string' && x.ref.id)
    const seen = new Set((more ? results.value : []).map(rowKey))
    const incoming = items.filter((x: any) => { const id = rowKey(x); if (seen.has(id)) return false; seen.add(id); return true })
    results.value = more ? [...results.value, ...incoming] : incoming
    cursor.value = typeof page?.nextCursor === 'string' && page.nextCursor && page.nextCursor !== usedCursor ? page.nextCursor : undefined
    if (page?.nextCursor && page.nextCursor === usedCursor) error.value = '音源返回重复分页游标，已停止继续加载。'
  } catch (e: any) {
    logSrc('SEARCH_ERROR', {
      providerId: owner?.providerId || '',
      source: ownerKey,
      name: owner?.name || '',
      message: String(e?.message || e)
    })
    if (seq === sequence) error.value = e?.message || '歌单搜索失败'
  } finally { if (seq === sequence) loading.value = false }
}
function open(item: any): void {
  const owner = selected.value
  if (!owner?.methods.includes('playlists.get')) return
  const token = retainResource(owner, item, art(item))
  void router.push({ path: '/browse', query: { resource: token } })
}
function clear(): void { sequence++; results.value = []; cursor.value = undefined; error.value = ''; searched.value = false; loading.value = false; applied.value = '' }
async function ensureSearch(): Promise<void> {
  if (!searched.value || applied.value !== props.query.trim()) await search()
}
watch([providers, () => pluginState.loading], ([list], [oldList]) => {
  const oldSource = source.value
  const keyHit = list.find(p => matchesKey(p, source.value))
  logSrc('WATCH_PROVIDERS', {
    pluginLoading: pluginState.loading,
    oldSource,
    newSource: source.value,
    listCount: list.length,
    oldListCount: (oldList || []).length,
    keys: sourceKeys(list),
    hasExactMatch: list.some(p => keyOf(p) === source.value),
    hasProviderIdMatch: Boolean(keyHit) && !list.some(p => keyOf(p) === source.value),
    selectedProvider: pluginState.selectedProvider
  })
  // 关键修复：插件是异步加载的。挂载瞬间 providers 往往为空，旧逻辑在
  // 「list 为空 -> 列表就绪」这一次变化里，若此时 source 恰好没命中（例如
  // 持久化 key 的 pluginId 变了），就把用户选的酷我无条件覆盖成默认音源
  // （通常是列表第一个，如咪咕）。这里必须等 pluginState.loading 为 false、
  // 列表完全就绪后再判定失效，避免把「尚未加载完」误判成「记忆失效」。
  if (pluginState.loading) {
    logSrc('WATCH_SKIP_LOADING', { reason: 'plugins-still-loading', source: source.value })
    return
  }
  if (list.length && !keyHit) {
    const current = list.find(p => p.providerId === pluginState.selectedProvider) || list[0]
    const fallback = keyOf(current)
    const reason = !source.value ? 'memory-empty' : 'memory-not-in-available-list'
    logSrc('WATCH_FALLBACK', {
      reason,
      from: source.value,
      to: fallback,
      toProviderId: current.providerId,
      toName: current.name
    })
    source.value = fallback
    updateSettings({ playlistSearchSource: fallback })
    if (searched.value && applied.value === props.query.trim()) void search()
  } else {
    logSrc('WATCH_KEEP_MEMORY', {
      reason: keyHit ? 'memory-valid' : 'list-empty',
      source: source.value,
      resolvedKey: keyHit ? keyOf(keyHit) : ''
    })
  }
}, { immediate: true })
watch(() => props.query, () => { sequence++; loading.value = false; cursor.value = undefined }, { flush: 'sync' })
onDeactivated(() => { resumeSearch = loading.value; sequence++; loading.value = false })
onActivated(() => { if (resumeSearch) void search() })
onBeforeUnmount(() => { sequence++ })
defineExpose({ search, clear, ensureSearch })
</script>

<template>
  <section class="playlist-search-pane pad">
    <div class="scope-label"><strong>歌单 / 专辑搜索</strong><span>独立来源 · 不改变歌曲音源</span></div>
    <div v-if="providers.length" class="chip-row source-row">
      <button v-for="p in providers" :key="keyOf(p)" class="chip" :class="{ active: source === keyOf(p) }" @click="select(p)">{{ p.name }}<small v-if="providers.filter(x => x.providerId === p.providerId).length > 1"> · {{ p.pluginName }}</small></button>
    </div>
    <p v-else class="capability-note">已安装音源暂未提供歌单关键词搜索。歌曲/歌词搜索不受影响，也可搜索本地歌单或通过分享链接、本地文件导入。</p>
    <p v-if="source && !selected" class="notice" role="status">所选歌单来源已停用，请选择可用来源；本地歌单不受影响。</p>
    <div class="section-head"><div class="st"><h2>平台歌单 / 专辑</h2><span class="idx">{{ results.length }}</span></div><span v-if="selected" class="meta">{{ selected.name }}</span></div>
    <p v-if="applied" class="meta">结果关键词：{{ applied }}<template v-if="applied !== query.trim()"> · 点击搜索更新结果</template></p>
    <p v-if="loading" class="notice" role="status">正在搜索歌单…</p>
    <div v-if="error" class="notice" role="status">{{ error }} <button v-if="selected" @click="search()">重试</button></div>
    <template v-for="row in groupedResults" :key="row.kind === 'heading' ? 'h-' + row.label : rowKey(row.item)">
      <div v-if="row.kind === 'heading'" class="result-group-head">{{ row.label }}</div>
      <button v-else class="playlist-row" :disabled="!selected?.methods.includes('playlists.get')" @click="open(row.item)">
        <img :src="art(row.item)" alt="" @error="($event.target as HTMLImageElement).src = '/default-cover.png'" />
        <span class="grow"><strong class="clamp-2">{{ row.item.title || '未命名歌单' }}</strong><small>{{ row.item.playlist?.author || row.item.subtitle || selected?.name }}<template v-if="typeof row.item.playlist?.trackCount === 'number'"> · {{ row.item.playlist.trackCount }} 首</template></small><small v-if="!selected?.methods.includes('playlists.get')">该音源支持搜索，暂不支持读取曲目</small></span><Icon name="chevron" :size="15" />
      </button>
    </template>
    <p v-if="searched && !loading && !results.length && !error" class="notice">平台没有返回匹配歌单或专辑；下方本地结果独立展示。</p>
    <p v-if="!searched" class="notice">输入歌单名称，点击右上方“搜索”。</p>
    <button v-if="cursor" class="btn btn-ghost btn-block" :disabled="loading" @click="search(true)">加载更多歌单</button>
    <div class="section-head"><div class="st"><h2>本地歌单</h2><span class="idx">{{ local.length }}</span></div></div>
    <button v-for="p in local" :key="p.id" class="playlist-row" @click="router.push(`/playlist/${p.id}`)"><span class="local-icon"><Icon name="playlist" :size="23" /></span><span class="grow"><strong>{{ p.name }}</strong><small>{{ p.tracks.length }} 首 · 本地歌单</small></span><Icon name="chevron" :size="15" /></button>
    <p v-if="query.trim() && !local.length" class="notice">本地歌单没有匹配“{{ query.trim() }}”。</p>
    <p v-if="!query.trim() && history.length" class="notice">最近搜过：{{ history.join(' · ') }}</p>
  </section>
</template>

<style scoped>
.playlist-search-pane{min-width:0}.scope-label{display:flex;justify-content:space-between;gap:12px;align-items:center;margin:14px 0 10px;font-size:14px}.scope-label>span{font-size:10px;color:var(--ink-3);text-align:right}.source-row{margin-bottom:10px}.source-row .chip{min-height:40px;border:0;background:var(--porcelain-2)}.source-row .chip.active{background:var(--tint-soft);color:var(--brand-strong)}.capability-note,.notice{font-size:12px;line-height:1.7;color:var(--ink-3);padding:12px 0}.capability-note{padding:12px;background:var(--porcelain-2);border-radius:10px}.notice button{color:var(--brand-strong);min-height:36px;padding:0 10px}.playlist-search-pane .section-head{padding:18px 0 8px}.playlist-search-pane .section-head h2{font-size:17px}.result-group-head{padding:12px 0 6px;font-size:13px;font-weight:600;color:var(--ink-2);border-bottom:1px solid var(--line)}.playlist-row{display:flex;align-items:center;gap:12px;width:100%;min-height:76px;padding:9px 0;border-bottom:1px solid var(--line)}.playlist-row>img,.local-icon{width:55px;height:55px;flex:none;object-fit:cover;border-radius:8px}.local-icon{display:grid;place-items:center;background:var(--tint-soft);color:var(--brand-strong)}.grow{flex:1;min-width:0}.grow strong{display:block;font-size:14px;line-height:1.5;font-weight:550}.grow small{display:block;font-size:11px;line-height:1.5;color:var(--ink-3);margin-top:4px}.playlist-row:disabled{opacity:.65}.btn-block{margin-top:12px}
</style>
