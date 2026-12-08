// 工具箱与工作台独立构建。此计算模块在两仓保留相同源码，修改时同步核对边界用例。
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const CITIES: Record<string, [string, string]> = {
  UTC: ['UTC', 'UTC'],
  'Asia/Shanghai': ['上海', 'Shanghai'],
  'America/Los_Angeles': ['洛杉矶', 'Los Angeles'],
  'America/New_York': ['纽约', 'New York'],
  'America/Chicago': ['芝加哥', 'Chicago'],
  'America/Toronto': ['多伦多', 'Toronto'],
  'America/Sao_Paulo': ['圣保罗', 'São Paulo'],
  'Europe/London': ['伦敦', 'London'],
  'Europe/Paris': ['巴黎', 'Paris'],
  'Europe/Berlin': ['柏林', 'Berlin'],
  'Asia/Kolkata': ['加尔各答', 'Kolkata'],
  'Asia/Kathmandu': ['加德满都', 'Kathmandu'],
  'Asia/Dubai': ['迪拜', 'Dubai'],
  'Asia/Singapore': ['新加坡', 'Singapore'],
  'Asia/Hong_Kong': ['香港', 'Hong Kong'],
  'Asia/Taipei': ['台北', 'Taipei'],
  'Asia/Tokyo': ['东京', 'Tokyo'],
  'Asia/Seoul': ['首尔', 'Seoul'],
  'Australia/Sydney': ['悉尼', 'Sydney'],
  'Pacific/Auckland': ['奥克兰', 'Auckland']
};

const ZONE_ALIASES: Record<string, string> = {
  'Etc/UTC': 'UTC',
  'Etc/GMT': 'UTC',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu'
};

export type TimeZoneOption = { id: string; label: string; search: string };
type ZonedTime = { date: string; time: string; offset: string };

export type TimeResolution =
  | { kind: 'invalid' | 'missing' }
  | { kind: 'valid'; instants: number[] };

export const currentMinute = (epoch = Date.now()) =>
  Math.floor(epoch / MINUTE) * MINUTE;

/** 返回浏览器的本机时区；常见旧标识与选择器中的城市归为同一项。 */
export function localTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return ZONE_ALIASES[zone] ?? zone;
}

/** 常用城市提供中英文检索，其余时区按浏览器支持的标识列出。 */
export function timeZoneOptions(
  language: string,
  local: string
): TimeZoneOption[] {
  const localized = language.startsWith('zh');
  const zones =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : [];
  return [
    ...new Set(
      [...Object.keys(CITIES), local, ...zones].map(
        (zone) => ZONE_ALIASES[zone] ?? zone
      )
    )
  ].map((id) => {
    const [zh, en] = CITIES[id] ?? [
      '',
      id.split('/').pop()!.replace(/_/g, ' ')
    ];
    return {
      id,
      label: (localized && zh) || en,
      search: `${zh} ${en} ${id}`.toLowerCase()
    };
  });
}

const formatter = (timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    era: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'longOffset'
  });

/** 将同一时间点显示为指定时区的当地日期、分时和 UTC 偏移。 */
function formatInstant(
  epoch: number,
  display: Intl.DateTimeFormat
): ZonedTime & { second: string } {
  const parts = Object.fromEntries(
    display.formatToParts(epoch).map(({ type, value }) => [type, value])
  );
  const year = parts.era === 'BC' ? 1 - Number(parts.year) : Number(parts.year);
  const isoYear =
    year >= 0 && year <= 9999
      ? String(year).padStart(4, '0')
      : `${year < 0 ? '-' : '+'}${String(Math.abs(year)).padStart(6, '0')}`;
  return {
    date: `${isoYear}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    second: parts.second,
    offset:
      parts.timeZoneName === 'GMT'
        ? 'UTC+00:00'
        : parts.timeZoneName.replace('GMT', 'UTC')
  };
}

export function zonedTime(epoch: number, zone: string): ZonedTime {
  return formatInstant(epoch, formatter(zone));
}

/** 本地日期和时间按来源城市解释；跳过的时间无解，重复的时间保留两个候选。 */
export function resolveZonedTime(
  date: string,
  time: string,
  zone: string
): TimeResolution {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date.startsWith('0000') ||
    !/^\d{2}:\d{2}$/.test(time)
  ) {
    return { kind: 'invalid' };
  }
  const wallIso = `${date}T${time}:00.000Z`;
  const wall = Date.parse(wallIso);
  if (!Number.isFinite(wall) || new Date(wall).toISOString() !== wallIso) {
    return { kind: 'invalid' };
  }
  const display = formatter(zone);
  const offsets = new Set<number>();
  // 在目标日期附近取实际偏移，再逐个转回当地时间。不能用今天的偏移推断指定日期。
  for (let hour = -36; hour <= 36; hour += 12) {
    const sample = wall + hour * HOUR;
    const parts = formatInstant(sample, display);
    offsets.add(
      Date.parse(`${parts.date}T${parts.time}:${parts.second}Z`) - sample
    );
  }
  const instants = [...offsets]
    .map((offset) => wall - offset)
    .filter((instant) => {
      const result = formatInstant(instant, display);
      return (
        result.date === date && result.time === time && result.second === '00'
      );
    });
  return instants.length
    ? { kind: 'valid', instants: instants.sort((a, b) => a - b) }
    : { kind: 'missing' };
}

/** 按两个地点的日历日期算跨天数，不按 UTC 偏移的小时数取整。 */
export function dayDifference(source: string, target: string): number {
  return (Date.parse(target) - Date.parse(source)) / DAY;
}

/** 只本地化已经求出的日期，避免再次受访问者设备时区影响。 */
export function displayDate(
  date: string,
  language: string,
  includeYear = false
): string {
  return new Intl.DateTimeFormat(language, {
    timeZone: 'UTC',
    ...(includeYear ? { year: 'numeric' } : {}),
    month: 'short',
    day: 'numeric',
    weekday: 'short'
  }).format(Date.parse(date));
}
