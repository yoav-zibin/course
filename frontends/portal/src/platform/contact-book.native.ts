import * as Contacts from 'expo-contacts/legacy';
import {parsePhoneNumberFromString, type CountryCode} from 'libphonenumber-js/min';
import type {PhoneContact} from './contact-book';

export async function readContacts(): Promise<PhoneContact[]> {
  const permission = await Contacts.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Allow contact access in Settings to find your friends.');
  const region=new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).maximize().region as CountryCode|undefined;
  let offset = 0;
  const rows: PhoneContact[] = [];
  for (;;) {
    const page = await Contacts.getContactsAsync({fields:[Contacts.Fields.Emails,Contacts.Fields.PhoneNumbers],
      pageSize:250,pageOffset:offset});
    for (const contact of page.data) {
      const emails = (contact.emails || []).map(e => e.email?.trim().toLowerCase());
      const phones = (contact.phoneNumbers || []).map(p => parsePhoneNumberFromString(p.number || '',
        (p.countryCode?.toUpperCase() as CountryCode | undefined) || region)?.number);
      const identifiers = [...emails,...phones].filter((id):id is string => !!id);
      if (identifiers.length) rows.push({name:contact.name,identifiers});
    }
    offset += page.data.length;
    if (!page.hasNextPage || !page.data.length) return rows;
  }
}
