import { defineFeature } from '../../../core/model'

export default defineFeature({
  name: '阻止唤起客户端',
  description: '拦截抖音客户端协议，避免弹出“打开 xdg-open”确认框',
  enable() {
    window.dispatchEvent(new Event('sitecraft:douyin:block'))
    return () => window.dispatchEvent(new Event('sitecraft:douyin:allow'))
  },
})
