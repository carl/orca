// Which of the owner's accounts a launch bills stays the owner's choice: through the real dispatcher
// and runtime, a teammate's `account` is refused before anything runs, and the owner's is not.
import { afterEach, expect, it } from 'vitest'
import { rig, settleTeammateRig } from './teammate-tabs.test-support'

afterEach(settleTeammateRig)

it("refuses a teammate's launch that names an account, and lets the owner's through", async () => {
  const r = await rig({ home: 'other' })
  const launch = (deviceId: string) =>
    r.send(deviceId, 'agent.launch', {
      agent: 'codex',
      target: { kind: 'existing', worktree: `id:${r.workspace}` },
      surface: 'chat',
      account: 'claude2@example.com'
    })

  expect(await launch('mate-desk')).toMatchObject({
    ok: false,
    error: { code: 'invalid_argument', message: expect.stringContaining("owner's choice") }
  })
  // Past authorization, the launch's own checks answer: the flag is for Claude.
  expect(await launch('owner-desk')).toMatchObject({
    ok: false,
    error: { message: '--account is only supported for Claude.' }
  })
})
