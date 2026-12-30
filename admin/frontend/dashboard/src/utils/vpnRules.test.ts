import assert from 'node:assert/strict'
import test from 'node:test'
import type { AccessRule } from '../types/vpn.ts'
import { ACCESS_LABELS, isIncomplete, ruleName, ruleSummary, vpnRuleLabel } from './vpnRules.ts'
import { i18n } from '../i18n/index.ts'
import { messages } from '../i18n/messages.ts'

const rule = (...values: string[]): AccessRule => ({
  name: '',
  access: 'everyone',
  enabled: true,
  conditions: values.map((value, index) =>
    index
      ? { field: 'method', operator: 'is', value }
      : { field: 'path', operator: 'is_or_under', value },
  ),
})

test('a summary names every condition, because all of them must match', () => {
  assert.equal(
    ruleSummary(rule('/shop', 'POST')),
    'Path is or is under /shop, and HTTP method is POST',
  )
})

test('a rule without a value is incomplete', () => {
  assert.equal(isIncomplete(rule('/shop')), false)
  assert.equal(isIncomplete(rule('  ')), true)
})

test('an unnamed rule goes by its summary', () => {
  assert.equal(ruleName(rule('/shop')), 'Path is or is under /shop')
})

test('site access translation preserves rule values and warns about stopped services', () => {
  assert.deepEqual(Object.keys(messages.en.accessRules), Object.keys(messages['zh-CN'].accessRules))
  const input = rule('/shop', 'POST')
  const original = JSON.stringify(input)
  i18n.global.locale.value = 'zh-CN'
  assert.match(ruleSummary(input, i18n.global.t), /路径.*\/shop，且HTTP 方法.*POST/)
  assert.equal(JSON.stringify(input), original)
  assert.equal(vpnRuleLabel(ACCESS_LABELS, 'vpn', i18n.global.t), '仅 VPN')
  assert.equal(vpnRuleLabel(ACCESS_LABELS, 'unknown', i18n.global.t), 'unknown')
  assert.match(i18n.global.t('accessRules.closeWarning', { site: 'demo.example.com' }), /demo\.example\.com.*停止/)
  assert.match(i18n.global.t('accessRules.certPath', { path: '/.well-known/acme-challenge' }), /\/\.well-known\/acme-challenge/)
  i18n.global.locale.value = 'en'
  assert.equal(ruleSummary(input, i18n.global.t), ruleSummary(input))
})
