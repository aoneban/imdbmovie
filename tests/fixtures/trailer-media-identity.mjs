export const validIdentities = [
  { type: 'movie', input: '42', expected: { mediaType: 'movie', id: 42 } },
  { type: 'tv', input: '42', expected: { mediaType: 'tv', id: 42 } },
  { type: 'movie', input: 1, expected: { mediaType: 'movie', id: 1 } },
  { type: 'tv', input: Number.MAX_SAFE_INTEGER, expected: { mediaType: 'tv', id: Number.MAX_SAFE_INTEGER } },
  { type: 'movie', input: String(Number.MAX_SAFE_INTEGER), expected: { mediaType: 'movie', id: Number.MAX_SAFE_INTEGER } },
];

export const invalidMediaTypes = ['person', 'Movie', 'TV', '', null, undefined, 42, {}];
export const invalidIds = [
  0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1,
  '', '0', '-1', '1.5', '042', ' 42 ', '+42', '4e2', '0x2a', '42/credits',
  String(Number.MAX_SAFE_INTEGER + 1), null, undefined, true, false, {}, [], [42],
];
