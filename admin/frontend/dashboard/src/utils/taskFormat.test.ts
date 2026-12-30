import assert from 'node:assert/strict'
import test from 'node:test'

import {
  commandLabel,
  fmtDuration,
  isTaskActive,
  isTaskCancellable,
  redirectRouteOnSuccess,
  SERVER_SCOPE,
  siteLabel,
  siteRoute,
  statusConfig,
  taskDuration,
  taskLastRun,
  taskInputs,
  taskScope,
} from './taskFormat.ts'

import { relativeTime } from './time.ts'
import { i18n } from '../i18n/index.ts'
import { messages } from '../i18n/messages.ts'

test('queued tasks have their own presentation', () => {
  assert.equal(statusConfig({ status: 'queued' }).label, 'Queued')
  assert.equal(statusConfig({ status: 'queued' }).theme, 'blue')
})

test('task translations preserve command, status and scope values used in filters', () => {
  assert.deepEqual(Object.keys(messages.en.tasks), Object.keys(messages['zh-CN'].tasks))
  assert.deepEqual(Object.keys(messages.en.taskCommands), Object.keys(messages['zh-CN'].taskCommands))
  i18n.global.locale.value = 'zh-CN'
  assert.equal(commandLabel('restore-site', i18n.global.t), '恢复站点')
  assert.equal(commandLabel('future-command', i18n.global.t), 'Future Command')
  assert.deepEqual(statusConfig({ status: 'queued' }, i18n.global.t), { label: '排队中', theme: 'blue' })
  assert.equal(taskDuration({ status: 'queued', queue_position: 3 }, i18n.global.t), '队列中第 3 位')
  assert.equal(siteLabel({ command: 'migrate', args: { site: 'demo.example.com' } }), 'demo.example.com')
  assert.equal(siteLabel({ command: 'build', args: {} }), SERVER_SCOPE)
  i18n.global.locale.value = 'en'
  for (const command of Object.keys(messages.en.taskCommands)) {
    assert.equal(commandLabel(command, i18n.global.t), commandLabel(command))
  }
})

test('task detail translations keep identifiers and raw task inputs intact', () => {
  assert.deepEqual(Object.keys(messages.en.taskDetail), Object.keys(messages['zh-CN'].taskDetail))
  const task = { command: 'switch-branch', args: { name: 'erpnext', branch: 'version-16', sites: ['a.local', 'b.local'] } }
  i18n.global.locale.value = 'zh-CN'
  const inputs = taskInputs(task, i18n.global.t)
  assert.equal(inputs[0].value, 'erpnext')
  assert.equal(inputs[0].label, '应用')
  assert.equal(inputs[1].value, 'version-16')
  assert.equal(inputs[2].value, '2 个站点')
  assert.equal(task.args.sites[0], 'a.local')
  i18n.global.locale.value = 'en'
  assert.deepEqual(taskInputs(task, i18n.global.t), taskInputs(task))
})

test('queued and running tasks are active', () => {
  assert.equal(isTaskActive({ status: 'queued' }), true)
  assert.equal(isTaskActive({ status: 'running' }), true)
  assert.equal(isTaskActive({ status: 'success' }), false)
  assert.equal(isTaskActive(null), false)
})

test('siteLabel names the site, or the server when a task has none', () => {
  assert.equal(siteLabel({ command: 'migrate', args: { site: 'a.local' } }), 'a.local')
  assert.equal(siteLabel({ command: 'new-site', args: { name: 'a.local' } }), 'a.local')
  assert.equal(siteLabel({ command: 'build', args: {} }), SERVER_SCOPE)
  assert.equal(siteLabel({ command: 'migrate', args: {} }), SERVER_SCOPE)
  assert.equal(siteLabel({ command: 'build' }), SERVER_SCOPE)
})

test('siteRoute links to the site behind a site-scoped task', () => {
  assert.deepEqual(siteRoute({ command: 'new-site', args: { name: 'a.local' } }), {
    name: 'SiteDetail',
    params: { name: 'a.local' },
  })
  assert.equal(siteRoute({ command: 'build', args: {} }), null)
})

test('taskScope names the server when a task is not bound to a site', () => {
  assert.deepEqual(taskScope({ command: 'migrate', args: { site: 'a.local' } }), {
    label: 'a.local',
    route: { name: 'SiteDetail', params: { name: 'a.local' } },
  })
  assert.deepEqual(taskScope({ command: 'build', args: {} }), {
    label: 'Server',
    route: null,
  })
})

test('Enable SSL names its site, and bench-wide Let\'s Encrypt names the server', () => {
  assert.equal(siteLabel({ command: 'setup-letsencrypt', args: { site: 'a.local' } }), 'a.local')
  assert.equal(siteLabel({ command: 'setup-letsencrypt', args: { site: '' } }), SERVER_SCOPE)
  assert.equal(siteLabel({ command: 'revert-site', args: { site: 'a.local' } }), 'a.local')
})

test('site-creating and app tasks redirect to the site page on success', () => {
  assert.deepEqual(redirectRouteOnSuccess({ command: 'new-site', args: { name: 'a.local' } }), {
    name: 'SiteDetail',
    params: { name: 'a.local' },
  })
  assert.deepEqual(
    redirectRouteOnSuccess({ command: 'install-app', args: { site: 'a.local', app: 'erpnext' } }),
    {
      name: 'SiteDetail',
      params: { name: 'a.local', tab: 'apps' },
      query: { app: 'erpnext', action: 'install-app' },
    },
  )
  assert.deepEqual(
    redirectRouteOnSuccess({
      command: 'uninstall-app',
      args: { site: 'a.local', app: 'erpnext' },
    }),
    {
      name: 'SiteDetail',
      params: { name: 'a.local', tab: 'apps' },
      query: { app: 'erpnext', action: 'uninstall-app' },
    },
  )
  assert.deepEqual(
    redirectRouteOnSuccess({
      command: 'get-and-install-app',
      args: { site: 'a.local', marketplace_app: 'erpnext' },
    }),
    {
      name: 'SiteDetail',
      params: { name: 'a.local', tab: 'apps' },
      query: { app: 'erpnext', action: 'install-app' },
    },
  )
  assert.deepEqual(
    redirectRouteOnSuccess({ command: 'get-and-install-app', args: { site: 'a.local', repo: 'x' } }),
    { name: 'SiteDetail', params: { name: 'a.local' } },
  )

  assert.deepEqual(redirectRouteOnSuccess({ command: 'new-app', args: { name: 'people_ops' } }), {
    name: 'Marketplace',
  })

  // A dropped site has no detail page left to land on.
  assert.deepEqual(redirectRouteOnSuccess({ command: 'drop-site', args: { site: 'a.local' } }), {
    name: 'Sites',
  })
  assert.equal(redirectRouteOnSuccess({ command: 'backup-site', args: { site: 'a.local' } }), null)
})

test('cancelling follows the flag the backend sends', () => {
  assert.equal(isTaskCancellable({ status: 'running', is_cancellable: true }), true)
  assert.equal(isTaskCancellable({ status: 'running', is_cancellable: false }), false)
  assert.equal(isTaskCancellable({ status: 'running' }), false)
  assert.equal(isTaskCancellable(null), false)
})

test('taskDuration gives a queued task its place in the queue', () => {
  const queued = { status: 'queued', queue_position: 3, queued_at: new Date().toISOString() }

  assert.equal(taskDuration(queued), '#3 in queue')
  // Nothing has started, so a stale duration from an earlier attempt is ignored.
  assert.equal(taskDuration({ ...queued, duration_seconds: 42 }), '#3 in queue')
})

test('taskDuration is empty when the queue has not reported a position', () => {
  assert.equal(taskDuration({ status: 'queued', queued_at: new Date().toISOString() }), '')
})

test('taskDuration reports how long a finished task took', () => {
  assert.equal(taskDuration({ status: 'success', duration_seconds: 93 }), '1m 33s')
})

test('taskLastRun falls back to the queued time when a task never started', () => {
  const queuedAt = new Date(Date.now() - 3 * 60 * 1000).toISOString()

  assert.equal(taskLastRun({ status: 'killed', queued_at: queuedAt }), relativeTime(queuedAt))
})

test('durations past an hour show hours and minutes', () => {
  assert.equal(fmtDuration(42), '42s')
  assert.equal(fmtDuration(62), '1m 02s')
  assert.equal(fmtDuration(84411), '23h 26m')
})
