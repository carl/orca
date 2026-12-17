import {
  CLAUDE_SYSTEM_ACCOUNT_PIN,
  claudeAccountPinOf,
  isClaudeAccountPin
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import { getClaudeProfileRouter } from '../profiles/routing/claude-profile-installed-router'
import type { ClaudeManagedAccount } from '../../../shared/agent-accounts/managed-account-types'
import {
  getManagedAccountDisplayName,
  getManagedAccountLookupNames,
  type ManagedAccountDisplayNames
} from '../../../shared/agent-accounts/managed-account-display-names'
import { matchManagedAccount } from '../../../shared/agent-accounts/managed-account-lookup'
import { AGENT_LAUNCH_SURFACE_UNAVAILABLE_CODE } from '../../../shared/agent-launch/contracts/agent-launch-surface'
import { OrchestrationError } from '../../runtime/orchestration/orchestration-error'

/** A chat cannot start on the account its launch chose. Nothing was created, and the launch must not
 *  fall back to another account or a terminal, so it reaches the caller as it is. */
export class ClaudeAccountPinError extends OrchestrationError {
  constructor(message: string) {
    super(AGENT_LAUNCH_SURFACE_UNAVAILABLE_CODE, message)
    this.name = 'ClaudeAccountPinError'
  }
}

/** The Claude account `orca agent launch --account` names: a saved account's id, email or label,
 *  matched as `orca account select` matches them, or `system`. Refuses rather than guesses, since
 *  the pin decides which account is billed. */
export function resolveClaudeAccountPin(
  settings: {
    claudeManagedAccounts?: readonly ClaudeManagedAccount[]
    managedAccountDisplayNames?: ManagedAccountDisplayNames
  },
  query: string
): string {
  const wanted = query.trim()
  if (!wanted) {
    throw new ClaudeAccountPinError(
      'An account is needed: a saved account id, email or label from `orca account list`, or `system`.'
    )
  }
  if (wanted === CLAUDE_SYSTEM_ACCOUNT_PIN) {
    return wanted
  }
  const accounts = settings.claudeManagedAccounts ?? []
  const found = matchManagedAccount(
    getManagedAccountLookupNames(
      accounts.map(({ id, email }) => ({
        id,
        email,
        displayName: getManagedAccountDisplayName(settings.managedAccountDisplayNames, 'claude', id)
      }))
    ),
    wanted
  )
  const match = found.kind === 'match' ? accounts.find((a) => a.id === found.id) : undefined
  // A WSL account's folder lives in the distro; a host chat would run on a different login.
  if (match?.managedAuthRuntime === 'wsl') {
    throw new ClaudeAccountPinError(
      `Claude account "${wanted}" is signed in inside WSL, so a chat on this host cannot use it.`
    )
  }
  if (match && isClaudeAccountPin(match.id)) {
    return match.id
  }
  throw new ClaudeAccountPinError(
    found.kind === 'ambiguous'
      ? `Several Claude accounts match "${wanted}"; pass one of their ids: ${found.ids.join(', ')}.`
      : `No saved Claude account matches "${wanted}". Run \`orca account list\` to see the saved accounts.`
  )
}

/** Resolves a new chat's account home; a pin it cannot honour refuses in its own words. */
export async function withClaudeAccountPin<T>(
  accountPin: string | undefined,
  location: { wslDistro: string | null },
  resolve: (pinned: { accountPin?: string }) => T | Promise<T>
): Promise<T> {
  if (!accountPin) {
    return resolve({})
  }
  if (location.wslDistro) {
    throw new ClaudeAccountPinError(
      'A chat in a WSL workspace runs on the account selected inside WSL, so it cannot start on a chosen account.'
    )
  }
  try {
    return await resolve({ accountPin })
  } catch (error) {
    throw error instanceof ClaudeAccountPinError
      ? error
      : new ClaudeAccountPinError(error instanceof Error ? error.message : String(error))
  }
}

/** A chat started on a saved account that has since been removed: its running agent is outgrown,
 *  and its next start refuses rather than move to another account. */
export function claudeAccountPinRetired(record: {
  provider: string
  accountPin?: string
}): boolean {
  const pin = claudeAccountPinOf(record)
  const router = getClaudeProfileRouter()
  return (
    pin !== undefined && pin !== CLAUDE_SYSTEM_ACCOUNT_PIN && !!router && !router.savedAccount(pin)
  )
}
