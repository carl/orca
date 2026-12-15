/** The pane's path to the which-account file the `claude` shell function re-reads on every launch. */
export const CLAUDE_PROFILE_POINTER_ENV = 'ORCA_CLAUDE_PROFILE_POINTER'

/** Set beside every CLAUDE_CONFIG_DIR Orca injects, so its own value never reads as the user's. */
export const CLAUDE_INJECTED_CONFIG_DIR_ENV = 'ORCA_CLAUDE_INJECTED_CONFIG_DIR'

/** The user's own CLAUDE_CONFIG_DIR an injected value replaced; System default restores it. */
export const CLAUDE_USER_CONFIG_DIR_ENV = 'ORCA_CLAUDE_USER_CONFIG_DIR'

export const CLAUDE_PROFILE_MISSING_MESSAGE =
  "The selected Claude account's folder is missing. Sign in to it again or choose another account."

export const CLAUDE_PROFILE_SETUP_FAILED_MESSAGE =
  'The selected Claude account could not be set up. Try again or choose another account.'

/** The pin naming System default rather than a saved account. */
export const CLAUDE_SYSTEM_ACCOUNT_PIN = 'system'

/** A launch on a chosen account is a chat: a terminal's shell can switch accounts on its own. */
export const CLAUDE_ACCOUNT_PIN_CHATS_ONLY_MESSAGE =
  '--account applies to chats only, and this launch would start a terminal. Pass --surface chat, or omit --account.'

/** A terminal runs on the selected account, so continuing a pinned chat there would move it. */
export const CLAUDE_ACCOUNT_PIN_NO_TERMINAL_CONTINUE_MESSAGE =
  'This chat stays on the Claude account it was started on, and a terminal would continue it on the selected account instead. Keep using it as a chat.'

/** A saved account id or `system`; ids are also path segments, so nothing else passes. */
export function isClaudeAccountPin(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,512}$/.test(value)
}

/** A chat's Claude account pin applies only while it runs Claude. */
export function claudeAccountPinOf(record: {
  provider: string
  accountPin?: string
}): string | undefined {
  return record.provider === 'claude' ? record.accountPin : undefined
}
