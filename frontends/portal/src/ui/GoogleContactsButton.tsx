import type {PhoneContact} from '../platform/contact-book';

export type GoogleContactProps = {
  googleId?: string;
  onImport: (read: () => Promise<PhoneContact[]>) => Promise<void>;
  busy: boolean;
};

export default function GoogleContactsButton(_props: GoogleContactProps) { return null; }
