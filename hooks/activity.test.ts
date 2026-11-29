import { expect, test } from 'claude-code/testing'

import { describeCall, fmtMs, isGit, outputPreview, shortPath, tidyCommand } from './activity'

test('a command, an edit, a read and a search become log lines', () => {
  expect(describeCall({ tool: 'Bash', command: 'git status', description: 'Show status' })).toEqual({ kind: 'bash', title: 'git status', note: 'Show status' })
  expect(describeCall({ tool: 'Edit', file_path: '/home/me/app/src/main.py' })).toEqual({ kind: 'edit', title: 'src/main.py' })
  expect(describeCall({ tool: 'Read', file_path: 'C:\\Users\\me\\app\\x.ts' })).toEqual({ kind: 'read', title: 'app/x.ts' })
  expect(describeCall({ tool: 'Grep', pattern: 'def login' })).toEqual({ kind: 'search', title: 'def login' })
})

test('tools that are only planning are left out', () => {
  expect(describeCall({ tool: 'TaskCreate' })).toBe(null)
  expect(describeCall({ tool: 'ToolSearch', query: 'x' })).toBe(null)
})

test('output keeps its first line and its last two, where test runs put their summary', () => {
  expect(outputPreview({ stdout: '\n  hello\nworld', stderr: '' }, false)).toBe('hello\nworld')
  const run = ['collected 13 items', 'test_a.py ....', 'test_b.py ..F', '', '1 failed, 12 passed in 0.8s'].join('\n')
  expect(outputPreview({ stdout: run, stderr: '' }, true)).toBe('collected 13 items\ntest_b.py ..F\n1 failed, 12 passed in 0.8s')
  expect(outputPreview({ stdout: 'partial', stderr: 'boom' }, true)).toBe('boom')
  expect(outputPreview({ stdout: '', stderr: '' }, false)).toBe(undefined)
  expect(outputPreview('Exit code 1', true)).toBe('Exit code 1')
})

test('a command loses its leading cd and its long paths, so what runs stays in view', () => {
  expect(tidyCommand('cd /root/.claude/dev-mods/abc/spider && npm test')).toBe('npm test')
  expect(tidyCommand('python3 /tmp/claude-0/home/scratchpad/edit12.py')).toBe('python3 …/scratchpad/edit12.py')
  expect(tidyCommand('ls /tmp')).toBe('ls /tmp')
  expect(tidyCommand('git status\ngit log')).toBe('git status')
})

test('git is found as its own command, not inside another word', () => {
  expect(isGit('git status')).toBe(true)
  expect(isGit('cd repo && git log -3')).toBe(true)
  expect(isGit('echo digit')).toBe(false)
  expect(isGit('cat .gitignore')).toBe(false)
})

test('durations and paths read short', () => {
  expect(fmtMs(420)).toBe('0.4s')
  expect(fmtMs(12_400)).toBe('12s')
  expect(fmtMs(185_000)).toBe('3m 05s')
  expect(shortPath('/a/b/c/d.ts')).toBe('c/d.ts')
})
