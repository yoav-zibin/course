import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readGoogleContacts} from '../src/platform/google-contacts';

test('Google import normalizes identifiers and reads the next page', async t => {
  const urls: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    urls.push(new URL(url));
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer fixture');
    return Response.json(urls.length === 1 ? {connections: [{names: [{displayName: 'Friend'}],
      emailAddresses: [{value: ' Friend@Example.org '}], phoneNumbers: [{canonicalForm: '+12025550123'}]}],
      nextPageToken: 'test page'} : {});
  });
  assert.deepEqual(await readGoogleContacts('fixture'), [{name: 'Friend', identifiers: ['friend@example.org', '+12025550123']}]);
  assert.equal(urls.length, 2);
  assert.equal(urls[1].searchParams.get('pageToken'), 'test page');
});
