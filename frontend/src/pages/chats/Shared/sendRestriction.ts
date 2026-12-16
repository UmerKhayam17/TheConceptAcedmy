/** Restricted in a group right now? (canSend false, and no end date or the end date is still ahead) */
export function isRestrictedNow(p: { canSend?: boolean; sendBlockedUntil?: string | null } | null | undefined) {
  if (!p || p.canSend !== false) return false;
  return !p.sendBlockedUntil || new Date(p.sendBlockedUntil) > new Date();
}
