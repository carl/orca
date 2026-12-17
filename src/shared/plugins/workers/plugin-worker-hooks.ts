import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { PLUGIN_HOOK_NAMES } from '../contributions/plugin-hook-contribution'
import { isPluginJsonObject } from '../manifest/plugin-json-object'

/** What `next(event)` returns: the handler returns it to let the chain go on. */
class PluginHookContinue {
  constructor(readonly event: unknown) {}
}

export type PluginHookNext = (event?: unknown) => PluginHookContinue
export type PluginHookHandler = (event: unknown, next: PluginHookNext) => unknown

export const pluginWorkerHookParamsSchema = lazyZodSchema(() =>
  z.object({
    event: z.enum(PLUGIN_HOOK_NAMES),
    payload: z.unknown(),
    /** Event fields Orca keeps for this run; each handler sees them, whatever an earlier one did. */
    fixed: z.record(z.string(), z.unknown()).optional()
  })
)

/** One worker's verdict: go on with (possibly changed) `payload`, or stop with `result`. */
export const pluginWorkerHookDecisionSchema = lazyZodSchema(() =>
  z.discriminatedUnion('decision', [
    z.object({ decision: z.literal('continue'), payload: z.unknown() }),
    z.object({ decision: z.literal('result'), result: z.unknown() })
  ])
)

export type PluginWorkerHookDecision = z.infer<typeof pluginWorkerHookDecisionSchema>

/** Runs one worker's handlers for a hook in registration order; the host validates the outcome. */
export async function runPluginWorkerHookHandlers(
  handlers: Iterable<PluginHookHandler>,
  payload: unknown,
  signal?: AbortSignal,
  fixed: Readonly<Record<string, unknown>> = {}
): Promise<PluginWorkerHookDecision> {
  // A copy per handler, so one that edits the event in place cannot show the next a changed fixed field.
  const keepFixed = (event: unknown): unknown =>
    Object.keys(fixed).length > 0 && isPluginJsonObject(event) && !Array.isArray(event)
      ? { ...event, ...fixed }
      : event
  let current = keepFixed(payload)
  for (const handler of handlers) {
    if (signal?.aborted) {
      return { decision: 'continue', payload: current }
    }
    const next: PluginHookNext = (event) => new PluginHookContinue(event ?? current)
    const returned = await handler(current, next)
    if (returned instanceof PluginHookContinue) {
      current = keepFixed(returned.event)
    } else if (returned !== undefined && returned !== null) {
      return { decision: 'result', result: returned }
    } else {
      current = keepFixed(current)
    }
  }
  return { decision: 'continue', payload: current }
}
