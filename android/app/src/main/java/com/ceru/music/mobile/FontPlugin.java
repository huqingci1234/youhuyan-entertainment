package com.ceru.music.mobile;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 自定义字体：用户通过系统文件选择器（SAF）选一次字体文件夹，App 拿到持久化的 tree Uri
 * 授权（无需 MANAGE_EXTERNAL_STORAGE）。listFonts 用 DocumentsContract 递归列出 .ttf/.otf，
 * id 是 document Uri 的 base64url 编码（既能反查 document Uri，又不暴露原始路径）；
 * importFont 按 id 用 ContentResolver.openInputStream 读字节，复制到私有 filesDir/fonts/<id>.<ext>，
 * bridge 只回传短 filePath（2.9.16 起按**文件内容真实格式**判定 .ttf/.otf 落盘，
 * 不再按原始文件名后缀，保证同源 URL 的 MIME 与磁盘文件名始终正确）；
 * 小文件前端用 Capacitor.convertFileSrc 生成同源 URL 后 new FontFace 注册——无网络环节、无 token、
 * 等价内置字体，是最稳的加载方式（见 44 号档案第六轮）。
 * 大文件（>=6MB）改走 readFontBytes：native 从 filesDir 直读字节回传，彻底绕开 WebViewLocalServer
 * （2.9.14 实证 fetch(convertFileSrc) 状态成功但字节损坏，FontFace.load 报 Invalid font data）。
 * 2.9.17 根因定位：WebView(Chromium/OTS) 拒收字体与体积、传输链路**都无关**，而是这些 TTF 的
 * **vhea 表版本号被写成非法的 0x00010001**（OTS 只接受 0x00010000 / 0x00011000），OTS 直接判定
 * 整个字体无效 → FontFace.load 抛 "Invalid font data in ArrayBuffer."。
 * 故 importFont 落盘前调用 normalizeSfnt()：原地把 vhea 版本改成 0x00010000 并重算 vhea 表校验和与
 * head.checkSumAdjustment，输出仍是**合法** TrueType；小字体（url 源）与大字体（ArrayBuffer 源）都受益。
 * 用 filesDir 而非 cacheDir：cacheDir 会被系统/「清理播放缓存」回收，导致重启后字体丢失。
 * 46 号档案的 bridge 修复仍保留：importFont/listFonts 的字节复制与递归扫描都在 executor 后台线程，
 * 只在 bridge 上回传一次短结果，避免占住 Capacitor 单条串行 bridge 饿死搜索/播放；
 * 启动不再自动 importFont（改为 main.ts restoreSettings 后尽早发起，见 44 号档案第八轮）。
 */
@CapacitorPlugin(name = "Fonts")
public class FontPlugin extends Plugin {
    private static final String PREFS = "ceru.font.folder";
    private static final String KEY_TREE = "tree";
    private static final int MAX_DEPTH = 16;
    private static final int MAX_ITEMS = 10000;
    /**
     * import 时嗅探真实格式所需读取的文件头字节数：sfnt 表目录为 12 + 16*numTables 字节，
     * numTables 上限 200 → 最大 3212 字节，取 4096 足够覆盖「CFF 」表标签的定位。
     */
    private static final int FONT_HEADER_PROBE = 4096;

    /**
     * OTS（Chromium / Android WebView 的字体解析器）只接受这两个 vhea（垂直排版度量）表版本号。
     * 部分中文 TTF（实测「琉璃楷书.ttf」0x00010001、「贺新春 灵蛇楷.ttf」0x00010001）把版本写成
     * 0x00010001，OTS 判定「Unsupported table version」→ **整个字体**被当成无效数据丢弃，
     * 前端报 "Invalid font data in ArrayBuffer."。与字体大小、glyf 表大小、cmap 子表格式均无关。
     */
    private static final int VHEA_VERSION_STANDARD = 0x00010000;
    private static final int VHEA_VERSION_APPLE = 0x00011000;

    /** 整文件字节上限（用于规范化时一次性读入；实测最大字体 28.5MB，留足余量）。 */
    private static final long MAX_FONT_BYTES = 96L * 1024 * 1024;

    // 文件复制/递归扫描都丢后台线程，避免占住 Capacitor 单条串行 bridge
    // 饿死搜索/播放依赖的 SecureHttp.request（见 46 号档案）。
    private final ExecutorService executor = Executors.newCachedThreadPool();

    private static android.content.Context app;

    /** 字体二进制放在 filesDir：不受系统清缓存 / 「清理播放缓存」影响，重启后仍在。 */
    static File cacheFontDir() {
        // app 在 load() 里赋值（registerPlugin 时完成）；为 /font 静态调用兜底，避免 NPE 只有一句抽象错误。
        Context ctx = app;
        if (ctx == null) throw new IllegalStateException("FontPlugin 尚未初始化（app 为 null）");
        return new File(ctx.getFilesDir(), "fonts");
    }

    @Override
    public void load() {
        super.load();
        app = getContext().getApplicationContext();
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String savedTree(Context context) {
        return prefs(context).getString(KEY_TREE, "");
    }

    /** id 与 document Uri 的双向映射：base64url(url-safe, 无 padding)，可直接当缓存文件名。 */
    private static String encodeId(String uri) {
        return android.util.Base64.encodeToString(
                uri.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                android.util.Base64.URL_SAFE | android.util.Base64.NO_WRAP | android.util.Base64.NO_PADDING);
    }

    private static String decodeId(String id) {
        try {
            return new String(android.util.Base64.decode(id,
                    android.util.Base64.URL_SAFE | android.util.Base64.NO_WRAP | android.util.Base64.NO_PADDING),
                    java.nio.charset.StandardCharsets.UTF_8);
        } catch (Throwable error) {
            return "";
        }
    }

    /** id 严格白名单：只接受 base64url 字符，拒 /、\、.. 及路径分隔符，杜绝路径穿越。 */
    private static boolean validId(String id) {
        if (id == null || id.isEmpty()) return false;
        for (int i = 0; i < id.length(); i++) {
            char c = id.charAt(i);
            if (!((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')
                    || (c >= '0' && c <= '9') || c == '-' || c == '_')) return false;
        }
        return true;
    }

    private static boolean isFontFile(String name) {
        int dot = name.lastIndexOf('.');
        if (dot <= 0) return false;
        String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        return ext.equals("ttf") || ext.equals("otf");
    }

    /** 仅诊断用：从 document Uri 取显示名，失败回退为空串，绝不抛异常影响导入。 */
    private static String nameOf(Context context, Uri uri) {
        try (Cursor c = context.getContentResolver().query(uri,
                new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String value = c.getString(0);
                return value == null ? "" : value;
            }
        } catch (Throwable ignored) { }
        String last = uri.getLastPathSegment();
        return last == null ? "" : last;
    }

    /**
     * 由 documentId 拼出用户熟悉的完整绝对路径，方便右侧展示核对：
     * "primary:Download/fonts/楷体.ttf" → "/storage/emulated/0/Download/fonts/楷体.ttf"；
     * 其它卷（SD 卡）"1234-5678:x/y.ttf" → "/storage/1234-5678/x/y.ttf"；
     * "raw:/storage/..." 本身就是绝对路径，直接用。仅展示用，不用于读文件。
     */
    private static String readablePath(Uri uri) {
        try {
            String docId = DocumentsContract.getDocumentId(uri);
            if (docId.startsWith("raw:")) {
                String rawPath = docId.substring(4);
                return rawPath.isEmpty() ? "" : rawPath;
            }
            int colon = docId.indexOf(':');
            String root = colon >= 0 ? docId.substring(0, colon) : "";
            String rel = colon >= 0 ? docId.substring(colon + 1) : docId;
            rel = rel.replace(':', '/');
            while (rel.startsWith("/")) rel = rel.substring(1);
            if (rel.isEmpty()) throw new Exception("empty path");
            // primary 卷 = 内部存储根，拼成用户熟悉的 /storage/emulated/0/...。
            if ("primary".equalsIgnoreCase(root)) return "/storage/emulated/0/" + rel;
            // 其它卷用卷名作根，仍是 /storage/<卷名>/... 的绝对路径形态。
            if (!root.isEmpty()) return "/storage/" + root + "/" + rel;
            return rel;
        } catch (Exception ignored) {
            return uri.getLastPathSegment() == null ? "" : uri.getLastPathSegment();
        }
    }

    static String folderLabel(Context context, Uri tree) {
        try {
            String docId = DocumentsContract.getTreeDocumentId(tree);
            if ("com.android.externalstorage.documents".equals(tree.getAuthority())) {
                String[] parts = docId.split(":", 2);
                return (parts[0].equals("primary") ? "内部存储" : "存储卷 " + parts[0])
                        + (parts.length > 1 && !parts[1].isEmpty() ? " / " + parts[1].replace("/", " / ") : "");
            }
            try (Cursor c = context.getContentResolver().query(
                    DocumentsContract.buildDocumentUriUsingTree(tree, docId),
                    new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME },
                    null, null, null)) {
                if (c != null && c.moveToFirst()) return c.getString(0);
            }
        } catch (Exception ignored) { }
        return "已选择的文件夹";
    }

    private static boolean hasGrant(Context context, Uri tree) {
        for (android.content.UriPermission permission : context.getContentResolver().getPersistedUriPermissions()) {
            if (permission.getUri().equals(tree) && permission.isReadPermission()) return true;
        }
        return false;
    }

    /** 让用户在系统文件管理器里选一次字体文件夹；照抄 MusicFoldersPlugin.pick/folderPicked。 */
    @PluginMethod
    public void pickFontFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        String previous = savedTree(getContext());
        if (Build.VERSION.SDK_INT >= 26 && !previous.isEmpty()) {
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(previous));
        }
        startActivityForResult(call, intent, "fontFolderPicked");
    }

    @ActivityCallback
    private void fontFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }
        Uri uri = data.getData();
        try {
            if (!"content".equals(uri.getScheme())) throw new Exception("请选择系统文件管理器中的文件夹");
            // getTreeDocumentId 是 API 21；不用 isTreeUri（API 24 会在 Android 6 崩溃），与 MusicFoldersPlugin 一致。
            DocumentsContract.getTreeDocumentId(uri);
            int flags = data.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION;
            if ((flags & Intent.FLAG_GRANT_READ_URI_PERMISSION) == 0) throw new Exception("该文件夹没有所需的读取授权");
            getContext().getContentResolver().takePersistableUriPermission(uri, flags);
            prefs(getContext()).edit().putString(KEY_TREE, uri.toString()).commit();
            JSObject selected = new JSObject();
            selected.put("cancelled", false);
            selected.put("uri", uri.toString());
            selected.put("label", folderLabel(getContext(), uri));
            call.resolve(selected);
        } catch (Exception error) {
            call.reject(error.getMessage());
        }
    }

    /** 是否已有可用的 SAF 字体文件夹授权，供前端判断是否需要提示重选。 */
    @PluginMethod
    public void hasFontFolder(PluginCall call) {
        String raw = savedTree(getContext());
        boolean ok = false;
        if (!raw.isEmpty()) {
            try {
                ok = hasGrant(getContext(), Uri.parse(raw));
            } catch (Exception ignored) { }
        }
        JSObject result = new JSObject();
        result.put("available", ok);
        call.resolve(result);
    }

    /** 递归列出授权文件夹下的 .ttf/.otf（16 层 / 10000 项上限，同 MusicFoldersPlugin.appendFolder）。 */
    private static void appendFonts(Context context, Uri tree, JSArray fonts,
                                    List<String> seen, int[] visited, int depth, String documentId) throws Exception {
        if (depth > MAX_DEPTH || visited[0] >= MAX_ITEMS)
            throw new Exception("文件夹扫描达到 10000 项或 16 层上限，请选择更具体的字体文件夹");
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, documentId);
        List<String> directories = new ArrayList<>();
        try (Cursor c = context.getContentResolver().query(children, new String[] {
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE }, null, null, null)) {
            if (c == null) throw new Exception("无法读取文件夹：" + folderLabel(context, tree));
            while (c.moveToNext()) {
                if (++visited[0] > MAX_ITEMS) throw new Exception("文件夹扫描达到 10000 项上限，请选择更具体的字体文件夹");
                String id = c.getString(0), name = c.getString(1), type = c.getString(2);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(type)) {
                    directories.add(id);
                    continue;
                }
                if (name == null || !isFontFile(name)) continue;
                Uri uri = DocumentsContract.buildDocumentUriUsingTree(tree, id);
                if (!seen.add(uri.toString())) continue;
                JSObject item = new JSObject();
                item.put("id", encodeId(uri.toString()));
                int dot = name.lastIndexOf('.');
                item.put("name", name.substring(0, dot));
                // SAF 下拿不到真实磁盘路径；展示相对授权文件夹的层级路径（父文件夹/文件名）。
                item.put("path", readablePath(uri));
                fonts.put(item);
            }
        }
        for (String id : directories)
            if (seen.add("dir:" + tree.getAuthority() + ":" + id))
                appendFonts(context, tree, fonts, seen, visited, depth + 1, id);
    }

    @PluginMethod
    public void listFonts(PluginCall call) {
        Context context = getContext();
        String raw = savedTree(context);
        if (raw.isEmpty()) {
            JSArray empty = new JSArray();
            JSObject response = new JSObject();
            response.put("fonts", empty);
            response.put("message", "尚未选择字体文件夹，请先点「选择字体文件夹」授权");
            call.resolve(response);
            return;
        }
        // 递归扫描丢后台线程，避免在 bridge 上卡住搜索/播放的 SecureHttp 请求。
        executor.execute(() -> {
            JSArray fonts = new JSArray();
            JSObject response = new JSObject();
            try {
                Uri tree = Uri.parse(raw);
                if (!hasGrant(context, tree)) throw new Exception("字体文件夹授权已失效，请重新选择");
                appendFonts(context, tree, fonts, new ArrayList<>(), new int[] { 0 }, 0,
                        DocumentsContract.getTreeDocumentId(tree));
                String message = fonts.length() == 0 ? "所选文件夹里没有 TTF/OTF 字体文件" : "";
                response.put("fonts", fonts);
                response.put("message", message);
            } catch (Exception error) {
                response.put("fonts", fonts);
                response.put("message", error.getMessage());
            }
            call.resolve(response);
        });
    }

    /** 按 id 反查 document Uri，用 ContentResolver 读字节复制到私有目录，供 /font 路由读取。 */
    @PluginMethod
    public void importFont(PluginCall call) {
        String id = call.getString("id", "");
        if (!validId(id)) {
            call.reject("invalid font id");
            return;
        }
        String uriString = decodeId(id);
        if (!uriString.startsWith("content://")) {
            call.reject("invalid font uri");
            return;
        }
        Uri uri = Uri.parse(uriString);
        Context context = getContext();
        // 文件复制丢后台线程；call.resolve/reject 由 Capacitor post 回 bridge，单次调用只触发一次。
        executor.execute(() -> {
            File dir = cacheFontDir();
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            String fontName = nameOf(context, uri);
            try (InputStream in = context.getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IOException("无法打开字体文件，授权可能已失效");
                // 2.9.16 修复：落盘扩展名按**文件内容真实格式**判定，不再按原始文件名后缀。
                // 原名「琉璃楷书.ttf」实为 OTF/CFF 时，旧代码写成 <id>.ttf →
                //   1) importFont 回传 fontMime=font/ttf（小文件 convertFileSrc 同源 URL 也被
                //      WebViewLocalServer 猜成 font/ttf）→ 部分 OTF/可变字体报 "A network error occurred."；
                //   2) 与 FontPlugin.fontFile()（先试 .ttf 再试 .otf）的查找顺序语义相反，
                //      出现「回传 .otf、磁盘却是 .ttf」的假不一致。
                // 现在统一：先读文件头做 sfnt 表目录嗅探（detectCff），再按真实格式落盘 .ttf/.otf，
                // 并回传 fontExt/isCFF，让前端日志里落盘名、MIME、真实格式三者始终一致。
                // 2.9.17：整个文件一次性读入内存 → 规范化 sfnt → 落盘。
                // 之所以整读：① 规范化需要按表偏移随机改写字节；② 探测表目录只用到文件头，
                // 但把整文件读进来后就不再有「头段/尾段拼回错位」的风险。
                // 实测最大字体 28.5MB，一次性读入内存可接受（executor 后台线程，不占 bridge）。
                byte[] raw;
                try (ByteArrayOutputStream buffered = new ByteArrayOutputStream(64 * 1024)) {
                    byte[] buffer = new byte[128 * 1024];
                    int read;
                    while ((read = in.read(buffer)) > 0) {
                        if (buffered.size() + read > MAX_FONT_BYTES) {
                            throw new IOException("字体文件超过 " + (MAX_FONT_BYTES >> 20) + "MB 上限，无法导入");
                        }
                        buffered.write(buffer, 0, read);
                    }
                    raw = buffered.toByteArray();
                }
                // 表目录嗅探只需文件头，用 raw 的前 FONT_HEADER_PROBE 字节即可。
                int headerLen = Math.min(raw.length, FONT_HEADER_PROBE);
                boolean isCff = detectCff(raw, headerLen);
                String ext = isCff ? ".otf" : ".ttf";
                String mime = isCff ? "font/otf" : "font/ttf";
                File target = new File(dir, id + ext);
                // 删掉同 id 另一种扩展名的残留（旧版本按原名落盘，或历史导入），
                // 避免 fontFile(id) 优先命中 .ttf 读到过期文件。
                File stale = new File(dir, id + (isCff ? ".ttf" : ".otf"));
                // 只把字节流复制到私有目录，bridge 仅回传短 filePath：不在 native 生成巨大 base64
                // data URL，避免大字体编码/传输卡顿（2.9.12 真机反馈「预览非常慢」根因）。
                // 前端用 Capacitor.convertFileSrc 生成同源 URL，与内置字体等价，无网络/token/CORS。
                // 先删旧扩展名残留再写新文件：fontFile(id) 优先命中 .ttf，若残留 .ttf 存在
                // 会读到旧版本按原名落盘的文件（内容/扩展名不一致）。
                if (stale.exists() && !stale.delete()) {
                    android.util.Log.w("FontPlugin", "旧扩展名字体文件未能删除: " + stale.getName());
                }
                // 2.9.17：落盘前规范化 sfnt（修非法 vhea 版本号），保证 WebView 的 OTS 能解析。
                // 小字体走 url(convertFileSrc) 源同样受益（WebView 直接解码同一文件）。
                Normalized normalized = normalizeSfnt(raw);
                byte[] payload = normalized.data == null ? raw : normalized.data;
                long size = payload.length;
                try (OutputStream out = new FileOutputStream(target)) {
                    out.write(payload);
                }
                android.util.Log.i("FontPlugin", "字体字节已复制: " + size + " bytes, mime=" + mime
                        + " ext=" + ext + " isCFF=" + isCff + " name=" + fontName
                        + (normalized.fixed
                        ? " [sfnt已规范化 vhea 0x" + Integer.toHexString(normalized.vheaVersionBefore)
                        + " -> 0x" + Integer.toHexString(normalized.vheaVersionAfter) + "]"
                        : " [sfnt无需规范化]"));
                JSObject result = new JSObject();
                result.put("id", id);
                result.put("ok", true);
                result.put("filePath", target.getAbsolutePath());
                // 诊断字段：让前端日志能区分是哪种字体（名字/扩展名/字节数/MIME）。
                result.put("fontName", fontName);
                result.put("fontSize", size);
                result.put("fontMime", mime);
                result.put("fontExt", ext);
                result.put("isCFF", isCff);
                // 2.9.17：sfnt 规范化诊断字段（vhea 版本号非法是 WebView 拒收字体的已知根因）。
                result.put("sfntNormalized", normalized.fixed);
                result.put("vheaVersionBefore", normalized.vheaVersionBefore);
                result.put("vheaVersionAfter", normalized.vheaVersionAfter);
                call.resolve(result);
            } catch (Exception error) {
                call.reject("字体导入失败：无法从授权文件夹读取或写入 filesDir（请重新选择字体文件夹）："
                        + error.getMessage());
            }
        });
    }

    /**
     * 大字体直读（2.9.14 修复）：从已落盘的 filesDir 字体直接读字节回传，彻底绕开 WebViewLocalServer。
     *
     * 为什么不再走 fetch(convertFileSrc)：2.9.14 真机实证 15.47MB 字体 fetch 状态 200、耗时 516ms，
     * 但 FontFace.load 报 "Invalid font data in ArrayBuffer"——WebViewLocalServer 用 FileInputStream
     * 流式响应超大文件时字节损坏/截断，fetch 拿到的不是完整有效字体。小文件走 url 源由 WebView 直接
     * 解码不受影响。故大文件 (>=6MB) 由前端直接调本方法，不经 convertFileSrc / WebViewLocalServer。
     *
     * 传输格式：Capacitor 6 的 bridge 回传走 JSONObject.toString()，byte[] 会被序列化成 "[B@..."，
     * 无法直传 Uint8Array/ArrayBuffer（官方 CapacitorHttp 的 arraybuffer 也用 base64 回传）。因此仍用
     * base64（JSON 上最紧凑的二进制编码，膨胀 1.33x）。2.9.12 卡顿的根因是「每次都把巨大 data URL
     * 内嵌进 FontFace」；本方案只在 native 直读这一条路用 base64，已规避该根因。
     *
     * 走 executor 后台线程、bridge 只回一次结果，不破坏 46 号档案队头阻塞约束；id 严格白名单防穿越。
     * 回传诊断字段供前端做字节校验：size（native 实际读到的字节数）、expectedSize（调用方传入的
     * Filesystem.stat sizeBytes）、magic（文件头 4 字节 hex）、isTruncated（size != expectedSize）、
     * fontMime（font/ttf|font/otf）、fontExt（.ttf|.otf）、isCFF（是否含 CFF 表）。
     */
    @PluginMethod
    public void readFontBytes(PluginCall call) {
        String id = call.getString("id", "");
        if (!validId(id)) {
            call.reject("invalid font id");
            return;
        }
        // 前端 Filesystem.stat 得到的期望字节数，native 回传后逐字节比对是否一致。
        int expectedSize = call.getInt("expectedSize", -1);
        executor.execute(() -> {
            File file = fontFile(id);
            if (file == null || !file.exists()) {
                call.reject("字体文件不存在，请重新导入");
                return;
            }
            byte[] bytes;
            try (InputStream in = new FileInputStream(file)) {
                // 分块读避免一次性巨大分配；仅给一个温和的初始容量减少扩容拷贝次数。
                ByteArrayOutputStream buffered = new ByteArrayOutputStream(64 * 1024);
                byte[] buffer = new byte[128 * 1024];
                int read;
                while ((read = in.read(buffer)) > 0) buffered.write(buffer, 0, read);
                bytes = buffered.toByteArray();
            } catch (Exception error) {
                call.reject("读取字体字节失败：" + error.getMessage());
                return;
            }
            try {
                String base64 = android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP);
                int size = bytes.length;
                // 文件头魔数：TTF=0x00010000 / 'true'，OTF='OTTO'，TTC='ttcf'，小写 'typ1'。
                String magic = fontMagic(bytes);
                // 检测是否为 CFF/OTF：解析 sfnt 表目录，查找 'CFF ' 表标签。
                boolean isCff = detectCff(bytes);
                String fontMime = isCff ? "font/otf" : "font/ttf";
                String fontExt = isCff ? ".otf" : ".ttf";
                JSObject result = new JSObject();
                result.put("ok", true);
                result.put("base64", base64);
                result.put("size", size);
                result.put("expectedSize", expectedSize);
                result.put("magic", magic);
                result.put("isTruncated", expectedSize > 0 && size != expectedSize);
                result.put("fontMime", fontMime);
                result.put("fontExt", fontExt);
                result.put("isCFF", isCff);
                // 2.9.17：sfnt 规范化诊断——落盘文件里的 vhea 版本号（应为 0x00010000）。
                // 若这里仍是 0x10001，说明该字体的 vhea 表版本非法、OTS 会拒收整个字体。
                int vheaVersion = inspectVheaVersion(bytes);
                boolean vheaBad = vheaVersion != VHEA_VERSION_STANDARD && vheaVersion != VHEA_VERSION_APPLE;
                result.put("sfntNormalized", !vheaBad);
                result.put("vheaVersionBefore", vheaVersion);
                result.put("vheaVersionAfter", vheaBad ? VHEA_VERSION_STANDARD : vheaVersion);
                android.util.Log.i("FontPlugin", "readFontBytes: id=" + id + " size=" + size + " magic=" + magic + " mime=" + fontMime + " ext=" + fontExt + " isCFF=" + isCff
                        + " vheaVersion=0x" + Integer.toHexString(vheaVersion)
                        + (vheaBad ? " (非法! native 落盘时应已修正)" : ""));
                call.resolve(result);
            } catch (Exception error) {
                call.reject("字体字节编码失败：" + error.getMessage());
            }
        });
    }

    /**
     * 检测字体是否为 CFF/OTF 格式：解析 sfnt 表目录，查找 'CFF '（或 CFF2）表标签。
     * TTF 含 'glyf' 表，OTF/CFF 含 'CFF ' 表。magic 0x00010000 两者通用，无法仅靠魔数区分。
     * 'OTTO' 魔数本身就是 CFF 版 OpenType，直接判定为 true。
     *
     * @param bytes  字节缓冲（可只含文件头）
     * @param length 有效字节数（bytes.length 可能大于实际有效长度）
     */
    private static boolean detectCff(byte[] bytes, int length) {
        if (bytes == null || length < 12) return false;
        try {
            int size = Math.min(length, bytes.length);
            // 'OTTO' 魔数 = CFF 版 OpenType。
            if (size >= 4 && (char) bytes[0] == 'O' && (char) bytes[1] == 'T'
                    && (char) bytes[2] == 'T' && (char) bytes[3] == 'O') {
                return true;
            }
            // sfnt 头：version(4) + numTables(2) + searchRange(2) + entrySelector(2) + rangeShift(2) = 12 字节
            int numTables = ((bytes[4] & 0xFF) << 8) | (bytes[5] & 0xFF);
            if (numTables <= 0 || numTables > 200) return false; // 防御异常值
            int offset = 12;
            for (int i = 0; i < numTables; i++) {
                if (offset + 16 > size) break;
                // 表记录：tag(4) + checksum(4) + offset(4) + length(4)
                char c0 = (char) bytes[offset];
                char c1 = (char) bytes[offset + 1];
                char c2 = (char) bytes[offset + 2];
                char c3 = (char) bytes[offset + 3];
                String tag = "" + c0 + c1 + c2 + c3;
                // 'CFF ' = 传统 CFF，'CFF2' = 可变字体 CFF2，均属 OTF/CFF 家族。
                if ("CFF ".equals(tag) || "CFF2".equals(tag)) return true;
                offset += 16;
            }
        } catch (Throwable ignored) {
        }
        return false;
    }

    /** 便捷重载：整块字节（readFontBytes 用）。 */
    private static boolean detectCff(byte[] bytes) {
        return detectCff(bytes, bytes == null ? 0 : bytes.length);
    }

    // ------------------------------------------------------------------
    // sfnt 规范化：修掉 WebView（Chromium/OTS）拒绝的非法 vhea 表版本号
    // ------------------------------------------------------------------

    /** 规范化结果：data 是（可能）修正后的字节，fixed 表示是否改动过。 */
    private static final class Normalized {
        final byte[] data;
        final boolean fixed;
        final int vheaVersionBefore;
        final int vheaVersionAfter;

        Normalized(byte[] data, boolean fixed, int before, int after) {
            this.data = data;
            this.fixed = fixed;
            this.vheaVersionBefore = before;
            this.vheaVersionAfter = after;
        }
    }

    private static int readU16(byte[] data, int offset) {
        return ((data[offset] & 0xFF) << 8) | (data[offset + 1] & 0xFF);
    }

    private static int readU32(byte[] data, int offset) {
        return ((data[offset] & 0xFF) << 24) | ((data[offset + 1] & 0xFF) << 16)
                | ((data[offset + 2] & 0xFF) << 8) | (data[offset + 3] & 0xFF);
    }

    private static void writeU32(byte[] data, int offset, int value) {
        data[offset] = (byte) ((value >>> 24) & 0xFF);
        data[offset + 1] = (byte) ((value >>> 16) & 0xFF);
        data[offset + 2] = (byte) ((value >>> 8) & 0xFF);
        data[offset + 3] = (byte) (value & 0xFF);
    }

    /** sfnt 表校验和：按 4 字节大端求和，尾部不足 4 字节补 0。 */
    private static int tableChecksum(byte[] data, int offset, int length) {
        long sum = 0;
        int end = offset + length;
        int index = offset;
        while (index + 4 <= end) {
            sum += readU32(data, index) & 0xFFFFFFFFL;
            index += 4;
        }
        if (index < end) {
            sum += tailWord(data, index, end) & 0xFFFFFFFFL;
        }
        return (int) (sum & 0xFFFFFFFFL);
    }

    /** 整个文件的校验和（head.checkSumAdjustment 需要），文件尾不足 4 字节补 0。 */
    private static int fileChecksum(byte[] data) {
        long sum = 0;
        int index = 0;
        int length = data.length;
        while (index + 4 <= length) {
            sum += readU32(data, index) & 0xFFFFFFFFL;
            index += 4;
        }
        if (index < length) {
            sum += tailWord(data, index, length) & 0xFFFFFFFFL;
        }
        return (int) (sum & 0xFFFFFFFFL);
    }

    /** 不足 4 字节的尾巴按大端补零凑成一个 32 位字（与 sfnt 规范的补零规则一致）。 */
    private static int tailWord(byte[] data, int index, int end) {
        int word = 0;
        for (int i = 0; i < 4; i++) {
            int value = (index + i < end) ? (data[index + i] & 0xFF) : 0;
            word = (word << 8) | value;
        }
        return word;
    }

    /** sfnt 表目录里 vhea / head 两张表的定位结果。 */
    private static final class TableRef {
        int vheaDir = -1;
        int vheaOffset = -1;
        int vheaLength = 0;
        int headOffset = -1;
    }

    /**
     * 解析 sfnt 表目录，定位 vhea / head 表。返回 null 表示不是可处理的 TrueType sfnt。
     */
    private static TableRef readTableRefs(byte[] data) {
        if (data == null || data.length < 12) return null;
        int version = readU32(data, 0);
        // 只处理 TrueType 轮廓（sfntVersion 0x00010000 / 'true'）；OTF(CFF) 等交给 OTS 自己判定。
        if (version != 0x00010000 && version != 0x74727565) return null;
        int numTables = readU16(data, 4);
        if (numTables <= 0 || numTables > 200) return null;
        TableRef refs = new TableRef();
        for (int i = 0; i < numTables; i++) {
            int entry = 12 + i * 16;
            if (entry + 16 > data.length) break;
            String tag = "" + (char) (data[entry] & 0xFF) + (char) (data[entry + 1] & 0xFF)
                    + (char) (data[entry + 2] & 0xFF) + (char) (data[entry + 3] & 0xFF);
            if ("vhea".equals(tag)) {
                refs.vheaDir = entry;
                refs.vheaOffset = readU32(data, entry + 8);
                refs.vheaLength = readU32(data, entry + 12);
            } else if ("head".equals(tag)) {
                refs.headOffset = readU32(data, entry + 8);
            }
        }
        if (refs.vheaOffset < 0 || refs.vheaOffset + 4 > data.length) return null;
        return refs;
    }

    /** 只读取 vhea 表版本号（不修改任何字节）；无 vhea 表或非 sfnt 时返回 -1。 */
    private static int inspectVheaVersion(byte[] data) {
        TableRef refs = readTableRefs(data);
        if (refs == null) return -1;
        return readU32(data, refs.vheaOffset);
    }

    /**
     * 规范化 sfnt 字体：把 OTS 不接受的 vhea 表版本号改成标准的 0x00010000。
     *
     * <p>背景（2.9.17 真机定位）：Android WebView / Chromium 用 OTS 解析字体，
     * OTS 只接受 vhea 版本 0x00010000 与 0x00011000。实测「琉璃楷书.ttf」与「贺新春 灵蛇楷.ttf」
     * 的 vhea 版本被写成 <b>0x00010001</b>，OTS 报
     * <code>OTS parsing error: vhea: Unsupported table version: 0x10001</code>，
     * <b>整个字体</b>被判为无效数据 → 前端 <code>FontFace.load()</code> 抛
     * <code>SyntaxError: Invalid font data in ArrayBuffer.</code>。
     * 与字体体积（12.75MB 失败 / 28.5MB 成功）、glyf 大小、cmap 子表格式<b>都无关</b>。
     *
     * <p>修法：原地改 4 字节版本号（文件长度不变）→ 同步重算 vhea 表校验和与
     * head.checkSumAdjustment（整文件校验和，head 的 adjustment 字段先按 0 计），
     * 保证输出是**合法** TrueType，不只是「恰好能过 OTS」。
     *
     * <p>只改 vhea 表，其它表字节一律不动；已经是合法版本号的字体原样返回。
     */
    private static Normalized normalizeSfnt(byte[] source) {
        if (source == null || source.length < 12) {
            return new Normalized(source, false, -1, -1);
        }
        TableRef refs = readTableRefs(source);
        if (refs == null) {
            return new Normalized(source, false, -1, -1);
        }
        int vheaVersion = readU32(source, refs.vheaOffset);
        if (vheaVersion == VHEA_VERSION_STANDARD || vheaVersion == VHEA_VERSION_APPLE) {
            return new Normalized(source, false, vheaVersion, vheaVersion);
        }

        byte[] data = source.clone();
        writeU32(data, refs.vheaOffset, VHEA_VERSION_STANDARD);
        // 重算 vhea 表校验和（表目录里那份）。
        if (refs.vheaDir >= 0 && refs.vheaLength > 0 && refs.vheaOffset + refs.vheaLength <= data.length) {
            writeU32(data, refs.vheaDir + 4, tableChecksum(data, refs.vheaOffset, refs.vheaLength));
        }
        // 重算 head.checkSumAdjustment：先把该字段按 0 计入整文件校验和，再取补。
        if (refs.headOffset >= 0 && refs.headOffset + 12 <= data.length) {
            writeU32(data, refs.headOffset + 8, 0);
            int adjustment = (int) ((0xB1B0AFBAL - (fileChecksum(data) & 0xFFFFFFFFL)) & 0xFFFFFFFFL);
            writeU32(data, refs.headOffset + 8, adjustment);
        }
        return new Normalized(data, true, vheaVersion, VHEA_VERSION_STANDARD);
    }

    /** 取文件头 4 字节的可读 hex + ASCII（不足 4 字节原样返回），供前端识别 TTF/OTF/TTC 魔数。 */
    private static String fontMagic(byte[] bytes) {
        if (bytes == null || bytes.length < 4) return bytes == null ? "(无字节)" : "(字节不足4)";
        int a = bytes[0] & 0xFF, b = bytes[1] & 0xFF, c = bytes[2] & 0xFF, d = bytes[3] & 0xFF;
        String hex = String.format(Locale.ROOT, "0x%02X%02X%02X%02X", a, b, c, d);
        StringBuilder ascii = new StringBuilder();
        for (byte value : new byte[] { bytes[0], bytes[1], bytes[2], bytes[3] }) {
            ascii.append(value >= 0x20 && value <= 0x7E ? (char) value : '.');
        }
        return hex + " ('" + ascii + "')";
    }

    /** AudioCacheServer.serveFont 用它定位私有目录里的字体；id 做严格白名单。 */
    static File fontFile(String id) {
        if (!validId(id)) return null;
        File ttf = new File(cacheFontDir(), id + ".ttf");
        if (ttf.exists()) return ttf;
        return new File(cacheFontDir(), id + ".otf");
    }
}
