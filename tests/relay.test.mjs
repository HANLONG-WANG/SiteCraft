import assert from 'node:assert/strict'
import test from 'node:test'
import { Detector, choices, lead, sameLength } from '../src/sites/douyin/features/relay/core.ts'

function detect(sample, values) {
  const detector = new Detector(values)
  for (let i = 0; i <= 32; i++) {
    const time = i / 2
    const reason = detector.tick({
      eligible: true, now: time * 1000, time, rate: 1, ready: 2, ahead: 0.1, ...sample(time),
    })
    if (reason) return [time, reason]
  }
}

test('持续停顿和反复缺数据分别在 5 秒和 12 秒触发', () => {
  assert.deepEqual(detect(() => ({ time: 18 })), [5, '连续停顿'])
  assert.deepEqual(detect(t => ({
    time: Math.floor(t / 3) + Math.min(t % 3, 1), ready: t % 3 < 1 ? 3 : 2,
  })), [12, '反复缓冲'])
})

test('仅检查连续停顿时，按设置的时长触发，忽略反复缓冲', () => {
  const values = { trigger: 'stall', stallSeconds: '15' }
  assert.deepEqual(detect(() => ({ time: 18 }), values), [15, '连续停顿'])
  assert.equal(detect(t => ({ time: t * 0.3 }), values), undefined)
})

test('反复缓冲使用独立观察期，按倍速计算进度比例', () => {
  const values = { trigger: 'buffering', bufferSeconds: '8', progressPercent: '60' }
  assert.deepEqual(detect(() => ({ time: 18 }), values), [8, '反复缓冲'])
  assert.deepEqual(detect(() => ({ rate: 2 }), values), [8, '反复缓冲'])
  assert.equal(detect(() => ({ rate: 2 }), { ...values, progressPercent: '50' }), undefined)
})

test('正常播放、暂停、主动跳转或数据充足时不换源', () => {
  assert.equal(detect(() => ({})), undefined)
  assert.equal(detect(() => ({ time: 18, eligible: false })), undefined)
  assert.equal(detect(t => ({ time: Math.floor(t / 4) * 12 })), undefined)
  assert.equal(detect(() => ({ time: 18, ready: 4, ahead: 10 })), undefined)
})

test('候选保留完整地址，排除原域名、重复域名和非抖音地址', () => {
  const current = 'https://v3-web-prime.douyinvod.com/video/mock'
  const preferred = 'https://v5-dy-ov-experiment.zjcdn.com/video/mock?a=z%2F3&b=%2B'
  const fallback = 'https://www.douyin.com/aweme/v1/play/?sample=1'
  const candidates = choices(current, [
    current + '?other', fallback, preferred, preferred + '&extra=1', 'https://v.zjcdn.com.example.org/x',
  ])
  assert.deepEqual(candidates.map(item => item.raw), [preferred, fallback])
  // A DASH Blob has no direct host. Keep the same CDN's MP4 as a second option.
  assert.deepEqual(choices(null, [current, fallback]).map(item => item.raw), [fallback, current])
})

test('缓冲只计算当前连续区间，时长不符的候选不可用', () => {
  const buffered = { length: 2, start: i => [0, 10][i], end: i => [3, 20][i] }
  assert.equal(lead({ currentTime: 4, buffered }), 0)
  assert.equal(lead({ currentTime: 12, buffered }), 8)
  assert.equal(sameLength(612.833, 612.868), true)
  assert.equal(sameLength(612, 584), false)
})

test('连续滑到 MediaStream 点播时使用当前作品的播放器时长、缓冲和备用源', async () => {
  const { streamState } = await import('../src/sites/douyin/features/relay/stream.ts')
  const url = 'https://www.douyin.com/aweme/v1/play/?work=3'
  const player = {
    video: { srcObject: {}, duration: Infinity, currentSrc: '' },
    isLive: false, currentSrc: 'https://v3-web-prime.douyinvod.com/video/mock',
    currentTime: 10, duration: 506, buffered: { length: 1, start: () => 0, end: () => 16 },
    baseConfig: {
      protocol: 'dash', mediaInfo: { id: '3', duration: 506.032 },
      degrade: { sourceList: [{ src: url }] },
    },
    changeCore() {},
  }
  const state = streamState(player, '3')
  assert.equal(state.duration, 506)
  assert.equal(state.ahead, 6)
  assert.deepEqual(state.sources, [url])
  assert.equal(streamState(player, '4'), undefined)
  player.baseConfig.mediaInfo.id = '4'
  assert.equal(streamState(player, '4').url, player.currentSrc)
  assert.equal(streamState({ ...player, isLive: true }, '4'), undefined)
})
