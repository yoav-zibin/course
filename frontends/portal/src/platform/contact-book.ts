export type PhoneContact = {name:string; identifiers:string[]};
export async function readContacts(): Promise<PhoneContact[]> { return []; }
