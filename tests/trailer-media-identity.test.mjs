import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { validIdentities, invalidMediaTypes, invalidIds } from './fixtures/trailer-media-identity.mjs';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/app/features/trailers/trailer-media-identity.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const { createTrailerMediaIdentity, trailerMediaIdentityKey } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
);

test('canonical route and numeric IDs produce typed movie/TV identities', () => {
  for (const { type, input, expected } of validIdentities) {
    assert.deepEqual(createTrailerMediaIdentity(type, input), expected);
  }
});

test('equal numeric IDs remain distinct across movie and TV routes', () => {
  const movie = createTrailerMediaIdentity('movie', '42');
  const tv = createTrailerMediaIdentity('tv', '42');
  assert.equal(trailerMediaIdentityKey(movie), 'movie:42');
  assert.equal(trailerMediaIdentityKey(tv), 'tv:42');
  assert.notEqual(trailerMediaIdentityKey(movie), trailerMediaIdentityKey(tv));
  assert.equal(trailerMediaIdentityKey(createTrailerMediaIdentity('movie', 42)), trailerMediaIdentityKey(movie));
  assert.notEqual(trailerMediaIdentityKey(createTrailerMediaIdentity('movie', '43')), trailerMediaIdentityKey(movie));
});

test('invalid media types cannot create a request identity', () => {
  for (const type of invalidMediaTypes) {
    assert.equal(createTrailerMediaIdentity(type, '42'), null);
  }
});

test('invalid, unsafe and coercible IDs are rejected for both media types', () => {
  for (const type of ['movie', 'tv']) {
    for (const id of invalidIds) {
      assert.equal(createTrailerMediaIdentity(type, id), null, `${type}: ${String(id)}`);
    }
  }
});
