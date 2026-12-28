import type { FeatureMeta } from '../../../../core/model'

export default {
  name: '自动跳过片头片尾',
  description: '自动跳过片头，在片尾出现“下一集”时继续播放',
  options: {
    intro: { label: '跳过片头', default: true },
    credits: { label: '片尾进入下一集', default: true },
    recap: { label: '跳过前情回顾', default: false },
    delay: { label: '跳过前等待', default: '0', choices: { 0: '立即', 2: '2 秒', 5: '5 秒' } },
  },
} satisfies FeatureMeta
