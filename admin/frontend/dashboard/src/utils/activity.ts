import type { AuditEntry } from '@/types/audit'
import { commandLabel } from './taskFormat.ts'

type Translate = (key: string, values?: Record<string, string | number>) => string

const typeMetaMap: Record<string, { icon: string; bg: string }> = {
  backup: { icon: 'lucide-database', bg: 'bg-surface-blue-2 text-ink-blue-7' },
  app: { icon: 'lucide-package', bg: 'bg-surface-purple-2 text-ink-purple-7' },
  ssh_key: { icon: 'lucide-key', bg: 'bg-surface-gray-2 text-ink-gray-7' },
  git: { icon: 'lucide-git-branch', bg: 'bg-surface-gray-2 text-ink-gray-7' },
  task: { icon: 'lucide-list-checks', bg: 'bg-surface-blue-2 text-ink-blue-7' },
  bypass_patch: { icon: 'lucide-wrench', bg: 'bg-surface-red-2 text-ink-red-7' },
  console_script: { icon: 'lucide-square-terminal', bg: 'bg-surface-amber-2 text-ink-amber-7' },
}
const defaultTypeMeta = {
  icon: 'lucide-activity',
  bg: 'bg-surface-gray-2 text-ink-gray-7',
}

export const activityTypeMeta = (entry: AuditEntry) => {
  const meta = typeMetaMap[entry.type] || defaultTypeMeta

  if (entry.type === 'backup' && entry.event !== 'download' && entry.event !== 'delete') {
    return {
      icon: meta.icon,
      bg:
        entry.status === 'failed'
          ? 'bg-surface-red-2 text-ink-red-7'
          : 'bg-surface-green-2 text-ink-green-7',
    }
  }

  return meta
}

export const activityTypeIcon = (type: string) => (typeMetaMap[type] || defaultTypeMeta).icon

export const activityLabel = (entry: AuditEntry, t: Translate) => {
  const site = entry.site ? t('activity.siteSuffix', { site: entry.site }) : ''

  switch (entry.type) {
    case 'backup':
      if (entry.event === 'download') return t('activity.backupDownloaded', { site })
      if (entry.event === 'delete') return t('activity.backupDeleted', { site })
      return t(entry.status === 'failed' ? 'activity.backupFailed' : 'activity.backupCompleted', { site })
    case 'app':
      return t('activity.appEvent', { app: String(entry.app ?? ''), event: String(entry.event ?? ''), site })
    case 'ssh_key':
      return t(entry.event === 'added' ? 'activity.sshAdded' : 'activity.sshRemoved')
    case 'git':
      return entry.event === 'connected'
        ? t('activity.gitConnected', { provider: String(entry.provider ?? ''), username: entry.username ? ` (${entry.username})` : '' })
        : t('activity.gitDisconnected')
    case 'task':
      return t('activity.queued', { command: commandLabel(entry.command || 'task', t) })
    case 'bypass_patch':
      return t('activity.bypassed', { site })
    case 'console_script':
      return t(entry.commit ? 'activity.consoleCommit' : 'activity.consoleRun', { site })
    default:
      return entry.event ? `${entry.type} ${entry.event}` : entry.type
  }
}
