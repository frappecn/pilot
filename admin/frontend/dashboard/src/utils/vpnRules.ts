import type { AccessRule } from '../types/vpn.ts'

export const FIELD_LABELS: Record<string, string> = { path: 'Path', method: 'HTTP method' }

export const OPERATOR_LABELS: Record<string, string> = {
  is: 'is',
  is_or_under: 'is or is under',
  matches: 'matches regex',
  is_not: 'is not',
}

export const ACCESS_LABELS: Record<string, string> = { everyone: 'Everyone', vpn: 'Only the VPN' }

type Translate = (key: string, values?: Record<string, string>) => string

export const vpnRuleLabel = (labels: Record<string, string>, value: string, t?: Translate) =>
  Object.hasOwn(labels, value) ? (t?.(`accessRules.${value}`) ?? labels[value]) : value

/** Whether a rule still misses a value. The server checks everything else. */
export const isIncomplete = (rule: AccessRule) =>
  rule.conditions.some((condition) => !condition.value.trim())

export const ruleSummary = (rule: AccessRule, t?: Translate) =>
  rule.conditions
    .map(({ field, operator, value }) => {
      const values = {
        field: vpnRuleLabel(FIELD_LABELS, field, t),
        operator: vpnRuleLabel(OPERATOR_LABELS, operator, t),
        value: value || '…',
      }
      return t?.('accessRules.condition', values) ?? `${values.field} ${values.operator} ${values.value}`
    })
    .join(t?.('accessRules.and') ?? ', and ')

export const ruleName = (rule: AccessRule, t?: Translate) => rule.name || ruleSummary(rule, t)
