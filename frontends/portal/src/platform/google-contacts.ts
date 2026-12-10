import {parsePhoneNumberFromString, type CountryCode} from 'libphonenumber-js/min';
import type {PhoneContact} from './contact-book';

type GoogleContact = {
  names?: {displayName?: string}[];
  emailAddresses?: {value?: string}[];
  phoneNumbers?: {canonicalForm?: string; value?: string}[];
};
function add(rows: PhoneContact[], name: string | undefined, emails: (string | undefined)[], phones: (string | undefined)[]) {
  const identifiers = new Set<string>();
  for (const email of emails) if (email?.trim()) identifiers.add(email.trim().toLowerCase());
  const region = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).maximize().region as CountryCode;
  for (const phone of phones) {
    if (!phone) continue;
    const number = parsePhoneNumberFromString(phone, region) ?? parsePhoneNumberFromString(phone, 'US');
    if (number) identifiers.add(number.number);
  }
  if (identifiers.size) rows.push({name: name || [...identifiers][0], identifiers: [...identifiers]});
}

export async function readGoogleContacts(token: string): Promise<PhoneContact[]> {
  const url = new URL('https://people.googleapis.com/v1/people/me/connections');
  url.searchParams.set('personFields', 'names,emailAddresses,phoneNumbers');
  url.searchParams.set('pageSize', '1000');
  const rows: PhoneContact[] = [];
  for (;;) {
    const response = await fetch(url, {headers: {Authorization: 'Bearer ' + token}, redirect: 'error', cache: 'no-store', credentials: 'omit'});
    if (!response.ok) throw new Error(`Could not read Google contacts. Please try again (${response.status}).`);
    const page = await response.json();
    for (const contact of (page.connections ?? []) as GoogleContact[]) {
      add(rows, contact.names?.[0]?.displayName, (contact.emailAddresses ?? []).map(e => e.value),
        (contact.phoneNumbers ?? []).map(p => p.canonicalForm || p.value));
    }
    if (!page.nextPageToken) return rows;
    url.searchParams.set('pageToken', page.nextPageToken);
  }
}
