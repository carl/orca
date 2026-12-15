/** One saved account and the names a person may call it by (email, label, subject). */
export type ManagedAccountChoice = { id: string; names: readonly (string | null | undefined)[] }

export type ManagedAccountMatch =
  | { kind: 'match'; id: string }
  | { kind: 'ambiguous'; ids: string[] }
  | { kind: 'none' }

/** An exact id first, then a case-insensitive name. A name several accounts share (one email in two
 *  organizations) is ambiguous: the caller refuses rather than guess which subscription to bill. */
export function matchManagedAccount(
  accounts: readonly ManagedAccountChoice[],
  query: string
): ManagedAccountMatch {
  const byId = accounts.find((account) => account.id === query)
  if (byId) {
    return { kind: 'match', id: byId.id }
  }
  const needle = query.toLowerCase()
  const byName = accounts.filter((account) =>
    account.names.some((name) => name?.toLowerCase() === needle)
  )
  if (byName.length === 1) {
    return { kind: 'match', id: byName[0].id }
  }
  return byName.length > 1
    ? { kind: 'ambiguous', ids: byName.map((account) => account.id) }
    : { kind: 'none' }
}
