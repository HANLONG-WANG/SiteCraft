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

支持 `www.douyin.com` 和 `douyin.com`，两项功能默认开启。

- **阻止唤起客户端** 会拦截抖音相关的客户端协议，包括手动点击的同类链接。需要主动打开客户端时可临时关闭。
- **自动打开声音** 优先处理可见面积最大的播放中视频。若 Chrome 限制有声自动播放，会先保持静音播放，在页面点击或按键后重试。原音量为零时使用 50%。同一视频手动静音后不反复开启。关闭功能后停止自动调整，保留当前音量。

## 新增网站和功能

每个网站使用稳定的英文目录名。新建 `src/sites/example/site.json`，填写显示名称和匹配的主机名。可选的 icon 指向 public 目录下的本地图标。

```json
{
  "name": "示例网站",
  "hosts": ["example.org"]
}
```

主机名用小写，不含协议、端口或路径。仅在需要覆盖根域名和全部子域名时使用 `*.example.org`。匹配范围为 HTTP 和 HTTPS。

每项功能独立放在 `src/sites/example/features/<功能名>.ts`。构建时自动注册。网站目录名和功能文件名用作存储键，改名会使旧设置失去关联。共享工具放在 features 目录外。

```ts
import { defineFeature } from '../../../core/model'

export default defineFeature({
  name: '隐藏推广栏',
  description: '隐藏文章底部的推广横幅',
  enable() {
    const style = document.createElement('style')
    style.textContent = '.article-promo { display: none !important }'
    const mount = () => document.documentElement.append(style)
    if (document.documentElement) mount()
    else document.addEventListener('DOMContentLoaded', mount, { once: true })

    return () => {
      document.removeEventListener('DOMContentLoaded', mount)
      style.remove()
    }
  },
})
```

- 管理页和弹窗会读取模块元数据。模块顶层应无副作用，所有页面操作放在 enable 内。内容脚本在 document_start 注入，此时 DOM 可能尚未就绪。
- 功能默认开启，按需指定 `defaultEnabled: false`。任一级开关关闭时会调用清理函数，需恢复页面并移除监听器、观察器和定时器。无法即时恢复的行为应在功能概要中注明需要刷新。
- 全局和网站开关只暂停执行，保留下级设置。管理页的筛选依据是网站自身的开关状态。
- 设置使用 chrome.storage.local。activeTab 用于点击扩展时读取当前网址。网站脚本只注入 site.json 指定的主机。

### 功能设置

在 `defineFeature` 中声明可选的 `options`，两个界面自动生成设置面板。布尔值显示为开关，字符串搭配 `choices` 显示为下拉框。

```ts
options: {
  intro: { label: '跳过片头', default: true },
  delay: { label: '跳过前等待', default: '0', choices: { 0: '立即', 2: '2 秒' } },
},
```

通过 `enable(values)` 读取 `values.intro` 和 `values.delay`。设置按网站、功能与选项名分别保存。更改设置时只清理并重启对应的已启用功能。暂停期间也可以调整设置，下次开启时生效。

### 页面主环境

若需拦截网页脚本调用，可在对应网站目录放置 `main.ts`。它在页面主环境中运行，与隔离环境的功能模块通过 DOM 事件协调。设置和扩展 API 调用保留在隔离环境中。
