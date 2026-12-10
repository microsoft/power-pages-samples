export const invalidOpportunityCitation = 'This opportunity link is invalid. Ask the assistant for a new record link.'

export function opportunityCitationPath(search: string): string | undefined {
  const ids = new URLSearchParams(search).getAll('id')
  const id = ids[0]
  if (ids.length !== 1 || typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return undefined
  return `/opportunities/managed-opportunities/opportunity-details/?id=${encodeURIComponent(id)}`
}
