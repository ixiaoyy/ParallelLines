import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_DESK_BACKGROUND, DESK_THEME_PRESETS, deskColorToHsv, deskHsvToColor, deskPalette, sanitizeDeskTheme
} from '../src/parallellines/deskTheme.ts'

const luminance = color => {
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
  const linear = rgb.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722
}
const contrast = (one, two) => {
  const [low, high] = [luminance(one), luminance(two)].sort((a, b) => a - b)
  return (high + .05) / (low + .05)
}

test('the preset picker retains the old default, and only the approved light and dark examples', () => {
  assert.deepEqual(DESK_THEME_PRESETS.filter(item => item.mode === 'light').map(item => item.label),
    ['云纸', '海盐', '苔绿', '芭比粉', '薰衣草雾', '葡萄汽水', '淡黄'])
  assert.deepEqual(DESK_THEME_PRESETS.filter(item => item.mode === 'dark').map(item => item.label),
    ['默认', '曜石', '深潮', '暧昧紫', '赛博', '蓝紫夜色'])
  assert.equal(deskPalette(DESK_THEME_PRESETS.find(item => item.preset === 'default')).canvas, DEFAULT_DESK_BACKGROUND)
})

test('legacy settings stay unchanged and only validated theme colors are restored', () => {
  assert.equal(sanitizeDeskTheme(undefined), undefined)
  assert.equal(sanitizeDeskTheme({ mode: 'light', color: 'url(https://example.invalid)' }), undefined)
  assert.equal(sanitizeDeskTheme({ mode: 'auto', color: '#123456' }), undefined)
  assert.deepEqual(sanitizeDeskTheme({ mode: 'light', color: '#e5cb57', preset: 'pale-yellow' }),
    { mode: 'light', color: '#E5CB57', preset: 'pale-yellow' })
  assert.deepEqual(sanitizeDeskTheme({ mode: 'dark', color: '#e5cb57', preset: 'pale-yellow' }),
    { mode: 'dark', color: '#E5CB57' })
})

test('wheel values round-trip and palette foregrounds remain readable at extreme colors', () => {
  const colors = ['#000000', '#FFFFFF', '#123456', '#F6F000', '#FF0000', '#00FF00', '#0000FF']
  for (const color of colors) assert.equal(deskHsvToColor(deskColorToHsv(color)), color)
  const variants = [ ...DESK_THEME_PRESETS.filter(item => item.preset !== 'default'),
    ...colors.flatMap(color => ['light', 'dark'].map(mode => ({ mode, color }))) ]
  for (const setting of variants) {
    const palette = deskPalette(setting)
    const buttonText = setting.mode === 'light' ? '#FFFFFF' : '#171820'
    assert.ok(contrast(palette.canvas, palette.canvasText) >= 4.5, setting.preset ?? setting.color)
    assert.ok(contrast(palette.surface, palette.text) >= 4.5, setting.preset ?? setting.color)
    assert.ok(contrast(palette.accent, buttonText) >= 4.5, setting.preset ?? setting.color)
  }
})
