# 第三方插件元数据说明

本目录下的以下文件是 **MusicFree / CeruMusic 插件的「元数据索引」**，不是插件本体：

| 文件 | 内容 |
| --- | --- |
| `musicfree-manifests.json` | MusicFree v2 插件的清单快照，按内容哈希索引，字段含平台名、作者、版本号、说明、支持的音质、依赖、以及插件对外暴露的能力（`keys`）列表等。 |
| `musicfree-seed.json` | MusicFree 插件的**随包备用目录种子**：插件名、官方下载 URL、版本号（无源码）。 |
| `ceru3-seed.json` | 插件协议 v3 的插件清单种子：插件名、版本号、清单版本、分类、支持的音质、能力声明等（无源码）。 |
| `catalogManifests.ts` | v3 插件清单的 TypeScript 形式（内容同上，见文件顶部注释）。 |

## 关键声明

- **这些文件不含任何第三方插件源码。** 它们只有描述性字段（名称、作者、版本、能力、URL），不含任何可执行的插件实现代码。
- **运行时插件本体始终从公开仓库下载**，不随本仓库分发：
  - MusicFree 插件市场：https://github.com/hebijunge/musicfree-plugins
  - 其 CDN 镜像：https://hebijunge.github.io/musicfree-plugins/
  - 原始文件前缀：`https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/`
- 本仓库**不分发任何音乐文件或第三方音源插件**。

## 来源与归属

- 元数据来源：MusicFree 公开插件仓库 https://github.com/hebijunge/musicfree-plugins ，以及其中各插件作者提交的清单字段。
- 元数据中的 `author` 字段版权归**各位插件作者**所有；平台名与图标同理。
- 这些快照仅用于「让用户能搜到、看到插件的名称/作者/版本，并决定是否安装」这一索引目的，
  属于对公开目录信息的引用，不构成对插件作品的再分发或二次授权。
- 各插件作者对自己插件的源码与元数据保留全部权利；其许可条款以各自仓库为准。

## 若元数据有误

如果你发现快照中的某个条目有误（例如插件已改名、作者标注不对、版本过期、条目应当移除），
请提交 issue：https://github.com/zeroyong/CeruMusic-Mobile-Plus/issues
请在 issue 中说明文件名、条目键值与正确信息，我们会更新或删除对应条目。
