// Shared backup schedule/retention formatting for the site Backups tab.

import { cronToPicks } from './cron.ts'

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

export const formatTime = (hour: number, minute = 0, locale?: string) => {
  if (locale) return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, hour, minute))
  const suffix = hour < 12 ? 'AM' : 'PM'
  const display = hour % 12 === 0 ? 12 : hour % 12
  return `${display}:${String(minute).padStart(2, '0')} ${suffix}`
}

export const weekdayLabel = (weekday: number, locale: string) =>
  new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(2000, 0, 2 + weekday))

/** Label a UTC cron expression in the viewer's local time. */
export const cronToLabel = (cron: string | null | undefined, locale?: string, translate?: (key: string, values: Record<string, string | number>) => string) => {
  if (!cron) return ''
  const picks = cronToPicks(cron)
  if (locale && translate) {
    const time = formatTime(picks.hour, picks.minute, locale)
    if (picks.frequency === 'monthly') return translate('backup.monthlyOn', { day: picks.monthDay, time })
    if (picks.frequency === 'weekly') return translate('backup.weeklyOn', { day: weekdayLabel(picks.weekday, locale), time })
    return translate('backup.dailyAt', { time })
  }
  const time = formatTime(picks.hour, picks.minute)
  if (picks.frequency === 'monthly') return `Monthly on day ${picks.monthDay}, ${time}`
  if (picks.frequency === 'weekly') return `Weekly on ${WEEKDAYS[picks.weekday]}, ${time}`
  return `Daily at ${time}`
}
