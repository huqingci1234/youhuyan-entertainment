<script setup lang="ts">
/**
 * 歌曲评论面板：布局/交互迁移自 /sdcard/Download/DSH-Go/评论区原型.html。
 * 数据来自 tracks.comments provider（MusicFree getMusicComments），
 * 热门/最新为已加载数据的本地排序，不产生额外接口调用。
 */
import { computed, onMounted, ref } from 'vue'
import type { Track } from '@/core/track'
import { providerForTrack } from '@/core/playback/source'
import { invokeComments } from '@/core/plugin/manager'
import { safeArtworkUrl } from '@/core/artwork'
import { logEvent } from '@/core/logs'
import Icon from './Icon.vue'

const props = defineProps<{ track: Track }>()
const emit = defineEmits<{ close: [] }>()

interface Comment {
  id?: string | number
  nickName?: string
  comment?: string
  avatar?: string
  time?: string
  createAt?: number
  likedCount?: number
  like?: number
}

const provider = providerForTrack(props.track)
/* ---- 插桩 A1：面板打开，打印 track 完整 ref（不做摘要） ---- */
logEvent('info', 'COMMENTS', '打开评论面板 track', JSON.stringify({
  id: props.track.id,
  title: props.track.title,
  artist: props.track.artist,
  platform: props.track.platformName ?? null,
  providerId: props.track.providerId,
  pluginId: props.track.pluginId,
  source: String(props.track.providerName || props.track.platformName || ''),
  ref: refSummary(props.track.ref)
}))
/* 完整 ref 对象：主人要看 ref.id / ref.data?.musicfree / ref.data 所有 key / ref.providerId / ref.kind */
logEvent('info', 'COMMENTS', 'A-完整track.ref', fullRefDump(props.track.ref))
/* 插桩 A2：provider 判定结果与原因 */
logEvent('info', 'COMMENTS', 'provider 能力判定', JSON.stringify({
  hasProvider: !!provider,
  providerId: provider?.providerId ?? null,
  pluginId: provider?.pluginId ?? null,
  methods: provider?.methods ?? [],
  hasComments: Boolean(provider?.methods.includes('tracks.comments')),
  reason: !provider
    ? 'providerForTrack 未返回 provider（track.providerId/pluginId 无法匹配到已启用插件）'
    : (provider.methods.includes('tracks.comments')
      ? 'provider.methods 包含 tracks.comments → supported=true'
      : 'provider.methods 不含 tracks.comments → supported=false（methods=' + (provider.methods.join(',') || '无') + '）')
}))
const supported = computed(() => Boolean(provider?.methods.includes('tracks.comments')))
const tab = ref<'hot' | 'new'>('hot')
const comments = ref<Comment[]>([])
const total = ref(0)
const nextCursor = ref<string | undefined>(undefined)
const loading = ref(false)
const loadingMore = ref(false)
const error = ref('')
const liked = ref<Record<string, boolean>>({})
const expanded = ref<Record<string, boolean>>({})
const replyOpen = ref<Record<string, boolean>>({})

const AVATAR_COLORS = ['#c98bb0', '#7aa6c2', '#a89ad6', '#d0a373', '#88b59f', '#c98a8a', '#7f9bc4', '#b09ac9']
/**
 * 插桩 A1 辅助：完整打印 ref（不是摘要）。
 * 要能看到 ref.id / ref.data?.musicfree / ref.data 的所有 key / ref.providerId / ref.kind。
 */
function fullRefDump(ref: any): string {
  try {
    const data = ref?.data
    const mf = data?.musicfree
    return JSON.stringify({
      refKeys: ref && typeof ref === 'object' ? Object.keys(ref) : [],
      refId: ref?.id ?? null,
      refIdType: typeof ref?.id,
      refProviderId: ref?.providerId ?? null,
      refKind: ref?.kind ?? null,
      refPluginId: ref?.pluginId ?? null,
      refScope: ref?.scope ?? null,
      hasData: !!data,
      dataType: Array.isArray(data) ? 'array' : typeof data,
      dataKeys: data && typeof data === 'object' ? Object.keys(data) : [],
      hasMusicfree: !!mf,
      musicfreeId: mf?.id ?? null,
      musicfreeIdType: typeof mf?.id,
      musicfreePlatform: mf?.platform ?? null,
      musicfreeKeys: mf && typeof mf === 'object' ? Object.keys(mf) : [],
      rawRef: ref
    })
  } catch (e: any) {
    return JSON.stringify({ dumpError: String(e?.message ?? e) })
  }
}
/** 只取 ref 的结构摘要，避免日志过长；用于定位「当前曲目 ref 是否带 id」。 */
function refSummary(ref: any): string {
  const data = ref?.data
  const mf = data?.musicfree
  const hasLx = Boolean(data?.lxMusicInfo || data?.musicInfo)
  return JSON.stringify({
    kind: ref?.kind ?? null,
    providerId: ref?.providerId ?? null,
    pluginId: ref?.pluginId ?? null,
    refId: ref?.id ?? null,
    hasMusicfree: !!mf,
    mfId: mf?.id ?? null,
    mfPlatform: mf?.platform ?? null,
    hasLx,
    dataKeys: data && typeof data === 'object' ? Object.keys(data).slice(0, 12) : [],
    source: String(props.track.providerName || props.track.platformName || ref?.providerId || '')
  })
}
function fallbackAvatar(name: string, seed: number): string {
  const color = AVATAR_COLORS[seed % AVATAR_COLORS.length]
  const ch = (name || '友').replace(/^kw\d+/, '星').slice(0, 1)
  const safe = ch.replace(/[<>&"']/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76"><rect width="76" height="76" fill="${color}"/><text x="38" y="48" font-size="34" text-anchor="middle" fill="#fff" font-family="sans-serif">${safe}</text></svg>`
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
}
function avatarOf(c: Comment, index: number): string {
  // 头像 http→https 升级（同封面混合内容处理），失败回退昵称首字占位图。
  return safeArtworkUrl(c.avatar) || fallbackAvatar(String(c.nickName || ''), index)
}
function keyOf(c: Comment, index = 0): string {
  return String(c.id ?? `idx-${index}`)
}
function fmtCount(n: number): string {
  const value = Number(n) || 0
  return value >= 10000 ? (value / 10000).toFixed(1).replace(/\.0$/, '') + '万' : String(value)
}
function textOf(c: Comment): string {
  const value = String(c.comment ?? '').trim()
  return value || '（该评论暂无文字内容）'
}
function timeOf(c: Comment): string {
  if (c.time) return String(c.time)
  const ts = Number(c.createAt) || 0
  if (!ts) return ''
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function needClamp(c: Comment): boolean {
  return textOf(c).length > 60
}
function likeCount(c: Comment): number {
  const base = Number(c.likedCount) || 0
  return base + (liked.value[keyOf(c)] ? 1 : 0)
}
function isLiked(c: Comment): boolean {
  const key = keyOf(c)
  return Object.prototype.hasOwnProperty.call(liked.value, key) ? liked.value[key] : Boolean(Number(c.like) || 0)
}
function toggleLike(c: Comment): void {
  const key = keyOf(c)
  liked.value = { ...liked.value, [key]: !isLiked(c) }
}
function toggleExpand(c: Comment): void {
  const key = keyOf(c)
  expanded.value = { ...expanded.value, [key]: !expanded.value[key] }
}
function toggleReply(c: Comment): void {
  const key = keyOf(c)
  replyOpen.value = { ...replyOpen.value, [key]: !replyOpen.value[key] }
}

const shown = computed(() => {
  const arr = comments.value.slice()
  if (tab.value === 'hot') arr.sort((a, b) => (Number(b.likedCount) || 0) - (Number(a.likedCount) || 0))
  else arr.sort((a, b) => (Number(b.createAt) || 0) - (Number(a.createAt) || 0))
  return arr
})
const coverUrl = computed(() => safeArtworkUrl(props.track.artwork) || '/default-cover.png')
const sourceLabel = computed(() => [props.track.artist || '未知歌手', props.track.providerName || props.track.platformName || ''].filter(Boolean).join(' · '))

async function load(reset: boolean): Promise<void> {
  logEvent('debug', 'COMMENTS', 'load 开始', JSON.stringify({ reset, supported: supported.value, providerId: provider?.providerId ?? null }))
  if (!provider) {
    logEvent('warn', 'COMMENTS', '无音源插件，终止加载', JSON.stringify({
      trackProviderId: props.track.providerId ?? null,
      trackPluginId: props.track.pluginId ?? null,
      refProviderId: props.track.ref?.providerId ?? null,
      refKind: props.track.ref?.kind ?? null
    }))
    error.value = '无法加载评论：当前曲目没有找到已启用的音源插件'; return
  }
  if (!supported.value) {
    logEvent('warn', 'COMMENTS', '能力检查未通过，终止加载', JSON.stringify({
      providerId: provider.providerId,
      pluginId: provider.pluginId,
      methods: provider.methods,
      hasComments: provider.methods.includes('tracks.comments')
    }))
    error.value = `评论接口不可用：该音源未声明 tracks.comments（现有能力：${provider.methods.join(', ') || '无'}）；若该音源确有评论，可能是插件尚未就绪，请退出重进播放页重试`; return
  }
  if (reset) {
    loading.value = true
    error.value = ''
    comments.value = []
    nextCursor.value = undefined
  } else {
    if (loadingMore.value || !nextCursor.value) return
    loadingMore.value = true
  }
  const args = [props.track.ref, reset ? '1' : nextCursor.value]
  try {
    /* 插桩 A3：invokeComments 的真实 args（不是摘要） */
    logEvent('info', 'COMMENTS', 'A-调用 invokeComments 入参', JSON.stringify({
      providerId: provider.providerId,
      pluginId: provider.pluginId,
      reset,
      argsLength: args.length,
      argsRaw: args,
      arg0RefDump: fullRefDump(args[0]),
      arg1Cursor: args[1] ?? null
    }))
    const result = await invokeComments(provider, args)
    /* 插桩 A4：invokeComments 返回的原始结果（未加工） */
    logEvent('info', 'COMMENTS', 'A-invokeComments 原始返回', JSON.stringify({
      resultType: Array.isArray(result) ? 'array' : typeof result,
      isUndefined: result === undefined,
      resultRaw: result,
      itemCount: Array.isArray(result?.items) ? result.items.length : null,
      total: Number(result?.total) || 0,
      nextCursor: result?.nextCursor ?? null
    }))
    const items: Comment[] = Array.isArray(result?.items) ? result.items : []
    total.value = Number(result?.total) || total.value || 0
    comments.value = reset ? items : comments.value.concat(items)
    nextCursor.value = result?.nextCursor || undefined
  } catch (e: any) {
    /* 插桩 A5：完整堆栈 */
    logEvent('error', 'COMMENTS', 'A-invokeComments 异常', JSON.stringify({
      message: String(e?.message ?? e),
      name: e?.name ?? null,
      stack: e?.stack ?? null,
      full: e
    }))
    error.value = `评论接口调用失败：${e?.message || '未知错误'}`
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}
function onScroll(event: Event): void {
  const el = event.target as HTMLElement
  if (!nextCursor.value || loadingMore.value) return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) void load(false)
}
onMounted(() => { void load(true) })
</script>

<template>
  <div class="mc-mask" @click.self="emit('close')" @keydown.esc="emit('close')">
    <div class="mc-sheet" role="dialog" aria-modal="true" aria-label="歌曲评论">
      <div class="mc-topbar">
        <h1>歌曲评论</h1>
        <button class="mc-close" aria-label="关闭" @click="emit('close')"><Icon name="close" :size="18" /></button>
      </div>

      <div class="mc-scroll" @scroll="onScroll">
        <div class="mc-song-card">
          <img class="mc-cover" :src="coverUrl" alt="" @error="($event.target as HTMLImageElement).src = '/default-cover.png'" />
          <div class="mc-song-meta">
            <div class="mc-song-title truncate">{{ track.title }}</div>
            <div class="mc-song-sub truncate">{{ sourceLabel }}</div>
          </div>
        </div>

        <div class="mc-tabs">
          <button class="mc-tab" :class="{ active: tab === 'hot' }" @click="tab = 'hot'">热门</button>
          <button class="mc-tab" :class="{ active: tab === 'new' }" @click="tab = 'new'">最新</button>
          <span class="mc-count">{{ total ? `${total} 条评论` : '评论' }}</span>
        </div>

        <div v-if="loading" class="mc-state">正在加载评论…</div>
        <div v-else-if="error" class="mc-state">{{ error }}</div>
        <div v-else-if="!shown.length" class="mc-state">暂无评论，来说第一句吧</div>

        <div v-else class="mc-list">
          <div v-for="(c, index) in shown" :key="keyOf(c, index)" class="mc-comment">
            <img class="mc-avatar" :src="avatarOf(c, index)" alt="" @error="($event.target as HTMLImageElement).src = fallbackAvatar(String(c.nickName || ''), index)" />
            <div class="mc-body">
              <div class="mc-c-top">
                <div class="mc-nick truncate">{{ c.nickName || '匿名用户' }}</div>
                <button class="mc-like" :class="{ on: isLiked(c) }" @click="toggleLike(c)">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3l-1.2-1.1C5.5 14.7 2 11.5 2 7.6 2 4.9 4.1 3 6.8 3c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2C17.9 3 20 4.9 20 7.6c0 3.9-3.5 7.1-8.8 11.6L12 20.3z" /></svg>
                  <span>{{ fmtCount(likeCount(c)) }}</span>
                </button>
              </div>
              <div class="mc-time">{{ timeOf(c) }}</div>
              <p class="mc-text" :class="{ clamp: needClamp(c) && !expanded[keyOf(c, index)] }">{{ textOf(c) }}</p>
              <button v-if="needClamp(c)" class="mc-expand" @click="toggleExpand(c)">
                {{ expanded[keyOf(c, index)] ? '收起 ∧' : '展开全文 ∨' }}
              </button>
              <button class="mc-replies" @click="toggleReply(c)">查看回复</button>
              <div v-if="replyOpen[keyOf(c, index)]" class="mc-reply-panel">回复功能暂未开放</div>
            </div>
          </div>
        </div>

        <div class="mc-loading">
          <span v-if="loadingMore">正在加载更多…</span>
          <span v-else-if="nextCursor && !error">上拉加载更多</span>
          <span v-else-if="shown.length && !error">— 已加载全部评论 —</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mc-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, .42);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.mc-sheet {
  --mc-bg: #f5f5f8;
  --mc-card: #fff;
  --mc-ink: #1f1f2b;
  --mc-ink-2: #6b6b7b;
  --mc-ink-3: #9a9aaa;
  --mc-accent: #8b6fd6;
  --mc-accent-soft: #f0ebfb;
  --mc-line: #ededf2;
  --mc-like-on: #e05a6e;
  width: 100%;
  max-width: 480px;
  height: 82vh;
  display: flex;
  flex-direction: column;
  background: var(--mc-bg);
  border-radius: 18px 18px 0 0;
  overflow: hidden;
}
.mc-topbar {
  height: 52px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
  background: var(--mc-card);
  border-bottom: 1px solid var(--mc-line);
}
.mc-topbar h1 { font-size: 17px; font-weight: 600; margin: 0; letter-spacing: .3px; color: var(--mc-ink); }
.mc-close {
  width: 30px; height: 30px; border: 0; background: transparent;
  color: var(--mc-ink-2); cursor: pointer; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
}
.mc-close:active { background: #f2f2f6; }
.mc-scroll { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding-bottom: 24px; }
.mc-song-card {
  margin: 14px 14px 0; background: var(--mc-card); border-radius: 14px;
  padding: 12px; display: flex; align-items: center; gap: 12px;
  box-shadow: 0 2px 10px rgba(30, 30, 60, .04);
}
.mc-cover { width: 58px; height: 58px; flex: none; border-radius: 10px; object-fit: cover; background: linear-gradient(145deg, #6f6fa8, #b09ad6); }
.mc-song-meta { min-width: 0; flex: 1; }
.mc-song-title { font-size: 15px; font-weight: 700; color: var(--mc-ink); }
.mc-song-sub { font-size: 12px; color: var(--mc-ink-2); margin-top: 6px; }
.truncate { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mc-tabs { display: flex; align-items: center; gap: 8px; margin: 16px 14px 0; }
.mc-tab {
  border: 0; background: transparent; color: var(--mc-ink-2); font-size: 14px;
  padding: 7px 18px; border-radius: 16px; cursor: pointer; font-weight: 500;
}
.mc-tab.active { background: var(--mc-accent-soft); color: var(--mc-accent); font-weight: 700; }
.mc-count { margin-left: auto; font-size: 12px; color: var(--mc-ink-3); }
.mc-state { text-align: center; color: var(--mc-ink-3); font-size: 13px; padding: 40px 14px; }
.mc-comment {
  display: flex; gap: 10px; padding: 16px 14px 14px; background: var(--mc-card);
  margin: 8px 14px 0; border-radius: 12px; box-shadow: 0 1px 6px rgba(30, 30, 60, .03);
}
.mc-avatar { width: 38px; height: 38px; flex: none; border-radius: 50%; object-fit: cover; background: #d8d8e0; }
.mc-body { flex: 1; min-width: 0; }
.mc-c-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.mc-nick { font-size: 13px; color: var(--mc-ink-2); font-weight: 600; }
.mc-like {
  flex: none; display: flex; align-items: center; gap: 3px; border: 0; background: transparent;
  color: var(--mc-ink-3); font-size: 12px; cursor: pointer; padding: 0 2px;
}
.mc-like svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; }
.mc-like.on { color: var(--mc-like-on); }
.mc-like.on svg { fill: currentColor; stroke: currentColor; }
.mc-time { font-size: 11px; color: var(--mc-ink-3); margin-top: 3px; }
.mc-text { font-size: 14px; line-height: 1.6; margin: 8px 0 0; color: var(--mc-ink); word-break: break-word; white-space: pre-wrap; }
.mc-text.clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.mc-expand { border: 0; background: transparent; color: var(--mc-accent); font-size: 13px; padding: 6px 0 0; cursor: pointer; }
.mc-replies { border: 0; background: transparent; color: #5a6b96; font-size: 13px; padding: 8px 0 0; cursor: pointer; display: flex; align-items: center; gap: 3px; }
.mc-replies::after { content: "›"; font-size: 17px; line-height: 1; }
.mc-reply-panel { margin-top: 10px; padding: 10px 12px; background: #f7f7fb; border-radius: 8px; font-size: 12.5px; color: var(--mc-ink-2); }
.mc-loading { text-align: center; color: var(--mc-ink-3); font-size: 12px; padding: 18px 0; }
</style>
