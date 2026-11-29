/**
 * Three-way merge used for conflict resolution between this device and Google Sheets.
 *
 * Instead of "last write wins" on updated_at (which silently loses edits), every
 * pending local change keeps a snapshot of the last version it saw from the server
 * (`base`). When the server version moved on, each field is compared:
 *  - changed only locally  -> keep local value
 *  - changed only remotely -> take remote value
 *  - changed on both sides to different values -> real conflict, user decides
 */

/** Fields that are bookkeeping, not user data; they never cause conflicts. */
const IGNORED_FIELDS = new Set([
  'version', 'syncStatus', 'updatedAt', 'updatedBy', 'workspaceId', 'localUri',
]);

export interface MergeResult<T> {
  merged: T;
  conflictingFields: string[];
}

function same(a: unknown, b: unknown): boolean {
  return (a ?? null) === (b ?? null);
}

/** Performs a field-level three-way merge. `base` may be null for never-synced records. */
export function threeWayMerge<T extends object>(base: T | null, local: T, remote: T): MergeResult<T> {
  const merged = { ...remote } as Record<string, unknown>;
  const localRec = local as Record<string, unknown>;
  const remoteRec = remote as Record<string, unknown>;
  const baseRec = (base ?? null) as Record<string, unknown> | null;
  const conflictingFields: string[] = [];

  const keys = new Set([...Object.keys(localRec), ...Object.keys(remoteRec)]);
  keys.forEach((key) => {
    if (IGNORED_FIELDS.has(key)) return;
    const l = localRec[key];
    const r = remoteRec[key];
    if (same(l, r)) return;

    if (!baseRec) {
      // No common ancestor: any difference is a conflict.
      conflictingFields.push(key);
      return;
    }
    const b = baseRec[key];
    const localChanged = !same(l, b);
    const remoteChanged = !same(r, b);
    if (localChanged && !remoteChanged) merged[key] = l;
    else if (localChanged && remoteChanged) conflictingFields.push(key);
    // remote-only change: already in merged
  });

  return { merged: merged as T, conflictingFields };
}

/** Returns the list of user-facing fields that differ between two records. */
export function diffFields<T extends object>(a: T, b: T): string[] {
  const ar = a as Record<string, unknown>;
  const br = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ar), ...Object.keys(br)]);
  return [...keys].filter((k) => !IGNORED_FIELDS.has(k) && !same(ar[k], br[k]));
}

