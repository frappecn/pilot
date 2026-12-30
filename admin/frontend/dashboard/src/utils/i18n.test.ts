import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { readdirSync } from 'node:fs'
import { i18n, resolveLocale } from '../i18n/index.ts'
import { messages } from '../i18n/messages.ts'
import { messages as editorMessages } from '../../../editor/src/i18n/messages.ts'
import { translateMessage, zhCN } from '../../../in-app-embed/src/cloud-settings/catalog.ts'
import { localeStorageKey, savedLocale } from '../../../src/locale.ts'
import { nextTick } from 'vue'
import { navigationLabel } from '../i18n/navigation.ts'
import { relativeTime } from './time.ts'
import { notificationTitle, notificationMessage } from './notificationText.ts'
import { activityLabel } from './activity.ts'
import { cronToLabel, formatTime, weekdayLabel } from './backup.ts'
import { picksToCron } from './cron.ts'
import { castConfigValue, type ConfigKey } from './siteConfig.ts'
import { filterIndex } from '../components/search/utils.ts'
import { marketplaceCategoryLabel, matchesPill, PILLS } from './marketplaceCategories.ts'
import { SETTINGS_GROUPS, SETTINGS_PAGES, GIT_SECTIONS, DATABASE_SECTIONS, SECURITY_SECTIONS } from '../components/settings/sections.ts'
import { PASSWORD_REQUIREMENTS, meetsPasswordRequirements } from './passwordStrength.ts'

test('honors explicit language and defaults to browser preference or English', () => {
  assert.equal(resolveLocale('en', 'zh-Hans'), 'en')
  assert.equal(resolveLocale('zh-CN', 'en-US'), 'zh-CN')
  assert.equal(resolveLocale(null, 'zh-TW'), 'zh-CN')
  assert.equal(resolveLocale('invalid', 'fr'), 'en')
})

test('dashboard and editor catalogs have identical keys and preserve named parameters', () => {
  const flatten = (value: Record<string, unknown>, prefix = ''): Record<string, string> =>
    Object.fromEntries(Object.entries(value).flatMap(([key, message]) =>
      typeof message === 'string'
        ? [[`${prefix}${key}`, message]]
        : Object.entries(flatten(message as Record<string, unknown>, `${prefix}${key}.`)),
    ))
  const parameters = (message: string) =>
    [...new Set([...message.matchAll(/\{\w+\}/g)].map(match => match[0]))].sort()
  for (const catalog of [messages, editorMessages]) {
    const english = flatten(catalog.en)
    const chinese = flatten(catalog['zh-CN'])
    assert.deepEqual(Object.keys(english).sort(), Object.keys(chinese).sort())
    for (const key of Object.keys(english)) {
      // English may repeat {count} in plural alternatives; Chinese need not.
      assert.deepEqual(parameters(chinese[key]), parameters(english[key]), key)
    }
  }
})

test('language switch updates document language and persists the shared preference', async () => {
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map<string, string>()
  const document = { documentElement: { lang: '' } }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: document })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } })
  try {
    i18n.global.locale.value = 'en'
    await nextTick()
    i18n.global.locale.value = 'zh-CN'
    await nextTick()
    assert.equal(document.documentElement.lang, 'zh-CN')
    assert.equal(savedLocale(), 'zh-CN')
    assert.equal(resolveLocale(savedLocale(), 'en-US'), 'zh-CN')
    i18n.global.locale.value = 'en'
    await nextTick()
    assert.equal(document.documentElement.lang, 'en')
    assert.equal(savedLocale(), 'en')
  } finally {
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor)
    else Reflect.deleteProperty(globalThis, 'document')
    if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('editor and dashboard use the same locale preference and preserve unsaved-file warning', () => {
  assert.equal(localeStorageKey, 'pilot-language')
  assert.deepEqual(Object.keys(editorMessages.en.editor), Object.keys(editorMessages['zh-CN'].editor))
  assert.match(editorMessages['zh-CN'].editor.discardMsg.replace('{name}', 'site_config.json'), /site_config\.json.*未保存/)
  assert.equal(editorMessages['zh-CN'].editor.readOnly, '切换至只读')
})

test('editor file operation and search messages preserve filenames and replacement counts', () => {
  const zh = editorMessages['zh-CN'].editor
  assert.match(zh.deleteMsg.replace('{name}', 'config.json'), /删除 config\.json/)
  assert.match(zh.replaceWarning.replace('{files}', '2').replace('{hits}', '17'), /2.*17/)
  assert.match(zh.conflicts.replace('{count}', '3'), /3.*冲突/)
})

test('editor Git action warnings retain raw branch, file and remote error values', () => {
  const zh = editorMessages['zh-CN'].editor
  assert.match(zh.forcePushConfirm.replace('{error}', 'non-fast-forward'), /non-fast-forward.*强制推送/)
  assert.match(zh.diskConflict.replace('{name}', 'app.py'), /app\.py.*其他进程修改/)
  assert.match(zh.discardGit.replace('{name}', 'app.py'), /放弃.*app\.py/)
  assert.equal(zh.override, '覆盖')
})

test('cloud fallback translation respects host catalogs, English and placeholders', () => {
  assert.equal(translateMessage('Cloud Settings', [], 'zh-CN', { 'Cloud Settings': '宿主翻译' }), '宿主翻译')
  assert.equal(translateMessage('Cloud Settings', [], 'zh-CN', {}), '云设置')
  assert.equal(translateMessage('Cloud Settings', [], 'en'), 'Cloud Settings')
  assert.equal(translateMessage("Couldn't finish: {0}.", ['migrate'], 'zh-CN'), '未能完成：migrate。')
  assert.equal(translateMessage('Unknown {0}', ['site.test'], 'zh-CN'), 'Unknown site.test')
  assert.match(zhCN['Cancel your plan and delete this site. You confirm it in Frappe Cloud.'], /取消套餐并删除.*Frappe Cloud.*确认/)
  assert.match(zhCN["You don't have permission to do this."], /没有.*权限/)
})

test('cloud site administration translations preserve DNS, deletion and typed config warnings', () => {
  assert.match(translateMessage("The backup from {0} will be deleted. This can't be undone.", ['2026-12-30'], 'zh-CN'), /2026-12-30.*删除.*无法撤销/)
  assert.match(translateMessage('{0} will stop pointing to this site. You can add it again later.', ['example.test'], 'zh-CN'), /example\.test.*不再指向.*重新添加/)
  assert.equal(translateMessage('Option {0}: {1} record', [1, 'CNAME'], 'zh-CN'), '选项 1：CNAME 记录')
  assert.match(zhCN['Numbers, true, false and JSON are saved as-is. Anything else is saved as text.'], /true.*false.*JSON.*原样.*文本/)
  assert.equal(translateMessage('maintenance_mode', [], 'zh-CN'), 'maintenance_mode')
})

test('cloud marketplace distinguishes disabling from destructive uninstall', () => {
  const title = 'ERPNext'
  const translate = (m: string) => translateMessage(m, [title], 'zh-CN')
  assert.match(translate('{0} stops working on the site. Its data stays, so installing it again brings it back.'), /ERPNext.*数据会保留.*重新安装/)
  assert.match(translate('{0} stops working, and all of its data is deleted.'), /ERPNext.*所有数据.*删除/)
  assert.match(translate('Everything {0} stores on this site is deleted. Back the site up first if you need the data.'), /所有数据.*删除.*先备份/)
  assert.match(zhCN['Your site is read-only until the update finishes.'], /更新完成之前.*只读/)
  assert.equal(translateMessage('Needs Version {0}', ['15.1'], 'zh-CN'), '需要版本 15.1')
})

test('cloud billing translations retain payment amounts, refund, automatic debit and permanent disk risk', () => {
  assert.match(translateMessage('Your next payment of {0} is charged to it automatically.', ['USD 25'], 'zh-CN'), /USD 25.*自动.*扣除/)
  assert.match(translateMessage('Razorpay shows a high limit. We charge only your monthly bill and refund the {0} setup payment.', ['₹1'], 'zh-CN'), /仅收取.*每月账单.*退还 ₹1/)
  assert.match(zhCN['You can switch back later, but the disk stays at the larger size.'], /切回.*磁盘.*保持较大/)
  assert.match(translateMessage('Your site goes offline for a few minutes while it moves to {0}. A progress page brings you back when it is ready.', ['Pro'], 'zh-CN'), /Pro.*离线几分钟/)
  assert.match(translateMessage('Your site on Frappe Cloud is stopped. Upgrade before {0} to keep it and its data.', ['2027-01-15'], 'zh-CN'), /2027-01-15.*保留站点及其数据/)
})

test('cloud catalog covers static translation messages and retains numbered placeholders', () => {
  const root = new URL('../../../in-app-embed/src/cloud-settings/', import.meta.url)
  const raw = new Set(['Frappe', 'Frappe Cloud', 'GitHub', 'GSTIN', 'HTTPS', 'UPI', 'Visa, Mastercard, RuPay, Amex'])
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!/\.(vue|ts)$/.test(file)) continue
    const source = readFileSync(new URL(file.replaceAll('\\', '/'), root), 'utf8')
    for (const match of source.matchAll(/__\(\s*(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/g)) {
      assert.ok(raw.has(match[2]) || Object.hasOwn(zhCN, match[2]), `Missing cloud translation: ${match[2]}`)
    }
  }
  for (const [english, chinese] of Object.entries(zhCN)) {
    const placeholders = (value: string) => [...value.matchAll(/\{\d+\}/g)].map(match => match[0]).sort()
    assert.deepEqual(placeholders(chinese), placeholders(english), english)
  }
})

test('onboarding and update dialogs preserve repo scope, selected counts and bench-wide warnings', () => {
  assert.deepEqual(Object.keys(messages.en.onboardingChecklist), Object.keys(messages['zh-CN'].onboardingChecklist))
  assert.deepEqual(Object.keys(messages.en.updateAppsDialog), Object.keys(messages['zh-CN'].updateAppsDialog))
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('onboardingChecklist.scopeHint', { scope: 'repo' }), /repo/)
  assert.equal(i18n.global.t('onboardingChecklist.progress', { done: 2, total: 3 }), '已完成 2/3 项')
  assert.match(i18n.global.t('updateAppsDialog.allSites'), /所有站点/)
  assert.equal(i18n.global.t('updateAppsDialog.selected', { count: 2, total: 5 }), '已选择 2/5 个')
  i18n.global.locale.value = 'en'
})

test('notification display preserves event data, site names, and unknown alert text', () => {
  const item = { event: 'task_failed', title: 'Restore site failed', site: 'site.test', message: 'site.test: see the task log for the failure.' }
  i18n.global.locale.value = 'zh-CN'
  assert.match(notificationTitle(item, 'zh-CN', i18n.global.t), /恢复站点.*失败/)
  assert.match(notificationMessage(item, 'zh-CN', i18n.global.t), /site\.test.*任务日志/)
  assert.equal(notificationTitle({ ...item, title: 'Custom alert' }, 'zh-CN', i18n.global.t), 'Custom alert')
  assert.equal(notificationMessage({ ...item, message: 'raw stack trace' }, 'zh-CN', i18n.global.t), 'raw stack trace')
  assert.equal(notificationTitle(item, 'en', i18n.global.t), item.title)
  assert.match(notificationMessage({ event: 'backups_failing', title: '', message: '5 backup attempts failed since the last successful backup.' }, 'zh-CN', i18n.global.t), /5/)
  i18n.global.locale.value = 'en'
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

test('search matches both languages without modifying resource names or routes', () => {
  const item = { name: '数据库分析器', sourceName: 'DB analyzer', icon: 'database', route: '/database/analyzer' }
  const resource = { name: 'site.example.com', icon: 'globe', route: '/sites/site.example.com' }
  const index = { Pages: { label: '页面', items: [item] }, Sites: { label: '站点', items: [resource] } }
  for (const query of ['数据库', 'DB analyzer', '页面', 'Pages']) {
    assert.deepEqual(filterIndex(index, query), { Pages: index.Pages })
  }
  assert.deepEqual(filterIndex(index, 'site.example.com'), { Sites: index.Sites })
})

test('setup messages have matching keys and retain technical parameters', () => {
  assert.deepEqual(Object.keys(messages.en.setup), Object.keys(messages['zh-CN'].setup))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('setup.useBranch', { branch: 'version-16' }), '使用分支“version-16”')
  assert.equal(i18n.global.t('setup.passwordRequired', { database: 'PostgreSQL' }), '必须填写 PostgreSQL 密码')
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('setup.incorrectCredentials', { database: 'MariaDB' }), 'Incorrect MariaDB credentials.')
})

test('site labels pluralize app counts and retain search text', () => {
  assert.deepEqual(Object.keys(messages.en.sites), Object.keys(messages['zh-CN'].sites))
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('sites.appCount', 1), '1 app')
  assert.equal(i18n.global.t('sites.appCount', 0), '0 apps')
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('sites.appCount', 4), '4 个应用')
  assert.equal(i18n.global.t('sites.noApps', { query: 'erpnext' }), '没有与“erpnext”匹配的应用')
  i18n.global.locale.value = 'en'
})

test('site details preserve app and site identifiers in translated notices', () => {
  assert.deepEqual(Object.keys(messages.en.siteDetail), Object.keys(messages['zh-CN'].siteDetail))
  const values = { app: 'ERPNext', site: 'demo.example.com' }
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('siteDetail.installed', values), 'ERPNext installed on demo.example.com')
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('siteDetail.uninstalled', values), '已从 demo.example.com 卸载 ERPNext')
  i18n.global.locale.value = 'en'
})

test('clone dialog includes both safety warnings and explicit paused states', () => {
  assert.deepEqual(Object.keys(messages.en.clone), Object.keys(messages['zh-CN'].clone))
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('clone.sameBenchWarning'), /共享应用代码/)
  assert.match(i18n.global.t('clone.otherBenchWarning'), /支持复制过来的数据库/)
  assert.equal(i18n.global.t('clone.schedulerPaused'), '调度器已暂停')
  assert.equal(i18n.global.t('clone.mailDisabled'), '已禁用外发邮件')
  i18n.global.locale.value = 'en'
})

test('bench management preserves name and irreversible deletion warning', () => {
  assert.deepEqual(Object.keys(messages.en.benches), Object.keys(messages['zh-CN'].benches))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('benches.dropTitle', { bench: 'test-bench' }), '删除 test-bench')
  assert.match(i18n.global.t('benches.dropWarning'), /永久删除/)
  assert.match(i18n.global.t('benches.stopWarning'), /站点将离线/)
  i18n.global.locale.value = 'en'
})

test('new bench provisioning messages preserve DNS and elapsed-time values', () => {
  assert.deepEqual(Object.keys(messages.en.newBench), Object.keys(messages['zh-CN'].newBench))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('newBench.domainPoints', { domain: 'admin.example.com' }), 'admin.example.com 指向此服务器')
  assert.equal(i18n.global.t('newBench.opensWhenReady', { elapsed: '1:05' }), '1:05 · 就绪后自动打开')
  assert.match(i18n.global.t('newBench.dnsRecord'), /DNS A 记录/)
  i18n.global.locale.value = 'en'
})

test('site overview translates certificate status, counts and relative times', () => {
  assert.deepEqual(Object.keys(messages.en.overview), Object.keys(messages['zh-CN'].overview))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('overview.expires', { days: 14 }), '14 天后到期')
  assert.equal(i18n.global.t('overview.runs', { count: '1,234' }), '共 1,234 次运行')
  assert.equal(relativeTime(Date.now(), 'zh-CN'), '现在')
  i18n.global.locale.value = 'en'
  assert.equal(relativeTime(Date.now(), 'en'), 'now')
})

test('backup schedule uses localized display without changing UTC cron and retention warning', () => {
  assert.deepEqual(Object.keys(messages.en.backup), Object.keys(messages['zh-CN'].backup))
  const cron = picksToCron({ frequency: 'weekly', weekday: 2, monthDay: 1, hour: 14, minute: 5 })
  const original = cronToLabel(cron)
  i18n.global.locale.value = 'zh-CN'
  assert.equal(cronToLabel(cron, 'zh-CN', i18n.global.t), `每${weekdayLabel(2, 'zh-CN')} ${formatTime(14, 5, 'zh-CN')}`)
  assert.equal(cronToLabel(cron), original)
  assert.match(i18n.global.t('backup.irreversible'), /无法恢复/)
  assert.match(i18n.global.t('backup.fifoHint'), /清理更早/)
  i18n.global.locale.value = 'en'
})

test('app removal and branch switch preserve identifiers and data-loss scope', () => {
  assert.deepEqual(Object.keys(messages.en.app), Object.keys(messages['zh-CN'].app))
  i18n.global.locale.value = 'zh-CN'
  const warning = i18n.global.t('app.dropWarning', { app: 'ERPNext', site: 'demo.example.com' })
  assert.match(warning, /ERPNext.*demo\.example\.com.*删除.*先备份/)
  assert.match(i18n.global.t('app.listingWarning', { app: 'ERPNext', site: 'demo' }), /保留在数据库/)
  assert.match(i18n.global.t('app.branchWarning', { app: 'ERPNext', branch: 'version-16' }), /version-16.*所有站点/)
  i18n.global.locale.value = 'en'
})

test('config metadata translates every known key while retaining raw values and secret validation', () => {
  const keys: ConfigKey[] = JSON.parse(readFileSync(new URL('./siteConfigKeys.json', import.meta.url), 'utf8'))
  assert.deepEqual(Object.keys(messages.en.configTitles), keys.map(({ key }) => key))
  assert.deepEqual(Object.keys(messages['zh-CN'].configTitles), keys.map(({ key }) => key))
  for (const { key, title, description } of keys) {
    i18n.global.locale.value = 'en'
    assert.equal(i18n.global.t(`configTitles.${key}`), title)
    if (description) assert.equal(i18n.global.t(`configDescriptions.${key}`, { site: '{site}' }), description)
  }
  i18n.global.locale.value = 'zh-CN'
  assert.equal(castConfigValue('true', 'Boolean', i18n.global.t), true)
  assert.deepEqual(castConfigValue('{"ignore_csrf":false}', 'JSON', i18n.global.t), { ignore_csrf: false })
  assert.throws(() => castConfigValue('', 'Password', i18n.global.t), /请输入值/)
  assert.match(i18n.global.t('configDescriptions.enable_frappe_logger', { site: '{site}' }), /\.\/sites\/\{site\}\/logs\/frappe\.web\.log/)
  assert.match(i18n.global.t('config.writeOnly'), /不会显示/)
  i18n.global.locale.value = 'en'
})

test('site settings retain destructive warnings, backup retention and domain text', () => {
  assert.deepEqual(Object.keys(messages.en.siteSettings), Object.keys(messages['zh-CN'].siteSettings))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('siteSettings.dropDesc', { site: 'demo.example.com' }), '永久删除 demo.example.com 及其所有数据。')
  assert.match(i18n.global.t('siteSettings.dropWarning'), /数据库及所有文件将被删除.*30 天/)
  assert.match(i18n.global.t('siteSettings.resetWarning'), /记录将被清除.*应用仍会保留/)
  assert.match(i18n.global.t('siteSettings.migrateWarning'), /中断服务/)
  assert.equal(i18n.global.t('siteSettings.keepOld', { site: 'demo.example.com' }), '同时保留 demo.example.com 的访问')
  i18n.global.locale.value = 'en'
})

test('restore workflow preserves file extensions, progress, identifiers and authorization scope', () => {
  assert.deepEqual(Object.keys(messages.en.restore), Object.keys(messages['zh-CN'].restore))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('restore.uploading', { percent: 42 }), '正在上传 42%')
  assert.equal(i18n.global.t('restore.uploaded', { file: 'backup.sql.gz' }), 'backup.sql.gz · 已上传')
  assert.match(i18n.global.t('restore.databaseHint'), /\.sql\.gz.*\.sql/)
  assert.match(i18n.global.t('restore.configHint'), /-site_config_backup\.json/)
  assert.match(i18n.global.t('restore.approval', { site: 'demo.example.com' }), /验证码.*demo\.example\.com.*备份/)
  assert.equal(i18n.global.t('restore.skipPatches'), '跳过执行失败的补丁')
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('restore.restoreParts', { count: 3 }), 'Restore 3 parts')
})

test('VPN management retains the public-access and rescue instructions', () => {
  assert.deepEqual(Object.keys(messages.en.vpn), Object.keys(messages['zh-CN'].vpn))
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('vpn.enforceHint', { command: 'pilot setup production' }), /pilot setup production/)
  assert.match(i18n.global.t('vpn.portHint'), /80.*443.*127\.0\.0\.1/)
  assert.match(i18n.global.t('vpn.onlyDevices', { host: 'pilot.example.com' }), /仅.*VPN.*pilot\.example\.com/)
  assert.match(i18n.global.t('vpn.centralWarning'), /Frappe Cloud.*仍然.*管理/)
  assert.match(i18n.global.t('vpn.removeWarning', { name: 'Office VPN' }), /Office VPN.*所有人开放/)
  i18n.global.locale.value = 'en'
})

test('marketplace categories and install messages keep the registry identifiers', () => {
  assert.deepEqual(Object.keys(messages.en.marketplace), Object.keys(messages['zh-CN'].marketplace))
  assert.deepEqual(Object.keys(messages.en.marketplaceCategory), Object.keys(messages['zh-CN'].marketplaceCategory))
  const app = { category: 'CRM Integration' }
  i18n.global.locale.value = 'zh-CN'
  assert.equal(marketplaceCategoryLabel(app.category, i18n.global.t), 'CRM 集成')
  assert.equal(matchesPill(app, 'Integrations'), true)
  assert.equal(matchesPill(app, '集成'), false)
  assert.equal(marketplaceCategoryLabel('External category', i18n.global.t), 'External category')
  assert.equal(i18n.global.t('marketplace.siteInstalled', { count: '3 个应用', app: 'ERPNext' }), '3 个应用 · 已安装 ERPNext')
  assert.match(i18n.global.t('marketplace.needsFrappe', { version: 'v16' }), /Frappe v16/)
  i18n.global.locale.value = 'en'
  for (const pill of PILLS) assert.equal(marketplaceCategoryLabel(pill, i18n.global.t), pill)
  assert.equal(i18n.global.t('marketplace.appCount', { count: 1 }), '1 app')
  assert.equal(i18n.global.t('marketplace.appCount', { count: 3 }), '3 apps')
})

test('app creation messages retain branch names and normalized names', () => {
  assert.deepEqual(Object.keys(messages.en.appCreation), Object.keys(messages['zh-CN'].appCreation))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('appCreation.useBranch', { branch: 'feature/v16' }), '使用分支“feature/v16”')
  assert.equal(i18n.global.t('appCreation.createdAs', { app: 'people_ops' }), '将以 people_ops 创建。')
  assert.match(i18n.global.t('appCreation.onSite', { site: 'demo.example.com' }), /demo\.example\.com/)
  assert.match(i18n.global.t('appCreation.connectAccount'), /连接账户.*仓库/)
  assert.match(i18n.global.t('appCreation.githubWorkflow'), /GitHub Actions.*单元测试/)
  i18n.global.locale.value = 'en'
})

test('log viewer messages preserve raw error text, counts and shortcuts', () => {
  assert.deepEqual(Object.keys(messages.en.logs), Object.keys(messages['zh-CN'].logs))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('logs.error', { message: 'ERROR 1045: Access denied' }), '错误：ERROR 1045: Access denied')
  assert.equal(i18n.global.t('logs.lines', { count: 200 }), '200 行')
  assert.match(i18n.global.t('logs.prevShortcut'), /Shift\+Enter/)
  assert.equal(i18n.global.t('logs.stopLiveTail'), '停止实时跟踪')
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('logs.matches', { count: 1 }), '1 match')
  assert.equal(i18n.global.t('logs.matches', { count: 2 }), '2 matches')
})

test('Python console translations keep write confirmation and exit code meaning', () => {
  assert.deepEqual(Object.keys(messages.en.console), Object.keys(messages['zh-CN'].console))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('console.exitCode', { code: 17 }), '退出码 17')
  assert.match(i18n.global.t('console.writeWarning'), /更改.*保存到数据库/)
  assert.match(i18n.global.t('console.lastBackup', { time: '2 小时前' }), /2 小时前/)
  assert.match(i18n.global.t('console.shortcut'), /Ctrl Enter/)
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('console.writeWarning'), 'Changes this script makes will be saved to the database.')
})

test('SQL console localizes result metadata but never alters SQL values', () => {
  assert.deepEqual(Object.keys(messages.en.sqlConsole), Object.keys(messages['zh-CN'].sqlConsole))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('sqlConsole.affected', { count: 17 }), '影响 17 行')
  assert.match(i18n.global.t('sqlConsole.writeWarning'), /更改.*保存到数据库/)
  assert.equal(i18n.global.t('sqlConsole.rowRange', { range: '11–20', total: 300 }), '共 300 行，当前 11–20 行')
  assert.equal(i18n.global.t('sqlConsole.truncated'), '（已截断）')
  i18n.global.locale.value = 'en'
  assert.equal(i18n.global.t('sqlConsole.writeWarning'), 'Changes this query makes will be saved to the database.')
})

test('server settings translations retain route IDs, restart consequences and unsaved-change warnings', () => {
  assert.deepEqual(Object.keys(messages.en.settingsNav), Object.keys(messages['zh-CN'].settingsNav))
  assert.deepEqual(Object.keys(messages.en.settingsBench), Object.keys(messages['zh-CN'].settingsBench))
  const sections = [...SETTINGS_PAGES, ...GIT_SECTIONS, ...DATABASE_SECTIONS, ...SECURITY_SECTIONS]
  i18n.global.locale.value = 'en'
  for (const section of sections) assert.equal(i18n.global.t(`settingsNav.${section.id}`), section.label)
  for (const group of SETTINGS_GROUPS.filter(({ label }) => label)) {
    assert.equal(i18n.global.t(`settingsNav.${group.label}`), group.label)
  }
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('settingsBench.restartWarning'), /站点.*暂停.*任务.*停止/)
  assert.match(i18n.global.t('settingsBench.devDesc', { command: 'pilot start' }), /pilot start/)
  assert.match(i18n.global.t('settingsNav.discardWarning'), /未保存.*丢失/)
  assert.equal(i18n.global.t('settingsNav.ssh-keys'), 'SSH 密钥')
  i18n.global.locale.value = 'en'
})

test('account security messages retain credential policy and irreversible consequences', () => {
  assert.deepEqual(Object.keys(messages.en.accountSecurity), Object.keys(messages['zh-CN'].accountSecurity))
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('accountSecurity.lastDeviceWarning'), /唯一.*关闭.*恢复码.*删除/)
  assert.match(i18n.global.t('accountSecurity.regenerateWarning'), /当前恢复码.*失效/)
  assert.match(i18n.global.t('accountSecurity.saveCodesWarning'), /只显示一次.*只能使用一次/)
  assert.match(i18n.global.t('accountSecurity.lastKeyWarning'), /最后.*无法通过 SSH/)
  assert.match(i18n.global.t('accountSecurity.revokeWarning'), /立即退出.*当前浏览器保持登录/)
  assert.match(i18n.global.t('accountSecurity.minLength'), /8/)
  assert.equal(meetsPasswordRequirements('Abcdef1!'), true)
  assert.equal(meetsPasswordRequirements('abcdef1!'), false)
  i18n.global.locale.value = 'en'
  for (const req of PASSWORD_REQUIREMENTS) assert.equal(i18n.global.t(req.key), req.label)
})

test('Git settings translation retains token masking, repo scope and read-only access', () => {
  assert.deepEqual(Object.keys(messages.en.gitSettings), Object.keys(messages['zh-CN'].gitSettings))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(i18n.global.t('gitSettings.tokenPreview', { suffix: '9abc' }), '个人访问令牌 · ****9abc')
  assert.match(i18n.global.t('gitSettings.tokenScope'), /repo/)
  assert.match(i18n.global.t('gitSettings.replaceToken'), /只读访问权限/)
  assert.match(i18n.global.t('gitSettings.disconnectWarning'), /失去.*访问权限.*无法安装私有应用/)
  assert.equal(i18n.global.t('gitSettings.connectedAs', { username: 'octocat' }), '已连接为 octocat')
  i18n.global.locale.value = 'en'
})

test('object storage translations retain S3 endpoint and backup-disconnect semantics', () => {
  assert.deepEqual(Object.keys(messages.en.objectStorage), Object.keys(messages['zh-CN'].objectStorage))
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('objectStorage.whyDesc'), /S3.*异地备份.*快照/)
  assert.match(i18n.global.t('objectStorage.disconnectWarning'), /重新连接.*备份.*不再.*存储桶/)
  assert.match(i18n.global.t('objectStorage.endpointHint'), /AWS.*DigitalOcean.*Hetzner/)
  assert.equal(i18n.global.t('objectStorage.accessKeySummary', { key: 'TEST-ACCESS-ID' }), '访问密钥 TEST-ACCESS-ID')
  i18n.global.locale.value = 'en'
})

test('mail and notification translations preserve event IDs, headers and validation bounds', () => {
  for (const section of ['mailSettings', 'notifications', 'webhookEvents'] as const) {
    assert.deepEqual(Object.keys(messages.en[section]), Object.keys(messages['zh-CN'][section]))
  }
  const backend = readFileSync(new URL('../../../../../pilot/config/webhook.py', import.meta.url), 'utf8')
  const eventBlock = backend.match(/WEBHOOK_EVENTS = \{([\s\S]*?)\}/)?.[1] ?? ''
  const pairs = [...eventBlock.matchAll(/"([a-z_]+)": "([^"]+)"/g)].map(([, key, label]) => [key, label])
  assert.deepEqual(Object.fromEntries(pairs), messages.en.webhookEvents)
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('mailSettings.portInvalid'), /1.*65535/)
  assert.match(i18n.global.t('mailSettings.ssl'), /SSL.*STARTTLS/)
  assert.match(i18n.global.t('notifications.limitInvalid'), /1.*100/)
  assert.match(i18n.global.t('notifications.endpointsDesc', { authorization: 'Authorization', signature: 'X-Pilot-Signature-256' }), /JSON POST.*Authorization.*X-Pilot-Signature-256/)
  assert.equal(i18n.global.t('notifications.testStatusBody', { status: 503, body: 'Service unavailable' }), '端点响应状态为 503：Service unavailable')
  assert.equal(i18n.global.t('webhookEvents.site_restored'), '站点已恢复')
  i18n.global.locale.value = 'en'
})

test('AI settings retain provider, model and endpoint values in translated hints', () => {
  assert.deepEqual(Object.keys(messages.en.llmSettings), Object.keys(messages['zh-CN'].llmSettings))
  i18n.global.locale.value = 'zh-CN'
  assert.match(i18n.global.t('llmSettings.apiBaseError', { provider: 'LocalAI', example: 'http://your-host:8000/v1' }), /LocalAI.*http:\/\/your-host:8000\/v1/)
  assert.match(i18n.global.t('llmSettings.modelSummary', { model: 'llama3.1' }), /llama3\.1.*API 密钥已设置/)
  assert.match(i18n.global.t('llmSettings.whyDesc'), /litellm.*日志/)
  i18n.global.locale.value = 'en'
})

test('activity summaries preserve resource names and revocation consequences', () => {
  assert.deepEqual(Object.keys(messages.en.activity), Object.keys(messages['zh-CN'].activity))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('activity.revokeWarning'), /令牌.*失效.*重新登录/)
  assert.equal(t('activity.sessionTitle', { id: 'test-jti' }), '会话 - test-jti')
  assert.equal(activityLabel({ type: 'backup', event: 'download', site: 'example.test', logged_at: '' }, t), '已下载备份文件（站点：example.test）')
  assert.match(activityLabel({ type: 'console_script', commit: true, site: 'example.test', logged_at: '' }, t), /提交事务.*example.test/)
  assert.equal(activityLabel({ type: 'custom', event: 'unknown', logged_at: '' }, t), 'custom unknown')
  i18n.global.locale.value = 'en'
})

test('firewall translation preserves lockout and Cloudflare certificate renewal warnings', () => {
  assert.deepEqual(Object.keys(messages.en.firewall), Object.keys(messages['zh-CN'].firewall))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('firewall.denyNeedsAllow'), /至少.*允许.*无法访问/)
  assert.match(t('firewall.lockout', { allow: '允许', ip: '203.0.113.4' }), /203\.0\.113\.4.*允许.*无法访问/)
  assert.match(t('firewall.productionWarning', { command: 'pilot setup production' }), /pilot setup production/)
  assert.match(t('firewall.tlsWarning', { strict: 'Full (strict)', https: 'Always Use HTTPS' }), /Full \(strict\).*Always Use HTTPS.*关闭.*HTTP/)
  i18n.global.locale.value = 'en'
})

test('database configuration translations preserve bounds, restart and binlog retention consequences', () => {
  assert.deepEqual(Object.keys(messages.en.databaseConfig), Object.keys(messages['zh-CN'].databaseConfig))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('databaseConfig.range', { min: 1, max: 100 }), /1.*100/)
  assert.match(t('databaseConfig.rollbackWarning'), /并发.*失败.*仅适用.*新连接/)
  assert.match(t('databaseConfig.restartTitle'), /重启 MariaDB/)
  assert.match(t('databaseConfig.retentionOff'), /关闭.*保留/)
  assert.match(t('databaseConfig.requiresVersion'), /MariaDB 11\.4/)
  assert.equal(t('databaseConfig.edit', { name: 'innodb_snapshot_isolation' }), '编辑 innodb_snapshot_isolation')
  i18n.global.locale.value = 'en'
})

test('database quick actions retain service disruption warning and memory limits', () => {
  assert.deepEqual(Object.keys(messages.en.databaseQuick), Object.keys(messages['zh-CN'].databaseQuick))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  for (const key of ['restartWarning', 'enableWarning', 'disableWarning']) {
    assert.match(t(`databaseQuick.${key}`), /站点.*Web.*Worker.*计划任务.*短暂.*失去数据库连接/)
  }
  assert.match(t('databaseQuick.dynamicMax', { limit: '2 GB' }), /2 GB.*无需重启/)
  assert.match(t('databaseQuick.managedDisclaimer'), /仅适用于.*Pilot.*MariaDB/)
  assert.match(t('databaseQuick.memoryDesc', { total: '16 GB' }), /MariaDB.*应用.*16 GB/)
  i18n.global.locale.value = 'en'
})

test('storage translations preserve binlog purge consequences and sizes', () => {
  assert.deepEqual(Object.keys(messages.en.storage), Object.keys(messages['zh-CN'].storage))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('storage.purgeWarning', { size: '5 GB' }), /除最新.*所有.*删除.*5 GB.*复制.*时间点恢复/)
  assert.match(t('storage.onlyOne'), /一个.*暂无可清理/)
  assert.equal(t('storage.diskUsage', { used: '10 GB', total: '20 GB' }), '10 GB / 20 GB')
  i18n.global.locale.value = 'en'
})

test('database analyzer translations retain process ID, transaction rollback and server-wide purge risks', () => {
  assert.deepEqual(Object.keys(messages.en.analyzer), Object.keys(messages['zh-CN'].analyzer))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('analyzer.rollback'), /回滚.*未完成.*事务/)
  assert.match(t('analyzer.sharedWarning'), /所有 Bench.*时间点恢复.*复制/)
  assert.match(t('analyzer.newestWarning'), /最新.*正在使用.*所有较旧/)
  assert.equal(t('analyzer.connection', { id: 432 }), '连接 432')
  assert.equal(t('analyzer.range', { first: 'mariadb-bin.000001', last: '000010' }), 'mariadb-bin.000001 至 .000010')
  i18n.global.locale.value = 'en'
  assert.equal(t('analyzer.deleteCount', { count: 2 }), 'Delete 2 files')
})

test('database reports retain deadlock setting, transaction IDs and restart notices', () => {
  assert.deepEqual(Object.keys(messages.en.dbReports), Object.keys(messages['zh-CN'].dbReports))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('dbReports.deadlockOffDesc'), /innodb_print_all_deadlocks.*ON.*InnoDB/)
  assert.match(t('dbReports.noErrorLogDesc'), /MariaDB.*journal.*重启数据库/)
  assert.match(t('dbReports.slowOffDesc'), /重启数据库.*MariaDB/)
  assert.equal(t('dbReports.transaction', { id: 'TX-77' }), '事务 TX-77')
  assert.match(t('dbReports.waited', { mode: 'X', table: 'tabSales Invoice' }), /tabSales Invoice.*X/)
  i18n.global.locale.value = 'en'
})

test('database size labels preserve sizes, search terms and site names', () => {
  assert.deepEqual(Object.keys(messages.en.dbSize), Object.keys(messages['zh-CN'].dbSize))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.equal(t('dbSize.shown', { shown: 15, total: 30 }), '15 / 30')
  assert.match(t('dbSize.matchNone', { query: 'tabSales Invoice' }), /tabSales Invoice/)
  assert.match(t('dbSize.binlogCount', { files: t('analyzer.fileCount', { count: 3 }), size: '2 GB' }), /3.*2 GB/)
  assert.equal(t('dbSize.open', { site: 'example.test' }), '打开 example.test')
  i18n.global.locale.value = 'en'
})

test('system info and version translations preserve update schedule, commands and version', () => {
  assert.deepEqual(Object.keys(messages.en.systemInfo), Object.keys(messages['zh-CN'].systemInfo))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('systemInfo.autoSchedule'), /每天 UTC 00:00/)
  assert.match(t('systemInfo.manualRestart', { command: 'pilot start' }), /停止 pilot start.*重新运行/)
  assert.match(t('systemInfo.latest', { version: 'v0.1.2' }), /v0\.1\.2/)
  assert.match(t('systemInfo.benchesRunning'), /Bench.*保持运行/)
  i18n.global.locale.value = 'en'
})

test('system analytics translation retains metric series IDs, alert threshold and window', () => {
  assert.deepEqual(Object.keys(messages.en.analytics), Object.keys(messages['zh-CN'].analytics))
  assert.deepEqual(Object.keys(messages.en.metricSeries), Object.keys(messages['zh-CN'].metricSeries))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.equal(t('analytics.1h'), '1 小时')
  assert.match(t('analytics.alertAt', { limit: 95 }), /95%/)
  assert.equal(t('metricSeries.Busy IOWait'), 'I/O 等待')
  assert.equal(t('analytics.wouldBlock'), '将被阻止')
  i18n.global.locale.value = 'en'
})

test('insight labels preserve buffer pool thresholds and uptime endpoint', () => {
  assert.deepEqual(Object.keys(messages.en.insights), Object.keys(messages['zh-CN'].insights))
  assert.deepEqual(Object.keys(messages.en.dbMetricSeries), Object.keys(messages['zh-CN'].dbMetricSeries))
  i18n.global.locale.value = 'zh-CN'
  const t = i18n.global.t
  assert.match(t('insights.highPool'), /65%/)
  assert.match(t('insights.lowPool'), /15%/)
  assert.match(t('insights.highMiss'), /1%/)
  assert.match(t('insights.pingHint', { path: '/api/method/ping' }), /\/api\/method\/ping/)
  assert.match(t('insights.prodDesc'), /生产环境.*探测/)
  i18n.global.locale.value = 'en'
})
