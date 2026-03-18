const ADMIN_IDS = (process.env.ARENA_ADMIN_CLERK_USER_IDS || process.env.ARENA_ADMIN_CLERK_USER_ID || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)

export function isArenaAdmin(userId: string | null | undefined): boolean {
  if (!userId) return false
  return ADMIN_IDS.includes(userId)
}
