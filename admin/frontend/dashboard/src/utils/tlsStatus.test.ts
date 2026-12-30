import assert from 'node:assert/strict'
import test from 'node:test'

import type { TlsStatus } from '../types/siteDomains.ts'
import { i18n } from '../i18n/index.ts'
import { messages } from '../i18n/messages.ts'
import { isTlsBroken, tlsBadge, tlsTooltip } from './tlsStatus.ts'

const status = (state: TlsStatus['state'], days_left: number | null = null): TlsStatus => ({
  state,
  days_left,
  expires_at: days_left === null ? null : '2026-12-01T00:00:00+00:00',
  error: state === 'failed' ? 'rate limited' : null,
  checked_at: null,
})

test('a failed, expired or expiring certificate gets a badge', () => {
  assert.deepEqual(tlsBadge(status('failed')), { label: 'Certificate failed', theme: 'red' })
  assert.deepEqual(tlsBadge(status('expired', -2)), { label: 'Certificate expired', theme: 'red' })
  assert.deepEqual(tlsBadge(status('expiring', 1)), { label: 'Expires in 1 day', theme: 'amber' })
  assert.equal(isTlsBroken(status('expiring', 9)), true)
})

test('a valid or pending certificate, or a domain without local TLS, has no badge', () => {
  assert.equal(tlsBadge(status('valid', 80)), null)
  assert.equal(tlsBadge(status('pending')), null)
  assert.equal(tlsBadge(null), null)
})

test('the tooltip falls back to the route state without a certificate record', () => {
  assert.match(tlsTooltip(status('valid', 80), true, false), /^Certificate valid until /)
  assert.equal(tlsTooltip(null, false, true), 'Certificate pending')
  assert.equal(tlsTooltip(null, true, false), 'TLS active')
})

test('domain labels retain DNS and certificate meanings when switched', () => {
  assert.deepEqual(Object.keys(messages.en.domains), Object.keys(messages['zh-CN'].domains))
  i18n.global.locale.value = 'zh-CN'
  assert.deepEqual(tlsBadge(status('expiring', 5), i18n.global.t), { label: '将在 5 天后到期', theme: 'amber' })
  assert.match(tlsTooltip(status('expiring', 5), true, false, 'zh-CN', i18n.global.t), /未续签/)
  assert.match(i18n.global.t('domains.removeWarning'), /停止.*域名.*服务/)
  assert.match(i18n.global.t('domains.either'), /任意一条/)
  i18n.global.locale.value = 'en'
  assert.equal(tlsBadge(status('expiring', 1), i18n.global.t)?.label, 'Expires in 1 day')
  assert.equal(tlsBadge(status('expiring', 2), i18n.global.t)?.label, 'Expires in 2 days')
})
