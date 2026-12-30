import assert from 'node:assert/strict'
import test from 'node:test'
import { i18n, resolveLocale } from '../i18n/index.ts'
import { messages } from '../i18n/messages.ts'
import { navigationLabel } from '../i18n/navigation.ts'

test('honors explicit language and defaults to browser preference or English', () => {
  assert.equal(resolveLocale('en', 'zh-Hans'), 'en')
  assert.equal(resolveLocale('zh-CN', 'en-US'), 'zh-CN')
  assert.equal(resolveLocale(null, 'zh-TW'), 'zh-CN')
  assert.equal(resolveLocale('invalid', 'fr'), 'en')
})

test('login translations have matching keys and switch without reloading', () => {
  assert.deepEqual(Object.keys(messages.en.login), Object.keys(messages['zh-CN'].login))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('login.title'), '登录')
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('login.title'), 'Sign In')
})

test('navigation labels translate only recognised display strings', () => {
  assert.deepEqual(Object.keys(messages.en.nav), Object.keys(messages['zh-CN'].nav))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(navigationLabel('DB analyzer', i18n.global.t), '数据库分析器')
  assert.equal(navigationLabel('site.example.com', i18n.global.t), 'site.example.com')
  i18n.global.locale.value = 'en'
  assert.equal(navigationLabel('DB analyzer', i18n.global.t), 'DB analyzer')
})
