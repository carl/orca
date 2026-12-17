// Real dispatcher, runtime, account router and host: a retried create answers with the chat it committed.
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { structuredAgentSessionCreateFingerprint } from '../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { createClaudeAccountRouting } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-claude-account-routing.test-fixture'
import { rig, settleTeammateRig } from '../../bots/team-share/teammate-tabs.test-support'
import { setPluginHookRunner } from './plugin-hook-dispatch'
import { isPluginJsonObject } from '../../../shared/plugins/manifest/plugin-json-object'

const cleanups: (() => unknown)[] = []
afterEach(async () => {
  setPluginHookRunner(null)
  for (const cleanup of cleanups.splice(0).toReversed()) {
    await cleanup()
  }
  await settleTeammateRig()
})

it('answers a retried create with the chat it committed, after its account was removed', async () => {
  const r = await rig()
  const root = mkdtempSync(join(tmpdir(), 'orca-chat-replay-'))
  cleanups.push(() => rmSync(root, { recursive: true, force: true }))
  const routing = createClaudeAccountRouting().install(root, () => r.store)
  cleanups.push(() => routing.uninstall())
  r.profile.updateSettings({
    claudeManagedAccounts: routing.accounts().map((id) => ({
      id,
      email: `${id}@example.test`,
      authMethod: 'subscription-oauth' as const,
      managedAuthPath: '/unused',
      createdAt: 0,
      updatedAt: 0,
      lastAuthenticatedAt: 0
    }))
  })
  let hooked = 0
  setPluginHookRunner({
    wants: (event) => event === 'agent.launch.before',
    run: async (_event, payload) => {
      hooked += 1
      return {
        kind: 'continue',
        payload: isPluginJsonObject(payload) ? { ...payload, accountId: 'a' } : payload
      }
    }
  })
  const sessionId = randomUUID()
  const clientOperationId = `${Date.now()}-${randomUUID().replaceAll('-', '')}`
  const create = () =>
    r.send('owner-desk', 'agentSession.create', {
      envelope: {
        sessionId,
        clientOperationId,
        expectedRuntimeFence: null,
        payloadFingerprint: structuredAgentSessionCreateFingerprint({
          sessionId,
          worktree: `id:${r.workspace}`,
          agent: 'claude'
        })
      },
      worktree: `id:${r.workspace}`,
      agent: 'claude'
    })

  const first = await create()
  expect(first, JSON.stringify(first)).toMatchObject({ ok: true, result: { ok: true } })
  expect(r.store.getRecord(sessionId)?.accountPin).toBe('a')

  routing.removeAccount('a')
  routing.select('b')
  const retried = await create()
  expect(retried, JSON.stringify(retried)).toMatchObject({
    ok: true,
    result: { ok: true, replayed: true, value: { sessionId } }
  })
  expect(hooked).toBe(1)
})
