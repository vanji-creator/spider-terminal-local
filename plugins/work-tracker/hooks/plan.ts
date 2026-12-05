// The one-by-one plan: pure functions that change it, and the text Claude reads back after each change.
// Only Claude changes the plan, through the `plan` tool this mod gives it; the panel only shows it.

import type { Plan } from '../types'

export const EMPTY_PLAN: Plan = { goal: '', steps: [], current: 0 }

/** What Claude may ask the plan tool to do. */
export type PlanInput = {
  action: 'set' | 'done' | 'add' | 'insert_next' | 'back' | 'clear' | 'show'
  goal?: string
  steps?: string[]
  step?: string
}

const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 200)

/** Applies one change. Returns the new plan, or an error for Claude when the input does not make sense. */
export function applyPlan(plan: Plan, input: PlanInput): { plan: Plan } | { error: string } {
  switch (input.action) {
    case 'set': {
      const steps = (input.steps ?? []).map(tidy).filter(Boolean).slice(0, 30)
      if (steps.length === 0) return { error: 'set needs a non-empty "steps" list.' }

      return { plan: { goal: tidy(input.goal ?? ''), steps, current: 0 } }
    }
    case 'done': {
      if (plan.steps.length === 0) return { error: 'There is no plan yet. Use action "set" first.' }
      if (plan.current >= plan.steps.length) return { error: 'Every step is already done.' }

      return { plan: { ...plan, current: plan.current + 1 } }
    }
    case 'back': {
      if (plan.current === 0) return { error: 'The plan is already on its first step.' }

      return { plan: { ...plan, current: plan.current - 1 } }
    }
    case 'add': {
      const step = tidy(input.step ?? '')
      if (!step) return { error: 'add needs a "step".' }

      return { plan: { ...plan, steps: [...plan.steps, step].slice(0, 30) } }
    }
    case 'insert_next': {
      const step = tidy(input.step ?? '')
      if (!step) return { error: 'insert_next needs a "step".' }
      const at = Math.min(plan.current + 1, plan.steps.length)

      return { plan: { ...plan, steps: [...plan.steps.slice(0, at), step, ...plan.steps.slice(at)].slice(0, 30) } }
    }
    case 'clear':
      return { plan: EMPTY_PLAN }
    case 'show':
      return { plan }
    default:
      return { error: `Unknown action. Use one of: set, done, add, insert_next, back, clear, show.` }
  }
}

/** The plan as Claude reads it back: where the person is, and what to say next. */
export function describePlan(plan: Plan): string {
  if (plan.steps.length === 0) return 'The plan panel is empty.'
  const lines = plan.steps.map((step, index) => {
    const mark = index < plan.current ? '[done]' : index === plan.current ? '[NOW]' : index === plan.current + 1 ? '[next]' : '[later]'

    return `${index + 1}. ${mark} ${step}`
  })
  const head = plan.goal ? `Goal: ${plan.goal}\n` : ''
  const now =
    plan.current >= plan.steps.length
      ? 'All steps are done. Tell the person, and clear the plan when they are ready.'
      : `The person is on step ${plan.current + 1} of ${plan.steps.length}: "${plan.steps[plan.current]}". Explain only this step now.`

  return `${head}${lines.join('\n')}\n\n${now}`
}

/** The text the plan tool shows Claude, so it knows the panel and how to use it. */
export const PLAN_TOOL_DESCRIPTION = [
  'Keeps the "My plan" panel the person watches beside the chat. The person works ONE STEP AT A TIME and uses this',
  'panel to see what they are on now and what comes next, so keep it true at all times.',
  '',
  'When there are several things the person has to do themselves (install, configure, run, check...), call this with',
  'action "set" and the steps in order, short and plain (under 60 letters each), then explain ONLY the first step.',
  'When the person says a step is done (or you see it worked), call action "done", then explain only the next step.',
  'Use "insert_next" for a step that must come before the next one, "add" to append one, "back" to go back a step,',
  '"clear" when the work is finished or abandoned, and "show" to read the plan. Every call returns the plan.',
  'Do not put your own internal work (reading files, running commands) in the plan: only what the person does or',
  'decides. Do not list all the steps in the chat; the panel shows them.',
].join('\n')

export const PLAN_TOOL_SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['set', 'done', 'add', 'insert_next', 'back', 'clear', 'show'] },
    goal: { type: 'string', description: 'With "set": a short name for the whole goal.' },
    steps: { type: 'array', items: { type: 'string' }, description: 'With "set": the steps, in order.' },
    step: { type: 'string', description: 'With "add" or "insert_next": the step to add.' },
  },
  required: ['action'],
} as const
