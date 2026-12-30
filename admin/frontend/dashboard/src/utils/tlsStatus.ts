import type { TlsStatus } from '@/types/siteDomains'

export interface TlsBadge {
  label: string
  theme: 'red' | 'amber'
}

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

type Translate = (key: string, values?: Record<string, string | number>) => string

const expiryDate = (status: TlsStatus, locale?: string) =>
  status.expires_at
    ? new Date(status.expires_at).toLocaleDateString(locale, { dateStyle: 'medium' })
    : ''

/** A badge for a certificate that needs attention; none while it is valid or pending. */
export const tlsBadge = (status: TlsStatus | null, t?: Translate): TlsBadge | null => {
  if (status?.state === 'failed') return { label: t?.('domains.certFailed') ?? 'Certificate failed', theme: 'red' }
  if (status?.state === 'expired') return { label: t?.('domains.certExpired') ?? 'Certificate expired', theme: 'red' }
  if (status?.state === 'expiring')
    return { label: t?.('domains.expiresIn', { count: status.days_left ?? 0 }) ?? `Expires in ${days(status.days_left ?? 0)}`, theme: 'amber' }
  return null
}

export const tlsTooltip = (status: TlsStatus | null, tls: boolean, pending: boolean, locale?: string, t?: Translate) => {
  if (status?.state === 'valid') return t?.('domains.certValidUntil', { date: expiryDate(status, locale) }) ?? `Certificate valid until ${expiryDate(status, locale)}`
  if (status?.state === 'expiring') return t?.('domains.certNotRenewing', { date: expiryDate(status, locale) }) ?? `Certificate expires on ${expiryDate(status, locale)} and is not renewing`
  if (status?.state === 'expired') return t?.('domains.certExpiredOn', { date: expiryDate(status, locale) }) ?? `Certificate expired on ${expiryDate(status, locale)}`
  if (status?.state === 'failed') return t?.('domains.certbotFailed') ?? 'Certbot could not issue or renew the certificate'
  if (tls) return t?.('domains.tlsActive') ?? 'TLS active'
  return pending ? (t?.('domains.certPending') ?? 'Certificate pending') : (t?.('domains.tlsInactive') ?? 'TLS inactive')
}

export const isTlsBroken = (status: TlsStatus | null) => tlsBadge(status) !== null
