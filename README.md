# SiteCraft

个人网页定制扩展，使用 Chrome Manifest V3。没有适配模块时，构建产物不包含网站注入规则。

## 本地安装

1. 使用 Node.js 22.14+，在项目根目录执行 `npm ci` 和 `npm run build`。已有最新的 `dist` 时可跳过。
2. 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择本项目的 `dist` 目录。
3. 点击工具栏中的 SiteCraft 查看当前网站，点击「管理全部功能」打开管理页。

新增或修改模块并构建成功后，在 SiteCraft 弹窗或管理页顶部点击「重新加载扩展」（↻）。开关设置会保留，已打开的目标网页需手动刷新才能使用新脚本。

开发时可用 `npm run dev` 监听文件变化并生成构建产物。发布前运行 `npm run build`，其中包含类型检查。

## Netflix

在 Netflix 播放页，SiteCraft 会在播放器显示跳过按钮时进行操作。点击管理页或弹窗中功能开关旁的调节图标，可分别设置跳过片头、片尾进入下一集、跳过前情回顾，以及跳过前等待的时间（立即、2 秒、5 秒）。默认立即跳过片头和片尾，保留前情回顾。

仅在片尾出现下一集按钮时进入下一集，不会点击常驻播放控件或推荐影片。关闭片尾跳过后，Netflix 自身的自动连播设置仍然有效。等待期间如果按钮消失，扩展不会再点击。

## 抖音

三项功能默认开启。前两项支持 `www.douyin.com` 和 `douyin.com`。

- **阻止唤起客户端** 会拦截抖音相关的客户端协议，包括手动点击的同类链接。需要主动打开客户端时可临时关闭。
- **自动打开声音** 优先处理可见面积最大的播放中视频。若 Chrome 限制有声自动播放，会先保持静音播放，在页面点击或按键后重试。原音量为零时使用 50%。同一视频手动静音后不反复开启。关闭功能后停止自动调整，保留当前音量。
- **卡顿换源** 仅用于 `https://www.douyin.com/` 和 `/recommend` 的前台推荐视频。弹窗显示当前源域名和从当前进度起的连续缓冲时长，可点「立即尝试换源」。调节图标内可分别关闭自动换源和临时详情页。关闭自动换源后仍可手动操作。暂停时只允许手动换源，成功或回滚后保持暂停。

### 卡顿换源的工作方式

在弹窗或管理页展开「卡顿换源」设置，打开「卡顿时自动换源」即可调整触发条件。默认满足任一条件就尝试换源，也可只启用其中一种。

- **连续停顿**：视频因缺少数据几乎不再前进。停顿时长可选 2–20 秒，默认 5 秒。
- **反复缓冲**：观察期内至少 30% 的采样点缺少数据，且实际播放进度低于按当前倍速计算的预期进度比例。观察期可选 5–30 秒，默认 12 秒。进度比例默认 42%，调高后更容易触发。

每半秒检查一次播放状态。修改设置后立即按新条件重新计时，不影响手动换源。每页记住最近 150 条尝试过的作品，不重复自动尝试。

对普通 HTTPS 点播，优先使用播放器提供的不同域名地址，优先级最高的是 zjcdn.com。对抖音 xgplayer 的 DASH（Blob）点播，核对当前作品和播放器后，先验证播放器提供的 MP4 备用地址，再通过播放器自身切换播放方式。连续滑动时，部分点播通过 MediaStream 输出。扩展会核对播放器、作品编号、点播标记和时长，用播放器的真实进度与缓冲量判断卡顿，并通过播放器自身切回 MP4。MP4 可能仍由同一 CDN 提供，切换后画质和可选清晰度可能变化。

普通视频缺少优选地址或 DASH 播放器没有提供 MP4 地址时，默认允许临时打开同一作品的后台静音详情页，查找约 11 秒后关闭。关闭「允许临时打开详情页」不会关闭自动检测或手动换源，两者都只使用推荐页自身的地址。**可能产生观看记录、浏览历史和额外流量。** 用户接手、固定或跳转到其他网页的标签页会保留。仅为读写这些抖音标签页的相关信息声明 `https://www.douyin.com/*` 主机权限，无需全站、代理或网络拦截权限。视频地址只用于本次操作，不写入存储。

最多静音试播两个候选，每个候选最多验证 8 秒。验证时长和原进度附近的缓冲后才切换，尽量保持进度、倍速和静音状态。所有候选都失败时，页面和弹窗会按域名显示原因。若浏览器只报告地址或格式不可用，未提供 HTTP 状态码，扩展会在验证时限内向原地址额外请求一次首字节，收到错误状态码时标明复查结果。跨域限制或网络错误可能导致状态码不可见。

换源失败时尝试恢复原地址一次。切到下一条、切走标签页或关闭功能会停止尝试，已切换成功的视频继续播放。仅支持能够核对作品编号并具有可替换 HTTPS 地址或兼容 DASH 播放器的点播。无法核实的 MediaStream、其他 Blob、加密媒体和直播不处理。视频已结束、剩余不足 3 秒或正在拖动进度时无法手动换源。可用地址由抖音提供，切换可能改变画质，也可能需要手动点击播放。建议停用独立的 Douyin-Relay 扩展，避免两个实例同时处理同一视频。

使用 `node --experimental-strip-types --test tests/relay.test.mjs` 运行换源逻辑测试。

## 新增网站和功能

每个网站使用稳定的英文目录名。新建 `src/sites/example/site.json`，填写显示名称和匹配的主机名。可选的 icon 指向 public 目录下的本地图标。

```json
{
  "name": "示例网站",
  "hosts": ["example.org"]
}
```

主机名用小写，不含协议、端口或路径。仅在需要覆盖根域名和全部子域名时使用 `*.example.org`。匹配范围为 HTTP 和 HTTPS。

每项功能放在 `src/sites/<网站>/features/<功能名>/`。构建时按目录自动注册。网站目录名和功能目录名共同决定设置键。旧版的 `features/relay.ts` 迁到 `features/relay/` 后仍使用 `relay`，无需迁移设置。

| 文件 | 用途 |
| --- | --- |
| `meta.ts` | 必需。名称、描述、默认开关、选项和弹窗显示条件 |
| `content.ts` | 在隔离环境运行，可使用扩展 API |
| `main.ts` | 在网页主环境运行，可访问网站播放器等页面对象 |
| `background.ts` | 可选。处理该功能的后台请求，打包到共用 Service Worker |
| `messages.ts` | 可选。定义内容脚本、后台和弹窗共用的消息类型 |

`content.ts` 和 `main.ts` 至少提供一个。其他辅助文件也可放在同一功能目录中。弹窗和管理页只导入各功能的 `meta.ts`，因此元数据只能依赖无副作用的配置和纯函数。不要从中导入播放器、后台处理器或其他执行入口。

### 最小示例

`features/hide-banner/meta.ts`

```ts
import type { FeatureMeta } from '../../../../core/model'

export default {
  name: '隐藏推广栏',
  description: '隐藏文章底部的推广横幅',
} satisfies FeatureMeta
```

`features/hide-banner/content.ts`

```ts
export default function enable() {
  const style = document.createElement('style')
  style.textContent = '.article-promo { display: none !important }'
  const mount = () => document.documentElement.append(style)
  if (document.documentElement) mount()
  else document.addEventListener('DOMContentLoaded', mount, { once: true })

  return () => {
    document.removeEventListener('DOMContentLoaded', mount)
    style.remove()
  }
}
```

- 内容脚本在 `document_start` 注入。模块顶层不操作页面，在默认导出的启用函数中注册监听、启动定时器，并返回清理函数。
- 功能默认开启，可在元数据中指定 `defaultEnabled: false`。关闭全局、网站或功能开关都会触发清理，同时保留下级设置。管理页按网站自身的开关状态筛选。
- 设置保存在 `chrome.storage.local`。弹窗通过 `activeTab` 读取当前网址，脚本只注入 `site.json` 指定的主机。

### 功能设置

在 `meta.ts` 中声明可选的 `options`。布尔值显示为开关，字符串搭配 `choices` 显示为下拉框。

```ts
options: {
  intro: { label: '跳过片头', default: true },
  delay: { label: '跳过前等待', default: '0', choices: { 0: '立即', 2: '2 秒' } },
},
```

内容脚本通过 `enable(values, key)` 读取 `values.intro` 和 `values.delay`。第二个参数是当前功能的消息和存储键。修改选项时只重启对应的已启用功能，暂停期间修改的选项在下次启用时生效。

子选项通过 `parent: 'trigger'` 关联同一功能中的父选项。用 `visible(values)` 控制显示，父项隐藏时子项也隐藏并保留原值。用 `hint` 提供按需显示的提示。

### 页面主环境

需要操作网页自身的 JavaScript 对象时，在功能目录中添加 `main.ts`。默认导出无参数的启用函数，返回清理函数。构建按网站合并这些入口，运行时按功能分别启动和清理。没有主环境入口的网站不会注入 MAIN 脚本。

隔离环境负责读取开关和选项，只向主环境发送启停信号。网页能观察或构造 DOM 事件，主环境不能依赖这些事件进行特权操作。示例见 `douyin/features/block-app/main.ts` 和 `douyin/features/relay/main.ts`。

### 弹窗实时状态和操作

在元数据中声明 `showPanel: url => url.pathname.startsWith('/article/')`。匹配页面且各级开关开启时，弹窗每秒读取一次状态。管理页只显示配置。只使用弹窗操作的功能可以在 `content.ts` 中使用 `PanelOnly` 指定操作 ID。

```ts
import { featureMessages, type PanelOnly } from '../../../../core/messages'
import type { FeatureValues } from '../../../../core/model'

export default function enable(_values: FeatureValues, key: string) {
  const { listen } = featureMessages<PanelOnly<'top'>>(key)
  return listen({
    panel(action) {
      if (action === 'top') window.scrollTo(0, 0)
      return {
        fields: { 位置: Math.round(window.scrollY) + ' px' },
        status: window.scrollY ? '阅读中' : '已到顶部',
        actions: [{ id: 'top', label: '回到顶部', disabled: !window.scrollY }],
      }
    },
  })
}
```

### 后台和双向消息

在功能的 `messages.ts` 中用 `Exchange<请求, 响应>` 声明每个方向的类型。以下示例分别表示内容脚本向后台查询、后台向目标页查询。

```ts
import type { Exchange } from '../../../../core/messages'

export interface Messages {
  action: 'refresh'
  worker: Exchange<{ work: string }, string[]>
  page: Exchange<{ work: string, duration: number }, string[]>
}
```

- 内容脚本通过 `featureMessages<Messages>(key)` 获得 `requestBackground(payload)` 和 `listen({ panel, background })`。清理时调用 `listen` 返回的注销函数。
- `background.ts` 默认导出 `BackgroundHandler<Messages>` 异步函数。参数为 `(payload, { key, tab, url, requestPage })`。用 `requestPage(tabId, payload)` 请求目标页的同步响应。发送端的请求参数和接收端的返回值由同一份类型定义约束。后台处理器抛出异常时记录错误并返回 `null`。
- 后台只接收本扩展顶层内容脚本的请求。TypeScript 在编译时检查类型，处理器仍要核对来源网址、实际参数及相关开关。额外主机权限在网站的 `site.json` 中通过 `hostPermissions` 声明最小范围。
- 完整示例见 `src/sites/douyin/features/relay/` 中的 `messages.ts`、`content.ts` 和 `background.ts`。没有后台入口时不会生成 Service Worker。
