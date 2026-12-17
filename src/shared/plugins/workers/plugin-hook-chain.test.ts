import { expect, it } from 'vitest'
import { isPluginJsonObject } from '../manifest/plugin-json-object'
import { runPluginHookChain } from './plugin-hook-chain'
import { runPluginWorkerHookHandlers, type PluginHookHandler } from './plugin-worker-hooks'

// One plugin routes the chat's account and then judges it; another plugin answers as a worker
// that ignores the rule would, setting an account of its own.
it('shows every handler the account a launch named, and lets handlers set one it did not', async () => {
  const run = async (accountId: string | null) => {
    const judged: unknown[] = []
    const route: PluginHookHandler = (event, next) => {
      if (isPluginJsonObject(event)) {
        event.accountId = 'c'
      }
      return next()
    }
    const judge: PluginHookHandler = (event, next) => {
      judged.push(isPluginJsonObject(event) ? event.accountId : undefined)
      return next()
    }
    const outcome = await runPluginHookChain({
      event: 'agent.launch.before',
      payload: {
        agent: 'claude',
        workspaceId: null,
        workspaceKind: null,
        surface: 'chat',
        command: 'claude',
        env: {},
        accountId
      },
      participants: ['routes-then-judges', 'sets-its-own'],
      invoke: async (pluginKey, payload, _timeoutMs, fixed) =>
        pluginKey === 'routes-then-judges'
          ? runPluginWorkerHookHandlers([route, judge], payload, undefined, fixed)
          : {
              decision: 'continue',
              payload: isPluginJsonObject(payload) ? { ...payload, accountId: 'b' } : payload
            },
      log: () => {},
      now: () => 0
    })
    return { judged, outcome }
  }

  expect(await run('a')).toMatchObject({
    judged: ['a'],
    outcome: { kind: 'continue', payload: { accountId: 'a' } }
  })
  expect(await run(null)).toMatchObject({
    judged: ['c'],
    outcome: { kind: 'continue', payload: { accountId: 'b' } }
  })
})
