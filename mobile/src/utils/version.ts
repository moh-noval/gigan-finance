/**
 * Compares two dotted version strings ("1.2.10" vs "1.2.9").
 * Returns -1 when a < b, 0 when equal, 1 when a > b. Non-numeric parts count as 0.
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const pa = a.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const pb = b.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

export type UpdateDecision = 'none' | 'optional' | 'mandatory';

/**
 * Decides which update prompt to show.
 * - Below minimum supported version -> mandatory (app access is restricted).
 * - Below latest version -> optional, or mandatory if the release is flagged mandatory.
 */
export function decideUpdate(
  current: string,
  latest: string,
  minimumSupported: string,
  updateType: 'optional' | 'mandatory',
): UpdateDecision {
  if (compareVersions(current, minimumSupported) < 0) return 'mandatory';
  if (compareVersions(current, latest) < 0) return updateType === 'mandatory' ? 'mandatory' : 'optional';
  return 'none';
}

