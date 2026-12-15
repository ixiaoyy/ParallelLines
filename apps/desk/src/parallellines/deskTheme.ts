/** 只保存主题选择与色盘原色；背景图、布局和组件设置仍各自独立。 */
export type DeskThemeMode = 'light' | 'dark'
export interface DeskThemeSetting {
  mode: DeskThemeMode
  color: string
  preset?: string
}

export interface DeskPalette {
  canvas: string
  surface: string
  canvasText: string
  text: string
  accent: string
}

interface DeskThemePreset extends DeskPalette, DeskThemeSetting {
  preset: string
  label: string
}

export const DEFAULT_DESK_BACKGROUND =
  'radial-gradient(ellipse at 20% 18%, rgba(56, 189, 248, 0.26), transparent 50%), radial-gradient(ellipse at 82% 22%, rgba(99, 102, 241, 0.24), transparent 48%), radial-gradient(ellipse at 50% 95%, rgba(20, 184, 166, 0.2), transparent 55%), linear-gradient(160deg, #0b1220 0%, #162238 52%, #132c33 100%)'

const preset = (
  id: string, label: string, mode: DeskThemeMode, color: string,
  canvas: string, surface: string, text: string, accent: string, canvasText = text
): DeskThemePreset => ({ preset: id, label, mode, color, canvas, surface, canvasText, text, accent })

export const DEFAULT_DESK_PRESET =
  preset('default', '默认', 'dark', '#5185B8', DEFAULT_DESK_BACKGROUND, '#2D465A', '#F8FAFC', '#7DD3FC')

// 已有渐变只属于壁纸；不扩大主题列表，也不更改字体、按钮或组件配色。
export const DESK_BACKGROUND_PRESETS = [
  { label: '极光深海', background: 'radial-gradient(ellipse at 20% 18%, rgba(56, 189, 248, 0.28), transparent 50%), radial-gradient(ellipse at 82% 22%, rgba(99, 102, 241, 0.26), transparent 48%), radial-gradient(ellipse at 50% 95%, rgba(20, 184, 166, 0.22), transparent 55%), linear-gradient(160deg, #0b1220 0%, #162238 52%, #132c33 100%)' },
  { label: '北欧晨雾', background: 'radial-gradient(circle at 22% 20%, rgba(147, 197, 253, 0.35), transparent 48%), radial-gradient(circle at 80% 78%, rgba(167, 243, 208, 0.24), transparent 52%), linear-gradient(145deg, #1e293b 0%, #334155 55%, #1e3a5f 100%)' },
  { label: '落日余晖', background: 'radial-gradient(circle at 78% 18%, rgba(251, 146, 60, 0.32), transparent 46%), radial-gradient(circle at 18% 82%, rgba(192, 132, 252, 0.24), transparent 52%), linear-gradient(155deg, #1c1917 0%, #3b2434 54%, #27272a 100%)' },
  { label: '玉青林间', background: 'radial-gradient(circle at 25% 18%, rgba(52, 211, 153, 0.26), transparent 48%), radial-gradient(circle at 80% 80%, rgba(45, 212, 191, 0.2), transparent 50%), linear-gradient(155deg, #0c1f1a 0%, #16372f 52%, #1e293b 100%)' },
  { label: '静谧石墨', background: 'radial-gradient(circle at 50% 0%, rgba(148, 163, 184, 0.16), transparent 52%), linear-gradient(180deg, #111827 0%, #18181b 100%)' },
]

export const DESK_THEME_PRESETS = [
  preset('cloud-paper', '云纸', 'light', '#B27B58', '#F3EDE3', '#FCF8F1', '#302921', '#9A492A'),
  preset('sea-salt', '海盐', 'light', '#6596C8', '#E4F0FB', '#F5F9FF', '#20394F', '#315EA5'),
  preset('moss', '苔绿', 'light', '#789856', '#E4ECDF', '#F3F7EE', '#273B2B', '#4B692D'),
  preset('barbie-pink', '芭比粉', 'light', '#C72572', '#FBE5EF', '#FFF5F9', '#3A2032', '#B41D60'),
  preset('lavender-mist', '薰衣草雾', 'light', '#8E79CD', '#EEE9FA', '#FAF8FF', '#29243E', '#6752AE'),
  preset('grape-soda', '葡萄汽水', 'light', '#7657C8', '#6747B8', '#F4EDFE', '#342151', '#6B41BD', '#FFFFFF'),
  preset('pale-yellow', '淡黄', 'light', '#E5CB57', '#FFF5B8', '#FFFBE6', '#292B21', '#725900'),
  DEFAULT_DESK_PRESET,
  preset('obsidian', '曜石', 'dark', '#D3A958', '#17191D', '#24262B', '#F7F4EF', '#F3BD58'),
  preset('deep-tide', '深潮', 'dark', '#4C98AD', '#0F1D2B', '#1A3042', '#EDF8FC', '#78C9D5'),
  preset('mauve', '暧昧紫', 'dark', '#A879AA', '#2B2035', '#393046', '#F4EDF8', '#D4AEEC'),
  preset('cyber', '赛博', 'dark', '#4DCAD3', '#101420', '#191F33', '#F3F5FF', '#5EE6E0'),
  preset('indigo-night', '蓝紫夜色', 'dark', '#8287DC', '#191B39', '#252948', '#F3F2FC', '#B0B3FF')
]

export const DEFAULT_DESK_THEME: DeskThemeSetting = DESK_THEME_PRESETS[0]

export function normalizeDeskColor(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.toUpperCase() : undefined
}

/** 仅接收色盘可表示的值，不将导入内容作为 CSS，也不让旧配置自动启用主题。 */
export function sanitizeDeskTheme(value: unknown): DeskThemeSetting | undefined {
  if (!value || typeof value !== 'object') return
  const { mode, color, preset: id } = value as Partial<DeskThemeSetting>
  const normalized = normalizeDeskColor(color)
  if (!normalized || (mode !== 'light' && mode !== 'dark')) return
  const matching = DESK_THEME_PRESETS.find(item =>
    item.preset === id && item.mode === mode && item.color === normalized
  )
  return { mode, color: normalized, ...(matching && { preset: matching.preset }) }
}

const rgb = (hex: string) => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16))
const hex = (values: number[]) => '#' + values.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
const mix = (from: string, to: string, amount: number) => {
  const end = rgb(to)
  return hex(rgb(from).map((v, i) => v + (end[i] - v) * amount))
}

/** 从选色生成浅/深调色板；正文和交互色向基准墨色/白色混合，避免淡底淡字。 */
export function deskPalette(setting: DeskThemeSetting): DeskPalette {
  const existing = DESK_THEME_PRESETS.find(item => item.preset === setting.preset)
  if (existing) return existing
  const { mode, color } = setting
  if (mode === 'light') {
    const text = mix('#202029', color, .12)
    return { canvas: mix(color, '#FFFDFB', .73), surface: mix(color, '#FFFFFF', .93), text, canvasText: text, accent: mix(color, '#181924', .64) }
  }
  const text = mix('#FFFFFF', color, .12)
  return { canvas: mix(color, '#101119', .86), surface: mix(color, '#171B27', .77), text, canvasText: text, accent: mix(color, '#F4F4FF', .58) }
}

export interface DeskHsv { h: number; s: number; v: number }

/** 色盘以 HSV 表达色相、饱和度和明度，换类型时保留当前选色。 */
export function deskColorToHsv(color: string): DeskHsv {
  const [r, g, b] = rgb(color).map(value => value / 255)
  const v = Math.max(r, g, b)
  const delta = v - Math.min(r, g, b)
  const h = !delta ? 0 : v === r ? (g - b) / delta : v === g ? 2 + (b - r) / delta : 4 + (r - g) / delta
  return { h: (h * 60 + 360) % 360, s: v ? delta / v : 0, v }
}

export function deskHsvToColor({ h, s, v }: DeskHsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return 255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))
  }
  return hex([f(5), f(3), f(1)])
}
