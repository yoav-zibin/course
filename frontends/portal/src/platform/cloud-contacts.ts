import {parsePhoneNumberFromString, type CountryCode} from 'libphonenumber-js/min';
import type {PhoneContact} from './contact-book';

type GoogleContact = {
  names?: {displayName?: string}[];
  emailAddresses?: {value?: string}[];
  phoneNumbers?: {canonicalForm?: string; value?: string}[];
};
type OutlookContact = {
  displayName?: string;
  emailAddresses?: {address?: string}[];
  mobilePhone?: string;
  homePhones?: string[];
  businessPhones?: string[];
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

export async function readCloudContacts(provider: 'Google' | 'Outlook', token: string): Promise<PhoneContact[]> {
  const google = provider === 'Google';
  const first = google
    ? 'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=1000'
    : 'https://graph.microsoft.com/v1.0/me/contacts?$select=displayName,emailAddresses,mobilePhone,homePhones,businessPhones&$top=250';
  const rows: PhoneContact[] = [];
  let url: URL | undefined = new URL(first);
  while (url) {
    if (url.origin !== new URL(first).origin) throw new Error('Invalid contact page.');
    const response = await fetch(url, {headers: {Authorization: 'Bearer ' + token}, redirect: 'error', cache: 'no-store', credentials: 'omit'});
    if (!response.ok) throw new Error(`Could not read ${provider} contacts. Please try again (${response.status}).`);
    const page = await response.json();
    if (google) {
      for (const contact of (page.connections ?? []) as GoogleContact[]) {
        add(rows, contact.names?.[0]?.displayName, (contact.emailAddresses ?? []).map(e => e.value),
          (contact.phoneNumbers ?? []).map(p => p.canonicalForm || p.value));
      }
      url = page.nextPageToken ? new URL(first) : undefined;
      url?.searchParams.set('pageToken', page.nextPageToken);
    } else {
      for (const contact of page.value as OutlookContact[]) {
        add(rows, contact.displayName, (contact.emailAddresses ?? []).map(e => e.address),
          [contact.mobilePhone, ...(contact.homePhones ?? []), ...(contact.businessPhones ?? [])]);
      }
      url = page['@odata.nextLink'] ? new URL(page['@odata.nextLink']) : undefined;
    }
  }
  return rows;
}
