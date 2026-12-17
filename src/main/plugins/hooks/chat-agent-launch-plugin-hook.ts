import { PLUGIN_HOOK_SPECS } from '../../../shared/plugins/events/plugin-hook-payloads'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { StructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { getClaudeProfileRouter } from '../../claude-accounts/profiles/routing/claude-profile-installed-router'
import {
  ClaudeAccountPinError,
  resolveClaudeAccountPin
} from '../../claude-accounts/selection/claude-account-pin'
import { pluginHookWanted, runPluginHook } from './plugin-hook-dispatch'
import { agentLaunchHookWorkspace } from './agent-launch-hook-workspace'

/** `agent.launch.before` for a new chat: returns the account pin it starts on, or throws a refusal. */
export async function chatLaunchAccountPin(args: {
  runtime: Pick<OrcaRuntimeService, 'showTerminalWorkspaceLaunchScope' | 'requireStore'>
  ensureHost: () => Promise<StructuredAgentSessionHost>
  envelope: { sessionId: string; clientOperationId: string }
  caller: { callerKey: string }
  agent: string
  worktree: string
  accountPin?: string
  resumeFrom?: unknown
  forkFrom?: unknown
}): Promise<string | undefined> {
  const hooked = pluginHookWanted('agent.launch.before')
  if (args.resumeFrom || args.forkFrom || (!hooked && args.agent !== 'claude')) {
    return args.accountPin
  }
  // A retried create keeps what its first attempt decided, whether or not a plugin is installed now.
  const { store } = (await args.ensureHost()).deps
  if (store.getOperationRow(args.caller.callerKey, args.envelope.clientOperationId)) {
    const record = store.getRecord(args.envelope.sessionId)
    return record ? record.accountPin : args.accountPin
  }
  if (!hooked) {
    return args.accountPin
  }
  const scope = await args.runtime.showTerminalWorkspaceLaunchScope(args.worktree)
  const asked = args.accountPin ?? null
  const decided = await runPluginHook(
    'agent.launch.before',
    PLUGIN_HOOK_SPECS['agent.launch.before'].payload,
    {
      agent: args.agent,
      ...agentLaunchHookWorkspace(scope.id),
      surface: 'chat',
      command: args.agent,
      env: {},
      ...(args.agent === 'claude' ? { accountId: asked } : {})
    }
  )
  const chosen = decided.accountId === undefined ? asked : decided.accountId
  // The account a person named is theirs to change; a plugin that disagrees may deny the launch.
  if (args.agent !== 'claude' || asked !== null || chosen === null) {
    return args.accountPin
  }
  // Accounts are this host's; an SSH workspace's agent runs where they are not.
  if (scope.connectionId) {
    throw chosenAccountRefused(chosen, 'a chosen account works in local workspaces only.')
  }
  return pluginChosenAccountPin(args.runtime, chosen)
}

type ChatLaunchAccountArgs = Parameters<typeof chatLaunchAccountPin>[0] & {
  runtime: Pick<OrcaRuntimeService, 'resolveStructuredAgentSessionCreateIntent'>
  onAccountDecided?: (accountPin: string | undefined) => void
}

/** Decides a new chat's account once; a refused account the hook chose is named as its choice. */
export async function decideChatLaunchAccount(args: ChatLaunchAccountArgs): Promise<{
  accountPin: string | undefined
  ensureHost: () => Promise<StructuredAgentSessionHost>
  resolveCreateIntent: OrcaRuntimeService['resolveStructuredAgentSessionCreateIntent']
}> {
  let hostReady: Promise<StructuredAgentSessionHost> | undefined
  const ensureHost = () => (hostReady ??= args.ensureHost())
  const accountPin = await chatLaunchAccountPin({ ...args, ensureHost })
  args.onAccountDecided?.(accountPin)
  const chosen = accountPin !== args.accountPin ? accountPin : undefined
  const resolveCreateIntent: OrcaRuntimeService['resolveStructuredAgentSessionCreateIntent'] = (
    input
  ) =>
    args.runtime.resolveStructuredAgentSessionCreateIntent(input).catch((error: unknown) => {
      throw chosen && error instanceof ClaudeAccountPinError
        ? chosenAccountRefused(chosen, error.message)
        : error
    })
  return { accountPin, ensureHost, resolveCreateIntent }
}

/** A chat cannot start on the account the hook chose; says so, since no `--account` named it. */
export function chosenAccountRefused(accountId: string, reason: string): ClaudeAccountPinError {
  return new ClaudeAccountPinError(
    `agent.launch.before chose Claude account "${accountId}": ${reason}`
  )
}

/** Refuses rather than start the chat on an account the plugin did not choose. */
function pluginChosenAccountPin(
  runtime: Pick<OrcaRuntimeService, 'requireStore'>,
  accountId: string
): string {
  const refused = (reason: string) => chosenAccountRefused(accountId, reason)
  if (!getClaudeProfileRouter()) {
    throw refused('this Orca host does not route Claude accounts.')
  }
  try {
    return resolveClaudeAccountPin(runtime.requireStore().getSettings(), accountId)
  } catch (error) {
    throw refused(error instanceof Error ? error.message : String(error))
  }
}
