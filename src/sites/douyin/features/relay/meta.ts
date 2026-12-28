import type { FeatureMeta, FeatureValues } from '../../../../core/model'
import { feed } from './routes'
import { defaults } from './defaults'

function seconds(min: number, max: number) {
  return Object.fromEntries(Array.from({ length: max - min + 1 }, (_, i) => [min + i, (min + i) + ' 秒']))
}

const showBuffering = (values: FeatureValues) => values.trigger !== 'stall'

const options = {
  automatic: { label: '卡顿时自动换源', default: defaults.automatic },
  trigger: {
    label: '触发条件', default: defaults.trigger,
    choices: { either: '满足任一条件', stall: '仅连续停顿', buffering: '仅反复缓冲' },
    visible: (values: FeatureValues) => values.automatic === true,
  },
  stallSeconds: {
    parent: 'trigger', label: '连续停顿时长', default: defaults.stallSeconds, choices: seconds(2, 20),
    visible: (values: FeatureValues) => values.trigger !== 'buffering',
  },
  bufferSeconds: {
    parent: 'trigger', label: '反复缓冲观察期', default: defaults.bufferSeconds, choices: seconds(5, 30), visible: showBuffering,
    hint: '在这段时间内反复缺少播放数据，且播放进度低于设定比例时换源。',
  },
  progressPercent: {
    parent: 'trigger', label: '播放进度低于', default: defaults.progressPercent, visible: showBuffering,
    choices: Object.fromEntries([10, 20, 30, 40, 42, 50, 60, 70, 80, 90].map(n => [n, n + '%'])),
    hint: '按当前倍速计算。例如正常倍速下观察 10 秒，选 50% 表示实际播放不足 5 秒。比例越高越容易触发。',
  },
  detail: {
    label: '允许临时打开详情页',
    default: defaults.detail,
    hint: '后台静音打开同一作品，查找后自动关闭。可能增加观看记录、浏览历史和流量。',
  },
}

export default {
  name: '卡顿换源',
  description: '推荐视频卡顿时，尝试从原进度切换到备用源',
  options,
  showPanel: url => feed(url.href),
} satisfies FeatureMeta
