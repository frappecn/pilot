import { messages } from '../i18n/messages.ts'
import { commandLabel } from './taskFormat.ts'

type FeedText = { event: string; title: string; message?: string | null; site?: string | null }
type Translate = (key: string, values?: Record<string, string | number>) => string

// Translate recognised producer text for display only. Do not rewrite stored
// notifications or make assumptions about custom/dynamic alert content.
export function notificationTitle(item: FeedText, locale: string, t: Translate): string {
  if (locale === 'en') return item.title
  if (item.event === 'site_created' && item.title === 'Site created from a backup') {
    return t('notificationFeed.createFromBackup')
  }
  if (item.event === 'task_failed' && item.title.endsWith(' failed')) {
    const command = item.title.slice(0, -7).toLowerCase().replaceAll(' ', '-')
    if (Object.hasOwn(messages.en.taskCommands, command)) {
      return t('notificationFeed.taskFailed', { command: commandLabel(command, t) })
    }
  }
  if (item.event === 'backups_failing' && item.site && item.title === `Backups of ${item.site} are failing`) {
    return t('notificationFeed.backupFail', { site: item.site })
  }
  const events: Record<string, string> = messages.en.webhookEvents
  if (Object.hasOwn(events, item.event) && item.title === events[item.event]) {
    return t(`webhookEvents.${item.event}`)
  }
  return item.title
}

export function notificationMessage(item: FeedText, locale: string, t: Translate): string {
  const message = item.message || ''
  if (locale === 'en') return message
  if (item.event === 'task_failed') {
    if (item.site && message === `${item.site}: see the task log for the failure.`) {
      return t('notificationFeed.seeSiteLog', { site: item.site })
    }
    if (message === 'See the task log for the failure.') return t('notificationFeed.seeLog')
  }
  if (Object.hasOwn(messages.en.webhookEvents, item.event)) {
    if (item.site && message === `${item.site}: finished.`) {
      return t('notificationFeed.siteFinished', { site: item.site })
    }
    if (message === 'Finished.') return t('notificationFeed.finished')
  }
  if (item.event === 'backups_failing') {
    const match = /^(\d+) backup attempts failed since the last successful backup\.$/.exec(message)
    if (match) return t('notificationFeed.backupFailCount', { count: match[1] })
  }
  return message
}
