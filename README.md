# SiteCraft

个人网页定制扩展，使用 Chrome Manifest V3。没有适配模块时，构建产物不包含网站注入规则。

## 本地安装

1. 使用 Node.js 22.14+，在项目根目录执行 `npm ci` 和 `npm run build`。已有最新的 `dist` 时可跳过。
2. 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择本项目的 `dist` 目录。
3. 点击工具栏中的 SiteCraft 查看当前网站，点击「管理全部功能」打开管理页。

新增或修改模块后重新构建，在扩展管理页点击 SiteCraft 的重新加载按钮，再刷新已打开的目标网页。开发时可用 `npm run dev` 监听文件变化并生成构建产物。发布前运行 `npm run build`，其中包含类型检查。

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
