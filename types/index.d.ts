export type Watch = {
  phase: 'idle' | 'working'
  startedAt: number
  toolCalls: number
}

/** What the last turn left behind, for the turn dial and the idle counter. */
export type Tally = {
  lastTurnSeconds: number
  lastTurnTools: number
  /** When the last turn ended, ms since epoch. */
  lastReplyAt: number | null
}

/** The figures the backdrop last showed, which the dials glide on from. */
export type Drawn = {
  contextPercent: number | null
  usd: number | null
}

/** Kept only so older code compiles: this copy has no git window and reads no git. */
export type GitInfo = {
  tree: string
  branch: string
  hasRemote: boolean
  hasUpstream: boolean
  ahead: number
  behind: number
  base: string | null
  baseAhead: number
  baseBehind: number
  dirty: number
  lastActiveAt: number | null
}

/** What kind of work one log line is about. */
export type LogKind = 'bash' | 'edit' | 'read' | 'search' | 'web' | 'agent'

/**
 * One thing Claude did in this session, written down by the mod as it happened. The mod only watches tool calls;
 * it never runs anything itself.
 */
export type LogEntry = {
  id: string
  kind: LogKind
  /** The command, file, pattern or address. */
  title: string
  /** For a command: the short description Claude gave it. */
  note?: string
  /** For a command: the first line it printed. */
  out?: string
  /** When it started, ms since epoch. */
  at: number
  /** How long it took, once it ended. */
  ms?: number
  state: 'running' | 'ok' | 'failed'
}

declare module 'claude-code' {
  interface PluginState {
    'spider-terminal': {
      activity: Watch
      tally: Tally
      drawn: Drawn
      log: Shaped<LogEntry[]>
    }
  }
}
