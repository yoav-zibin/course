import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readCloudContacts} from '../src/platform/cloud-contacts';

test('Google import normalizes identifiers and reads the next page', async t => {
  const urls: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    urls.push(url);
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer fixture');
    return Response.json(urls.length === 1 ? {connections: [{names: [{displayName: 'Friend'}],
      emailAddresses: [{value: ' Friend@Example.org '}], phoneNumbers: [{canonicalForm: '+12025550123'}]}],
      nextPageToken: 'test page'} : {});
  });
  assert.deepEqual(await readCloudContacts('Google', 'fixture'), [{name: 'Friend', identifiers: ['friend@example.org', '+12025550123']}]);
  assert.equal(urls.length, 2);
  assert.equal(urls[1].searchParams.get('pageToken'), 'test page');
});

test('Outlook normalizes contacts and keeps pagination credentials on Graph', async t => {
  const next = 'https://graph.microsoft.com/v1.0/me/contacts?$skip=1';
  const pages = [{value: [], '@odata.nextLink': next}, {value: [{displayName: 'Friend', emailAddresses: [{address: 'Friend@Example.org'}]}]}];
  t.mock.method(globalThis, 'fetch', async () => Response.json(pages.shift()));
  assert.deepEqual(await readCloudContacts('Outlook', 'fixture'), [{name: 'Friend', identifiers: ['friend@example.org']}]);
  t.mock.restoreAll();
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({value: [], '@odata.nextLink': 'https://example.org/invalid'}));
  await assert.rejects(readCloudContacts('Outlook', 'fixture'), /Invalid contact page/);
  assert.equal(request.mock.callCount(), 1);
});
