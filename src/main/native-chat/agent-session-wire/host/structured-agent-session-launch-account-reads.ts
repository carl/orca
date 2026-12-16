import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentSessionAccountHome } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'

/** Which account a start of a chat would run on now, as the host decides it. */
export type StructuredAgentSessionLaunchAccountReads = {
  /** The account home a start of this chat would launch under now, read without side effects;
   *  null for an agent whose chats keep the account they were created on. The default read may
   *  throw while that account's folder is missing; `identity` names it regardless. */
  launchAccountHome?: (
    record: AgentSessionRecord,
    purpose?: 'read' | 'identity'
  ) => Promise<AgentSessionAccountHome | null>
  /** The chat's pinned account was removed: its agent is outgrown and its next start refuses. */
  launchAccountRetired?: (record: AgentSessionRecord) => boolean
}
