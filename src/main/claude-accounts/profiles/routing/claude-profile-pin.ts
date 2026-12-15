import {
  CLAUDE_SYSTEM_ACCOUNT_PIN,
  isClaudeAccountPin
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import type { ClaudeProfileRouter, ClaudeProfileRouterSettings } from './claude-profile-router'
import { getSelectedClaudeAccountIdForTarget } from '../../selection/runtime-selection'
import { claudeProfileMissing } from './claude-profile-launch-errors'

/** The saved account a launch runs on: its pin (null for System default), else this host's
 *  selection. A removed pinned account refuses rather than fall back to the selected one. */
export function launchClaudeAccountId(
  settings: ClaudeProfileRouterSettings,
  router: Pick<ClaudeProfileRouter, 'savedAccount'>,
  pin: string | undefined
): string | null {
  if (pin === undefined) {
    return getSelectedClaudeAccountIdForTarget(settings, { runtime: 'host' })
  }
  if (pin === CLAUDE_SYSTEM_ACCOUNT_PIN) {
    return null
  }
  if (!isClaudeAccountPin(pin) || !router.savedAccount(pin)) {
    throw claudeProfileMissing()
  }
  return pin
}
