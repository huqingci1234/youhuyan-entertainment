/** Serialized only into the CSP-restricted plugin Worker, not the app window. */
export async function installMusicFreeAdapter(core: any, source: string, manifest: any, metadata: any, parseLyrics: any): Promise<void> {
  const modules=(globalThis as any).__musicFreeModules
  if(!modules?.axios)throw new Error('MusicFree 兼容运行时未加载')
  let variables=await core.config.get()
  let axios: any
  axios=modules.axios.create({adapter:async (input:any)=>{
    const url=axios.getUri(input)
    const source=input.data
    const headers=input.headers?.toJSON?input.headers.toJSON():{...input.headers}
    let body:string|undefined
    if(source!=null){
      if(typeof source==='string')body=source
      else if(typeof URLSearchParams!=='undefined'&&source instanceof URLSearchParams){body=source.toString();if(!Object.keys(headers).some(key=>key.toLowerCase()==='content-type'))headers['Content-Type']='application/x-www-form-urlencoded'}
      else if(typeof ArrayBuffer!=='undefined'&&(source instanceof ArrayBuffer||ArrayBuffer.isView(source)))body=String(source)
      else{body=JSON.stringify(source);if(!Object.keys(headers).some(key=>key.toLowerCase()==='content-type'))headers['Content-Type']='application/json'}
    }
    // The SDK convenience HTTP client drops binary/text options. Use its same
    // permission-checked Host broker so audio probes are not decoded as JSON/text.
    const response=await core.http.request({url,permissionKey:'network',method:input.method,headers,body,
      timeoutMs:Math.min(20_000,Number(input.timeout)||12_000),
      responseType:input.responseType==='arraybuffer'?'arraybuffer':undefined,raw:input.responseType==='text'})
    const data=input.responseType==='arraybuffer'&&ArrayBuffer.isView(response.body)?new Uint8Array(response.body.buffer,response.body.byteOffset,response.body.byteLength).slice().buffer:response.body
    const result={data,status:response.status,statusText:String(response.status),headers:response.headers,config:input}
    if(input.validateStatus&&!input.validateStatus(response.status))throw Object.assign(new Error('MusicFree 请求失败：HTTP '+response.status),{response:result})
    return result
  }})
  for(const name of ['Axios','AxiosError','AxiosHeaders','CancelToken','isCancel','isAxiosError','all','spread','HttpStatusCode','VERSION','toFormData','formToJSON'])if(modules.axios[name])axios[name]=modules.axios[name]
  axios.default=axios
  const env={getUserVariables:()=>({...variables}),getMusicFreeVersion:()=> '0.6.0',getCache:async()=>null,setCache:async()=>{},removeCache:async()=>{}}
  const require=(name:string)=>{
    if(name==='axios')return axios
    if(name==='@musicfree/plugin-env')return env
    if(name==='buffer')return {Buffer:(globalThis as any).Buffer}
    if(modules[name])return modules[name]
    throw new Error('MusicFree 兼容暂不支持模块：'+name)
  }
  const module={exports:{} as any}
  new Function('module','exports','require','env','getUserVariables',source)(module,module.exports,require,env,env.getUserVariables)
  const plugin=module.exports?.default?.platform?module.exports.default:module.exports
  if(!plugin||typeof plugin.platform!=='string')throw new Error('文件没有有效 MusicFree 导出')
  if(String(plugin.version||'')!==manifest.version)throw new Error('MusicFree 文件版本与目录不一致')
  variables={...Object.fromEntries((plugin.userVariables||[]).map((v:any)=>[v.key,v.defaultValue??''])),...variables}
  const providerId=manifest.contributes.providers[0].id
  const declaredQualities=Array.isArray(plugin.supportedQualities)&&plugin.supportedQualities.length
    ? plugin.supportedQualities
    : (Array.isArray(metadata.supportedQualities)?metadata.supportedQualities:[])
  // MusicFree search types: music / album / sheet. Audiobook plugins often
  // support only album, so calling search(...,'music') returns nothing.
  const declaredSearchTypes=Array.isArray(plugin.supportedSearchType)?plugin.supportedSearchType.map(String)
    : (Array.isArray(metadata.supportedSearchType)?metadata.supportedSearchType.map(String):[])
  const searchTypes: string[]=(declaredSearchTypes.length?declaredSearchTypes:['music']).filter(Boolean)
  const title=(v:any)=>String(v?.title||v?.name||v?.songname||'未命名')
  /**
   * Playlists imported from LX/ceru files or restored from a portable library
   * only carry a provider id and LX-shaped metadata. Rebuild the MusicFree
   * song item instead of calling getMediaSource(undefined), which upstream
   * plugins report as a misleading 500/no URL error.
   */
  const resourceItem=(resource:any)=>{
    const direct=resource?.data?.musicfree
    if(direct&&typeof direct==='object')return direct
    const lx=resource?.data?.lxMusicInfo||resource?.data?.musicInfo
    const hydration=resource?.data?.hydration
    const seed:any={...(lx&&typeof lx==='object'?lx:{}),...(hydration&&typeof hydration==='object'?{
      name:hydration.title,artist:hydration.artist,album:hydration.album,durationMs:hydration.durationMs,artwork:hydration.artwork
    }: {})}
    const id=seed.id??seed.songmid??seed.songId??resource?.id
    if(id==null&&!seed.name&&!seed.songmid)return undefined
    return {...seed,id,platform:seed.platform||seed.source||providerId,...(seed.artist==null&&seed.singer!=null?{artist:seed.singer}:{})}
  }
  const hasProviderIdentity=(item:any)=>Boolean(item&&(
    item.songmid!=null||item.songMid!=null||item.songId!=null||item.hash!=null||item.bvid!=null||item.musicid!=null
  ))
  /**
   * 评论入参 musicItem：依据《MF转洛雪 18 号指南》，getMusicComments 只认 id
   * （酷我形如 kuwo_118990），完整搜索对象最稳妥，缺 id 会抛 missing rid。
   *
   * 宿主传进来的 resource 形态有两种，必须都能取到 id：
   *  A) 完整 ref：{id, providerId, kind, data:{musicfree:{id,...}}} —— 首选，
   *     直接用搜索结果原对象（插件里 getKuwoSongIdOf 等实现依赖原始字段）。
   *  B) 精简 ref：{id, providerId, kind}（data 被剥掉/跨端同步还原过）——
   *     只能用 ref.id 兜底，并补 platform。
   * 另兼容宿主直接塞 {musicfree:{...}} / {item:{...}} / {musicItem:{...}} 的形态。
   */
  const commentItem=(resource:any)=>{
    const nested=resource?.data?.musicfree
      ||resource?.musicfree
      ||resource?.item
      ||resource?.musicItem
      ||resource?.data?.item
    const direct=nested&&typeof nested==='object'&&nested.id!=null?nested:undefined
    const item=direct||resourceItem(resource)
    if(item&&item.id!=null)return item
    // 精简 ref：ref.id 就是 MF 的 primaryKey 值（MF 的 ref.id = String(item.id)），
    // 插件侧会自己剥掉 kuwo_/MUSIC_ 前缀，所以原样传回即可。
    const refId=resource?.id??resource?.refId??resource?.data?.id
    if(refId!=null)return {...(item&&typeof item==='object'?item:{}),id:refId,platform:item?.platform||resource?.providerId||providerId}
    return item
  }
  const searchItem=async(item:any)=>{
    if(typeof plugin.search!=='function'||!searchTypes.includes('music'))return undefined
    const query=[item?.name||item?.title,typeof item?.artist==='string'?item.artist:''].filter(Boolean).join(' ').trim()
    if(!query)return undefined
    try{
      const value=await plugin.search(query,1,'music')
      const data=Array.isArray(value)?value:value?.data??value?.musicList??[]
      if(!Array.isArray(data))return undefined
      const identity=String(item?.id??'')
      return data.find((entry:any)=>String(entry?.id??entry?.songmid??entry?.hash??'')===identity)||data[0]
    }catch{return undefined}
  }
  const identity=(kind:string,v:any)=>{
    const keys=kind==='track'&&Array.isArray(metadata.primaryKey)?metadata.primaryKey:[]
    if(keys.length&&keys.every((key:string)=>v[key]!=null))return keys.length===1?String(v[keys[0]]):JSON.stringify(keys.map((key:string)=>v[key]))
    return String(v?.id??v?.hash??v?.songmid??v?.topId??'')
  }
  const ref=(kind:string,v:any)=>({providerId,kind,id:identity(kind,v),pluginId:core.plugin.id,...(kind==='track'?{scope:'provider'}:{}),
    data:{musicfree:kind==='playlist'&&v&&v.platform==null?{...v,platform:providerId}:v}})
  const track=(v:any)=>({
    ref:ref('track',v), title:title(v),capabilities:typeof plugin.getMediaSource==='function'?['play']:[],
    metadata:{artists:Array.isArray(v.artist)?v.artist:[String(v.artist||v.singer||'未知歌手')],album:{title:String(v.album?.title||v.album||'')},
      durationMs:Number(v.durationMs)||Math.round((Number(v.duration)||0)*1000),artworkUrl:String(v.artwork||v.cover||v.pic||''),
      qualities:declaredQualities.length?declaredQualities:manifest.contributes.providers[0].qualities}
  })
  const list=(result:any,page=1)=>{
    const value=Array.isArray(result)?result:(Array.isArray(result?.musicList)?result.musicList:result?.data??result)
    const data=Array.isArray(value)?value:(Array.isArray(value?.musicList)?value.musicList:Array.isArray(value?.list)?value.list:[])
    if(!Array.isArray(data))throw new Error('MusicFree 接口返回了非列表结果')
    return {items:data.filter(v=>v && identity('track',v)).map(track),nextCursor:result?.isEnd===false?String(page+1):undefined}
  }
  const method=(fn:any)=>async(...args:any[])=>{variables={...variables,...await core.config.get()};return fn(...args)}
  const implementations:any={tracks:{}}
  if(typeof plugin.search==='function'&&searchTypes.includes('music'))implementations.tracks.search=method(async(request:any)=>list(await plugin.search(String(request.query||''),Number(request.cursor)||1,'music')))
  if(typeof plugin.getMediaSource==='function')implementations.tracks.resolve=method(async(resource:any,quality:string)=>{
    const map:any={'128k':'low','192k':'standard','320k':'standard','flac':'high','flac24bit':'super'}
    const requested=String(quality||'')
    // Use the runtime plugin's own quality names. Snapshot metadata can be
    // older than the downloaded file and must not decide how the tier is called.
    const tier=declaredQualities.includes(requested)||!map[requested]?requested:map[requested]
    let item=resourceItem(resource)
    if(!item)throw new Error('歌曲缺少音源标识，请回到原音源重新搜索后播放')
    if(!resource?.data?.musicfree&&!hasProviderIdentity(item))item=(await searchItem(item))||item
    const value=await plugin.getMediaSource(item,tier)
    const url=typeof value==='string'?value:value?.url
    return url?{ok:true,url,requestHeaders:value?.headers||value?.requestHeaders||{}}:{ok:false,error:{message:'该音质没有返回可播放地址'}}
  })
  implementations.tracks.artwork=method(async(resource:any)=>{
    const original=resourceItem(resource)||{}
    if(original.artwork)return original.artwork
    if(typeof plugin.getMusicInfo==='function')return (await plugin.getMusicInfo(original))?.artwork||''
    return ''
  })
  if(typeof plugin.getLyric==='function')implementations.tracks.lyrics=method(async(resource:any)=>{
    const value=await plugin.getLyric(resourceItem(resource))
    const parsed=parseLyrics({lyric:typeof value==='string'?value:value?.rawLrc||value?.lyric||'',tlyric:value?.translation||value?.tlyric||''})
    return {format:'crlyric',version:1,track:resource,offsetMs:0,...parsed}
  })
  // 歌曲评论：getMusicComments 只认 musicItem.id（缺 id 会抛 missing rid，
  // 错误 id 静默返回空数组）。传入完整的当前曲目对象并对空结果保持空 items，
  // 由 UI 层做「暂无评论」提示；total 为上游动态值，前端不写死。
  // 适配层运行在 CSP worker，与主线程 logEvent 不共享内存；worker 的
  // core.log[level] 会转发到宿主 console，由 installLogCapture 捕获进运行日志。
  // 消息统一带 COMMENTS 前缀，便于用户在日志页搜索过滤。
  const cLog=(level:'debug'|'info'|'warn'|'error',msg:string,detail?:unknown)=>{
    try{
      const fn=core?.log?.[level]
      if(typeof fn==='function'){fn('COMMENTS '+msg,detail??'');return}
      const line='COMMENTS '+msg+(detail===undefined?'':' '+String(detail))
      if(level==='error')console.error(line)
      else if(level==='warn')console.warn(line)
      else console.log(line)
    }catch{}
  }
  const resourceSummary=(resource:any)=>{
    const d=resource?.data,mf=d?.musicfree
    return JSON.stringify({kind:resource?.kind??null,providerId:resource?.providerId??null,
      refId:resource?.id??null,hasMusicfree:!!mf,mfId:mf?.id??null,
      mfPlatform:mf?.platform??null,dataKeys:d&&typeof d==='object'?Object.keys(d).slice(0,12):[]})
  }
  // 证据日志：确认 plugin 对象（module.exports?.default?.platform ? default : exports）
  // 是否真的取到了 getMusicComments，以及插件导出的 key 列表。
  // 宿主侧 MF 判定依赖 manifest.id，这里只做只读观测，不改变取 plugin 的逻辑。
  const exportKeys=(value:any)=>value&&typeof value==='object'?Object.keys(value).slice(0,40):[]
  const defaultKeys=exportKeys((module.exports as any)?.default)
  cLog('info','MF适配层加载',JSON.stringify({platform:plugin.platform,version:plugin.version,
    hasGetMusicComments:typeof plugin.getMusicComments==='function',providerId,
    pluginExportKeys:exportKeys(plugin),
    moduleExportKeys:exportKeys(module.exports),
    defaultExportKeys:defaultKeys,
    usedDefault:!!((module.exports as any)?.default?.platform),
    defaultHasGetMusicComments:typeof (module.exports as any)?.default?.getMusicComments==='function'}))
  /**
   * 插件自带评论实现（优先）。老版本 kuwo 插件没有导出 getMusicComments，
   * 那时这条路径整个被跳过，worker 侧 implementations.tracks 里就没有 comments，
   * 最终报「Method is not registered」。
   */
  const pluginComments=async(resource:any,cursor:any)=>{
    cLog('info','comments provider 被调用',JSON.stringify({resource:resourceSummary(resource),cursor:String(cursor)}))
    // 依据《MF转洛雪 18 号指南》：getMusicComments(musicItem, page) 只认 musicItem.id，
    // 传完整搜索对象最稳妥，裁剪到只保留 id 也能跑；缺 id 会抛 missing rid，
    // 错误 id 不抛错但静默返回空数组。page 从 1 开始。
    const item=commentItem(resource)
    cLog('debug','还原 musicItem',JSON.stringify({hasItem:!!item,id:item?.id??null,platform:item?.platform??null}))
    if(!item||item.id==null){
      cLog('warn','comments 缺少 id，无法调用 getMusicComments')
      throw new Error('评论接口不可用：当前曲目缺少音源 id')
    }
    const page=Math.max(1,Number(cursor)||1)
    try{
      const r=await plugin.getMusicComments(item,page)
      const count=Array.isArray(r?.data)?r.data.length:0
      cLog('info','getMusicComments 返回',JSON.stringify({page:Number(r?.page)||page,count,total:Number(r?.total)||0,isEnd:r?.isEnd,hasData:Array.isArray(r?.data)}))
      return {
        items:Array.isArray(r?.data)?r.data:[],
        total:Number(r?.total)||0,
        nextCursor:r?.isEnd===false?String(page+1):undefined
      }
    }catch(e:any){cLog('error','getMusicComments 抛错',String(e?.message??e));throw e}
  }
  /**
   * 兜底评论实现（插件没有导出 getMusicComments 时使用）。
   *
   * 2.9.18 真机插桩结论：老版 kuwo 插件（1.9.47）没有 getMusicComments，
   * 适配层原本用 `if(typeof plugin.getMusicComments==='function')` 整段跳过注册，
   * worker 侧 implementations.tracks 里就没有 comments → 「Method is not registered」。
   * 所以这里不能依赖插件自带方法，必须自己请求酷我评论接口。
   *
   * 接口（实测可用，插件 master 版自己也是走它）：
   *   GET https://music.haitangw.cc/pinglun/kwpl.php?songmid=<rid>&page=<页码，从1起>
   * 响应：{code:200, message:'success', data:{source:'kw', comments:[...], total, page, limit, maxPage, type}}
   * 单条：{id, text, time(秒), timeStr, userName, avatar, userId, likedCount(字符串), images, reply}
   * 注意：官方 comment.kuwo.cn/comment 在本机实测 403，不可用。
   */
  const kuwoRid=(resource:any):string=>{
    const item=commentItem(resource)||{}
    const candidates=[item.musicrid,item.rid,item.songmid,item.songMid,item.songId,item.id,
      resource?.id,resource?.data?.musicfree?.id].filter(v=>v!=null&&v!=='')
    for(const raw of candidates){
      const text=String(raw)
      // 去掉 kuwo_ / kuwo＿ / MUSIC_ 等前缀，只留数字 rid
      const digits=text.replace(/^.*[_＿]/,'')||text
      const match=/^\d+$/.exec(digits)
      if(match)return match[0]
      const embedded=/(\d{4,})/.exec(text)
      if(embedded)return embedded[1]
    }
    return ''
  }
  const kuwoCommentsFallback=async(resource:any,cursor:any)=>{
    const item=commentItem(resource)||{}
    const rid=kuwoRid(resource)
    const page=Math.max(1,Number(cursor)||1)
    const platform=String(item?.platform||providerId||'').toLowerCase()
    if(platform&&!platform.includes('kuwo')){
      cLog('warn','当前音源不是酷我，兜底评论接口不适用',JSON.stringify({platform,providerId}))
      throw new Error(`评论接口不可用：该音源（${platform}）未实现评论接口`)
    }
    cLog('info','兜底评论请求',JSON.stringify({rid,page,hasItem:!!item,
      itemId:item?.id??null,platform:item?.platform??null,providerId}))
    if(!rid)throw new Error('评论接口不可用：当前曲目缺少酷我 rid（无法解析 musicid）')
    const url=`https://music.haitangw.cc/pinglun/kwpl.php?songmid=${encodeURIComponent(rid)}&page=${page}`
    let payload:any
    try{
      const response=await core.http.request({url,permissionKey:'network',method:'GET',
        headers:{'User-Agent':'Mozilla/5.0 (Linux; Android 12)','Referer':'https://www.kuwo.cn/'},
        timeoutMs:12_000})
      payload=response?.body
      if(typeof payload==='string')payload=JSON.parse(payload)
    }catch(e:any){
      cLog('error','兜底评论请求失败',JSON.stringify({url,rid,page,message:String(e?.message??e)}))
      throw new Error(`评论接口请求失败：${e?.message??e}`)
    }
    const code=Number(payload?.code)
    const comments=Array.isArray(payload?.data?.comments)?payload.data.comments:[]
    cLog('info','兜底评论响应',JSON.stringify({url,rid,page,code,message:payload?.message??null,
      count:comments.length,total:Number(payload?.data?.total)||0,maxPage:Number(payload?.data?.maxPage)||0}))
    if(code&&code!==200){
      const message=String(payload?.message||`接口错误 ${code}`)
      cLog('error','兜底评论接口返回错误',JSON.stringify({url,rid,page,code,message}))
      throw new Error(`评论接口返回错误：${message}`)
    }
    const items=comments.map((entry:any)=>{
      const seconds=Number(entry?.time)
      return {
        id:entry?.id!=null?String(entry.id):undefined,
        nickName:String(entry?.userName||'匿名用户'),
        comment:String(entry?.text??''),
        avatar:entry?.avatar?String(entry.avatar):undefined,
        time:String(entry?.timeStr||''),
        createAt:Number.isFinite(seconds)&&seconds>0?seconds*1000:undefined,
        likedCount:Number(entry?.likedCount)||0,
        like:Number(entry?.likedCount)||0
      }
    })
    cLog('info','兜底评论解析完成',JSON.stringify({rid,page,parsed:items.length,total:Number(payload?.data?.total)||0}))
    const total=Number(payload?.data?.total)||0
    const maxPage=Number(payload?.data?.maxPage)||0
    const hasMore=maxPage>0?page<maxPage:items.length>0
    return {items,total,nextCursor:hasMore?String(page+1):undefined}
  }
  // 始终注册：优先用插件自带实现，没有则走酷我接口兜底。
  implementations.tracks.comments=method(async(resource:any,cursor:any)=>{
    if(typeof plugin.getMusicComments==='function')return pluginComments(resource,cursor)
    cLog('info','插件未导出 getMusicComments，使用酷我接口兜底',JSON.stringify({providerId,pluginVersion:plugin.version}))
    return kuwoCommentsFallback(resource,cursor)
  })
  // 关键修复：context() 每次返回新对象，宿主 this.core 是 PluginCore 实例，
  // 二者不是同一引用。挂到 globalThis 共享表，宿主按 pluginId 读取。
  ;(core as any).__musicFreeImplementations=implementations
  ;(globalThis as any).__ceruMusicFreeImplementations ??= {}
  ;(globalThis as any).__ceruMusicFreeImplementations[core.plugin?.id||providerId]=implementations
  cLog('info','注册 __musicFreeImplementations',JSON.stringify({pluginId:core.plugin?.id,providerId,hasComments:!!implementations.tracks.comments}))
  if(typeof plugin.getTopLists==='function'){
    implementations.charts={list:method(async()=>{
      const groups=await plugin.getTopLists()
      if(!Array.isArray(groups))throw new Error('MusicFree 榜单返回格式不正确')
      const items=groups.flatMap(v=>Array.isArray(v.data)?v.data:[v])
      return {items:items.filter(v=>v?.id!=null).map(v=>({ref:ref('chart',v),title:title(v),capabilities:[],chart:{artworkUrl:String(v.artwork||''),updateFrequency:''}}))}
    })}
    if(typeof plugin.getTopListDetail==='function')implementations.charts.getTracks=method(async(resource:any,cursor:any)=>list(await plugin.getTopListDetail(resource.data?.musicfree,Number(cursor)||1),Number(cursor)||1))
  }
  const getSheet=plugin.getMusicSheetInfo
  const getAlbum=plugin.getAlbumInfo
  const flattenTags=(value:any):any[]=>{const out:any[]=[];const seen=new Set<string>();const visit=(node:any,depth:number)=>{if(depth>5||!node)return;if(Array.isArray(node)){node.forEach(v=>visit(v,depth+1));return}if(typeof node!=='object')return;const id=node.id??node.tagId??node.key;if(id!=null&&!seen.has(String(id))){seen.add(String(id));out.push(node)};['data','list','tags','categories','groups'].forEach(key=>{if(node[key])visit(node[key],depth+1)})};visit(value,0);return out}
  const unwrapList=(value:any):any[]=>{let current=value;for(let i=0;i<5;i++){if(Array.isArray(current))return current;if(!current||typeof current!=='object')return[];current=current.data??current.list??current.playlists??current.items}return[]}
  if(typeof plugin.getRecommendSheetTags==='function'&&typeof plugin.getRecommendSheetsByTag==='function'){
    implementations.playlists={
      categories:method(async()=>{
        const data=await plugin.getRecommendSheetTags()
        const tags=flattenTags(data)
        return {items:tags.map((v:any)=>({ref:ref('playlist-category',v),title:title(v),capabilities:[]}))}
      }),
      list:method(async(resource:any,cursor:any)=>{
        const value=await plugin.getRecommendSheetsByTag(resource.data?.musicfree,Number(cursor)||1)
        const data=unwrapList(value)
        if(!Array.isArray(data))throw new Error('MusicFree 推荐歌单返回格式不正确')
        return {items:data.filter(v=>v?.id!=null).map(v=>({ref:ref('playlist',v),title:title(v),capabilities:[],playlist:{artworkUrl:String(v.artwork||v.cover||v.pic||''),trackCount:Number(v.worksNum||v.musicList?.length)||0,author:String(v.artist||v.author||'')}})),nextCursor:value?.isEnd===false?String((Number(cursor)||1)+1):undefined}
      })
    }
  }
  const playlistSearchTypes=searchTypes.filter(type=>type==='album'||type==='sheet')
  if(typeof plugin.search==='function'&&playlistSearchTypes.length){
    implementations.playlists??={}
    implementations.playlists.search=method(async(request:any)=>{
      const query=String(request.query||'').trim(),page=Number(request.cursor)||1
      if(!query)return {items:[]}
      const items:any[]=[],seen=new Set<string>()
      let hasMore=false
      for(const type of playlistSearchTypes){
        const value=await plugin.search(query,page,type)
        const data=Array.isArray(value)?value:(Array.isArray(value?.data)?value.data:Array.isArray(value?.list)?value.list:[])
        if(value?.isEnd===false)hasMore=true
        for(const entry of data){
          if(!entry||entry.id==null)continue
          const key=`${type}:${entry.id}`
          if(seen.has(key))continue
          seen.add(key)
          const base=ref('playlist',entry)
          base.data={...(base.data as any||{}),mfSearchType:type}
          items.push({
            ref:base,
            title:title(entry),
            capabilities:[],
            playlist:{
              artworkUrl:String(entry.artwork||entry.cover||entry.pic||''),
              trackCount:Number(entry.worksNum||entry.musicList?.length||0)||0,
              author:String(entry.artist||entry.author||entry.narrator||'')
            }
          })
        }
      }
      return {items,nextCursor:hasMore?String(page+1):undefined}
    })
  }
  if(typeof getSheet==='function'||typeof getAlbum==='function'){
    implementations.playlists??={}
    implementations.playlists.get=method(async(resource:any,cursor:any)=>{
      const item=resource?.data?.musicfree,type=resource?.data?.mfSearchType
      const handler=type==='album'&&typeof getAlbum==='function'?getAlbum
        :(typeof getSheet==='function'?getSheet:getAlbum)
      if(typeof handler!=='function')throw new Error('该音源不支持读取专辑或歌单曲目')
      const raw=await handler(item,Number(cursor)||1)
      const base=list(raw,Number(cursor)||1)
      const sheetArt=raw?.sheetItem?.artwork||raw?.artwork||''
      return sheetArt
        ? {...base,playlist:{artworkUrl:String(sheetArt).replace(/^http:/i,'https:')}}
        : base
    })
  }
  if(typeof plugin.importMusicSheet==='function'&&manifest.contributes?.playlistImporters?.some((p:any)=>p.id==='mf-import')){
    core.playlistImporters.register('mf-import',{getTracks:method(async(input:any)=>{
      const sheet=await plugin.importMusicSheet(typeof input==='string'?input:input?.value||input?.url||'')
      const result=list(sheet)
      const name=Array.isArray(sheet)?'':String(sheet?.title??sheet?.name??'').trim()
      return {...result,...(name?{playlist:{name}}:{})}
    })})
  }
  core.providers.register(providerId,implementations)
}

