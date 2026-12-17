import { physicalWorkspaceOf } from '../../../shared/workspace/identity/person-workspace-key'
import { workspaceKindForWorktreeId } from '../../../shared/agent-launch/contracts/workspace-launch-kind'

/** `agent.launch.before`'s workspace fields; a teammate's own workspace is the kind of its Home. */
export function agentLaunchHookWorkspace(worktreeId: string | undefined): {
  workspaceId: string | null
  workspaceKind: 'worktree' | 'folder' | null
} {
  const kind = worktreeId ? workspaceKindForWorktreeId(physicalWorkspaceOf(worktreeId)) : null
  return {
    workspaceId: kind && kind !== 'floating' ? (worktreeId ?? null) : null,
    workspaceKind: kind === 'folder' ? 'folder' : kind === 'git-worktree' ? 'worktree' : null
  }
}
