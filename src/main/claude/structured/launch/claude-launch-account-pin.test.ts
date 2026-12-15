import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { CLAUDE_PROFILE_MISSING_MESSAGE } from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { createClaudeAccountRouting } from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-claude-account-routing.test-fixture'
import { agentSessionRecordFixture } from '../../../native-chat/testing/agent-session-record-test-fixture'
import {
  createQueuedMessageTestRig,
  QUEUED_RIG_CALLER
} from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { createTestParams } from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-create.test-fixture'

const cleanups: (() => unknown)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) {
    await cleanup()
  }
})

it('respawns a pinned chat on its own account after the selection moves, and never on another', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-claude-pin-'))
  cleanups.push(() => rmSync(root, { recursive: true, force: true }))
  const records = new Map<string, AgentSessionRecord>()
  const routing = createClaudeAccountRouting().install(root, () => ({
    getRecord: (id) => records.get(id) ?? null,
    pinLaunchDirectory: async (id) => records.get(id)!
  }))
  cleanups.push(() => routing.uninstall())
  const chat = (sessionId: string, accountPin?: string) => {
    records.set(
      sessionId,
      agentSessionRecordFixture({
        sessionId,
        accountHome: routing.homeA,
        ...(accountPin ? { accountPin } : {})
      })
    )
    return () =>
      routing.launch({
        identity: {
          sessionId,
          workspaceId: 'w',
          hostId: 'local',
          agent: 'claude',
          providerHandle: null
        },
        spawnToken: `${sessionId}-token`
      })
  }
  const pinned = chat('pinned', 'a')
  const unpinned = chat('unpinned')

  await pinned()
  routing.select('b')
  await pinned()
  await unpinned()
  expect(routing.launches).toEqual([routing.homeA.path, routing.homeA.path, routing.homeB.path])

  routing.removeAccount('a')
  await expect(pinned()).rejects.toThrow(CLAUDE_PROFILE_MISSING_MESSAGE)
  expect(routing.launches).toHaveLength(3)
})

it('persists the account a chat is created on, and none for a chat created without one', async () => {
  const rig = await createQueuedMessageTestRig()
  cleanups.push(() => rig.dispose())

  for (const [sessionId, accountPin] of [
    ['created-pinned', 'a'],
    ['created-unpinned', undefined]
  ] as const) {
    const params = createTestParams(undefined, accountPin ? { accountPin } : {}, sessionId)
    expect(await rig.host.create(QUEUED_RIG_CALLER, params)).toMatchObject({ ok: true })
  }

  expect(rig.store.getRecord('created-pinned')?.accountPin).toBe('a')
  expect(rig.store.getRecord('created-unpinned')).not.toHaveProperty('accountPin')
})
