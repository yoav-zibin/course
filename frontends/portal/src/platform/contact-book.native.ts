import * as Contacts from 'expo-contacts/legacy';
import {parsePhoneNumberFromString, type CountryCode} from 'libphonenumber-js/min';
import type {PhoneContact} from './contact-book';

export async function readContacts(): Promise<PhoneContact[]> {
  const permission = await Contacts.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Allow contact access in Settings to find your friends.');
  const locale=Intl.DateTimeFormat().resolvedOptions().locale;
  const region=(typeof Intl.Locale==='function' ? new Intl.Locale(locale).maximize().region
    : locale.split(/[-_]/).slice(1).find(part=>/^[a-z]{2}$/i.test(part))?.toUpperCase()) as CountryCode|undefined;
  let offset = 0;
  const rows: PhoneContact[] = [];
  for (;;) {
    const page = await Contacts.getContactsAsync({fields:[Contacts.Fields.Emails,Contacts.Fields.PhoneNumbers],
      pageSize:250,pageOffset:offset});
    for (const contact of page.data) {
      const emails = (contact.emails || []).map(e => e.email?.trim().toLowerCase());
      const phones = (contact.phoneNumbers || []).map(phone => {
        if (!phone.number) return;
        const country = (phone.countryCode?.toUpperCase() as CountryCode | undefined) || region;
        const parsed = parsePhoneNumberFromString(phone.number, country);
        if (parsed || country === 'US') return parsed?.number;
        return parsePhoneNumberFromString(phone.number, 'US')?.number;
      });
      const identifiers = [...emails,...phones].filter((id):id is string => !!id);
      if (identifiers.length) rows.push({name:contact.name,identifiers});
    }
    offset += page.data.length;
    if (!page.hasNextPage || !page.data.length) return rows;
  }
}
