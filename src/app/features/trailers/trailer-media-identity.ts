export type TrailerMediaType = 'movie' | 'tv';

export interface TrailerMediaIdentity {
  readonly mediaType: TrailerMediaType;
  readonly id: number;
}

export function createTrailerMediaIdentity(
  mediaType: unknown,
  rawId: unknown
): TrailerMediaIdentity | null {
  if (mediaType !== 'movie' && mediaType !== 'tv') return null;

  // Accept canonical route IDs and safe numeric IDs; reject coercible values.
  const id =
    typeof rawId === 'string' && /^[1-9]\d*$/.test(rawId)
      ? Number(rawId)
      : rawId;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0)
    return null;

  return { mediaType, id };
}

export function trailerMediaIdentityKey(
  identity: TrailerMediaIdentity
): string {
  return `${identity.mediaType}:${identity.id}`;
}
