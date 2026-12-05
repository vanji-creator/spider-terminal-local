// Work tracker: two side panels.
//
//   "Claude activity"  every command Claude runs (what it is for, what it printed, how it ended, how long it took),
//                      and each file edit, read, search or web call. The mod only watches; it runs nothing.
//   "My plan"          the person's one-by-one plan: Now, Next, Done. Only Claude changes it, through the `plan`
//                      tool this mod gives it, whose description tells Claude how the person uses the panel.
//
// Both live in this session's state, so every new session starts fresh.

import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Activity, Plan } from '../types'
import { clock, describeCall, fmtMs, isGit, outputPreview, outputTone, tally, tidyCommand } from './activity'
import { EMPTY_PLAN, PLAN_TOOL_DESCRIPTION, PLAN_TOOL_SCHEMA, type PlanInput, applyPlan, describePlan } from './plan'

const ACTIVITY_PANE = 'work-tracker-activity'
const PLAN_PANE = 'work-tracker-plan'
const COMMAND = 'tracker'
const PLAN_TOOL = 'plan'

// Change a shape tag when that value's fields change: it declines what an earlier version stored.
const activity = atom({ plugin: 'work-tracker', key: 'activity' } as const, [] as Activity[], { shape: 'activity-1' })
const plan = atom({ plugin: 'work-tracker', key: 'plan' } as const, EMPTY_PLAN as Plan, { shape: 'plan-1' })

const TAG: Record<Activity['kind'], string> = {
  command: '❯',
  edit: 'EDIT',
  read: 'READ',
  search: 'FIND',
  web: 'WEB',
  agent: 'AGENT',
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({
      name: COMMAND,
      description: 'Open the two tracker panels: "Claude activity" and "My plan".',
    })
    await $.tool.register({
      name: PLAN_TOOL,
      description: PLAN_TOOL_DESCRIPTION,
      inputSchema: PLAN_TOOL_SCHEMA as unknown as Record<string, unknown>,
      // In the tool list from the start, so Claude knows the panel without searching for it.
      isDeferred: false,
    })
    void $.ui.open({ id: PLAN_PANE, title: 'My plan' })
    void $.ui.open({ id: ACTIVITY_PANE, title: 'Claude activity' })

    return started
  })

  on('command.run', { command: COMMAND }, async $ => {
    await $.ui.open({ id: PLAN_PANE, title: 'My plan' })
    await $.ui.open({ id: ACTIVITY_PANE, title: 'Claude activity' })

    return { text: 'Opened "My plan" and "Claude activity".' }
  })

  // ---------- the plan tool: only Claude changes the plan ----------

  on('tool.run', { tool: 'mcp__work-tracker__plan' }, async ($, e) => {
    const input = e as unknown as PlanInput
    const was = await read($, plan)
    const changed = applyPlan(was, input)
    if ('error' in changed) {
      return { deny: `${changed.error}\n\n${describePlan(was)}` }
    }
    if (changed.plan !== was) {
      await update($, plan, () => changed.plan)
    }

    return { result: describePlan(changed.plan) }
  })

  // ---------- the activity log: watch each tool call, never change it ----------

  on('tool.call', async ($, e, next) => {
    const described = describeCall(e as unknown as { tool: string } & Record<string, unknown>)
    if (described === null) {
      return next(e)
    }
    const id = e.tool_use_id
    const at = await $.clock.now()
    await update($, activity, list => [...list, { ...described, id, at, state: 'running' as const }].slice(-150))

    const ran = await next(e)

    const end = await $.clock.now()
    const result = (ran as { result?: unknown }).result
    const wasInterrupted = typeof result === 'object' && result !== null && (result as { interrupted?: unknown }).interrupted === true
    const hasFailed = ran.deny !== undefined || ran.isError === true || wasInterrupted
    const output = described.kind === 'command' ? outputPreview(result, hasFailed) : undefined
    await update($, activity, list =>
      list.map(one =>
        one.id === id ? { ...one, state: hasFailed ? ('failed' as const) : ('ok' as const), ms: end - at, ...(output ? { output } : {}) } : one,
      ),
    )

    return ran
  }).catch(($, e, next) => next(e)) // if the tracker fails, the tool still runs

  // ---------- "My plan" panel ----------

  on('ui.render', { component: 'Pane', requestId: PLAN_PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const now = await read($, plan)
    const width = Math.max(20, e.props.bodyColumns ?? 40)
    const cut = (text: string, room: number) => (text.length > room ? `${text.slice(0, room - 1)}…` : text)

    if (now.steps.length === 0) {
      return (
        <Box flexDirection="column" gap={1}>
          <Text dimColor>No plan yet.</Text>
          <Text dimColor>When there are things for you to do, Claude lists them here and gives you one at a time.</Text>
        </Box>
      )
    }

    const total = now.steps.length
    const allDone = now.current >= total
    const nowStep = now.steps[now.current]
    const nextStep = now.steps[now.current + 1]

    return (
      <Box flexDirection="column" gap={1}>
        {now.goal ? <Text weight="semibold">{now.goal}</Text> : null}
        <Text dimColor>{allDone ? `All ${total} steps done` : `Step ${now.current + 1} of ${total}`}</Text>

        {allDone ? (
          <Text color="success" weight="semibold">
            ✓ Everything is done
          </Text>
        ) : (
          <Box flexDirection="column">
            <Text color="claude" weight="bold">
              ▶ NOW
            </Text>
            <Text weight="semibold">{nowStep}</Text>
          </Box>
        )}

        {nextStep !== undefined ? (
          <Box flexDirection="column">
            <Text color="suggestion" weight="semibold">
              ⏭ NEXT
            </Text>
            <Text>{nextStep}</Text>
          </Box>
        ) : null}

        <Box flexDirection="column">
          {now.steps.map((step, index) => {
            const mark = index < now.current ? '✓' : index === now.current ? '▶' : ' '
            const isDone = index < now.current
            const isNow = index === now.current

            return (
              <Text color={isDone ? 'success' : isNow ? 'claude' : undefined} dimColor={!isNow && !isDone} weight={isNow ? 'semibold' : undefined}>
                {cut(`${mark} ${index + 1}. ${step}`, width)}
              </Text>
            )
          })}
        </Box>
      </Box>
    )
  })

  // ---------- "Claude activity" panel ----------

  on('ui.render', { component: 'Pane', requestId: ACTIVITY_PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const list = await read($, activity)
    const width = Math.max(20, e.props.bodyColumns ?? 40)
    const cut = (text: string, room: number) => (text.length > room ? `${text.slice(0, room - 1)}…` : text)
    const counts = tally(list)

    if (list.length === 0) {
      return <Text dimColor>Nothing yet. Every command Claude runs, and every file it edits or reads, shows up here.</Text>
    }

    const header =
      `${counts.commands} command${counts.commands === 1 ? '' : 's'}` +
      (counts.failed > 0 ? ` · ${counts.failed} failed` : '') +
      (counts.running > 0 ? ` · ${counts.running} running` : '')

    return (
      <Box flexDirection="column" gap={1}>
        <Text dimColor>{header}</Text>
        {[...list].reverse().map(one => {
          const status =
            one.state === 'running' ? '● running' : `${one.state === 'ok' ? '✓' : '✗'} ${one.ms === undefined ? '' : fmtMs(one.ms)}`.trim()
          const statusColor = one.state === 'running' ? 'warning' : one.state === 'ok' ? 'success' : 'error'

          if (one.kind !== 'command') {
            return (
              <Box flexDirection="row" gap={1}>
                <Text color="suggestion" mono>
                  {TAG[one.kind]}
                </Text>
                <Text mono>{cut(one.title, width - 16)}</Text>
                <Text color={statusColor}>{one.state === 'ok' ? '✓' : one.state === 'failed' ? '✗' : '●'}</Text>
              </Box>
            )
          }

          return (
            <Box flexDirection="column">
              <Box flexDirection="row" gap={1}>
                <Text color="success" mono>
                  ❯
                </Text>
                {isGit(one.title) ? (
                  <Text color="error" weight="bold" mono>
                    git
                  </Text>
                ) : null}
                <Text mono weight="semibold">
                  {cut(tidyCommand(one.title), width - 8)}
                </Text>
              </Box>
              {one.why ? <Text dimColor>{cut(`  ${one.why}`, width)}</Text> : null}
              {(one.output ?? '')
                .split('\n')
                .filter(Boolean)
                .map(line => {
                  const tone = outputTone(line)

                  return (
                    <Text mono color={tone === 'bad' ? 'error' : tone === 'good' ? 'success' : undefined} dimColor={tone === 'plain'}>
                      {cut(`  ${line}`, width)}
                    </Text>
                  )
                })}
              <Text color={statusColor}>{`  ${status} · ${clock(one.at)}`}</Text>
            </Box>
          )
        })}
      </Box>
    )
  })
}
