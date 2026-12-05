/** What kind of work one activity line is about. */
export type ActivityKind = 'command' | 'edit' | 'read' | 'search' | 'web' | 'agent'

/** One thing Claude did, written down as it happened. The mod only watches tool calls; it runs nothing. */
export type Activity = {
  id: string
  kind: ActivityKind
  /** The command, file, pattern or address. */
  title: string
  /** For a command: the short description Claude gave it. */
  why?: string
  /** For a command: up to three lines it printed (first, and last two). */
  output?: string
  /** When it started, ms since epoch. */
  at: number
  /** How long it took, once it ended. */
  ms?: number
  state: 'running' | 'ok' | 'failed'
}

/** The person's plan: steps in order, and which one they are on now. */
export type Plan = {
  /** A short name for the whole goal, such as "Set up the project". */
  goal: string
  steps: string[]
  /** The index of the step the person is on now; steps before it are done. Equal to steps.length when all are done. */
  current: number
}

declare module 'claude-code' {
  interface PluginState {
    'work-tracker': {
      activity: Shaped<Activity[]>
      plan: Shaped<Plan>
    }
  }
}
