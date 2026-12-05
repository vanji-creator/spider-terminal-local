import { expect, test } from 'claude-code/testing'

import { describeCall, fmtMs, isGit, outputPreview, tidyCommand } from './activity'
import { EMPTY_PLAN, applyPlan, describePlan } from './plan'

const pane = (requestId: string, title: string) =>
  ({
    plugin: 'work-tracker',
    component: 'Pane',
    requestId,
    props: {
      title,
      isFocused: false,
      bodyColumns: 48,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 40 },
      view: {},
    },
  }) as const

// ---------- the plan, as pure functions ----------

test('a plan is set, walked one step at a time, and reports where the person is', () => {
  const set = applyPlan(EMPTY_PLAN, { action: 'set', goal: 'Set up the project', steps: ['Install Python', 'Make a venv', 'Run the tests'] })
  if ('error' in set) throw new Error(set.error)
  expect(set.plan.current).toBe(0)
  expect(describePlan(set.plan)).toContain('step 1 of 3: "Install Python"')

  const done = applyPlan(set.plan, { action: 'done' })
  if ('error' in done) throw new Error(done.error)
  expect(done.plan.current).toBe(1)
  expect(describePlan(done.plan)).toContain('1. [done] Install Python')
  expect(describePlan(done.plan)).toContain('2. [NOW] Make a venv')
  expect(describePlan(done.plan)).toContain('3. [next] Run the tests')
})

test('a step can be put right after the current one, appended, or stepped back to', () => {
  const start = { goal: '', steps: ['A', 'B'], current: 0 }
  const inserted = applyPlan(start, { action: 'insert_next', step: 'A2' })
  if ('error' in inserted) throw new Error(inserted.error)
  expect(inserted.plan.steps).toEqual(['A', 'A2', 'B'])

  const added = applyPlan(start, { action: 'add', step: 'C' })
  if ('error' in added) throw new Error(added.error)
  expect(added.plan.steps).toEqual(['A', 'B', 'C'])

  const back = applyPlan({ ...start, current: 1 }, { action: 'back' })
  if ('error' in back) throw new Error(back.error)
  expect(back.plan.current).toBe(0)
})

test('a change that makes no sense is refused with a reason', () => {
  expect('error' in applyPlan(EMPTY_PLAN, { action: 'done' })).toBe(true)
  expect('error' in applyPlan(EMPTY_PLAN, { action: 'set', steps: [] })).toBe(true)
  expect('error' in applyPlan({ goal: '', steps: ['A'], current: 1 }, { action: 'done' })).toBe(true)
  expect('error' in applyPlan({ goal: '', steps: ['A'], current: 0 }, { action: 'back' })).toBe(true)
})

test('when every step is done, Claude is told so', () => {
  expect(describePlan({ goal: '', steps: ['A'], current: 1 })).toContain('All steps are done')
})

// ---------- activity, as pure functions ----------

test('commands are tidied so the part that says what runs stays in view', () => {
  expect(tidyCommand('cd /home/me/project && npm test')).toBe('npm test')
  expect(tidyCommand('python3 /home/me/projects/app/scripts/train.py --epochs 3')).toBe('python3 …/scripts/train.py --epochs 3')
  expect(isGit('git status')).toBe(true)
  expect(isGit('cat .gitignore')).toBe(false)
})

test('output keeps its first line and its last two, where test runs put their summary', () => {
  const run = ['collected 13 items', 'test_a.py ....', 'test_b.py ..F', '1 failed, 12 passed in 0.8s'].join('\n')
  expect(outputPreview({ stdout: run, stderr: '' }, true)).toBe('collected 13 items\ntest_b.py ..F\n1 failed, 12 passed in 0.8s')
  expect(outputPreview({ stdout: '', stderr: '' }, false)).toBe(undefined)
})

test('only real work is tracked; planning tools are left out', () => {
  expect(describeCall({ tool: 'Bash', command: 'ls', description: 'List files' })).toEqual({ kind: 'command', title: 'ls', why: 'List files' })
  expect(describeCall({ tool: 'Edit', file_path: '/a/b/src/app.py' })).toEqual({ kind: 'edit', title: 'src/app.py' })
  expect(describeCall({ tool: 'TaskCreate' })).toBe(null)
  expect(describeCall({ tool: 'mcp__work-tracker__plan', action: 'show' })).toBe(null)
  expect(fmtMs(2400)).toBe('2.4s')
})

// ---------- the panels, drawn ----------

test('the activity panel shows a command, what it is for, what it printed and how it ended', async ($, on) => {
  let now = 1_000
  on('clock.now', () => ({ value: (now += 800) }))
  on('tool.call', () => ({ result: { stdout: 'collected 3 items\n3 passed in 0.2s', stderr: '', interrupted: false } }))

  await $.tool.call({ tool: 'Bash', command: 'cd /home/me/app && pytest -q', description: 'Run the tests' })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...pane('work-tracker-activity', 'Claude activity'), surface })
    expect((await ui.find({ type: 'Text', text: /pytest -q/ }))?.text).toBe('pytest -q')
    expect((await ui.find({ type: 'Text', text: /Run the tests/ }))?.text).toBe('  Run the tests')
    expect((await ui.find({ type: 'Text', text: /3 passed/ }))?.text).toBe('  3 passed in 0.2s')
    expect((await ui.find({ type: 'Text', text: /✓/ })) !== undefined).toBe(true)
    await ui.unmount()
  }
})

test('the plan panel is empty at first, and says so', async $ => {
  const ui = await $.ui.mount({ ...pane('work-tracker-plan', 'My plan'), surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /No plan yet/ }))?.text).toBe('No plan yet.')
  await ui.unmount()
})

test('the plan panel shows NOW and NEXT for a plan Claude set', async ($, on) => {
  on('state.get', { key: 'plan' }, () => ({
    value: { value: { shape: 'plan-1', value: { goal: 'Set up', steps: ['Install Python', 'Make a venv', 'Run tests'], current: 1 } }, version: 1 },
  }))

  const ui = await $.ui.mount({ ...pane('work-tracker-plan', 'My plan'), surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /^Step/ }))?.text).toBe('Step 2 of 3')
  expect((await ui.find({ type: 'Text', text: /^Make a venv$/ }))?.text).toBe('Make a venv')
  expect((await ui.find({ type: 'Text', text: /^Run tests$/ }))?.text).toBe('Run tests')
  expect((await ui.find({ type: 'Text', text: /1\. Install Python/ }))?.text).toBe('✓ 1. Install Python')
  await ui.unmount()
})
