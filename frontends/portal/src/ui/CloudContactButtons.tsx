import type {PhoneContact} from '../platform/contact-book';

export type CloudContactProps = {
  googleId?: string;
  outlookId?: string;
  onImport: (read: () => Promise<PhoneContact[]>) => Promise<void>;
  busy: boolean;
};

export default function CloudContactButtons(_props: CloudContactProps) { return null; }
