import * as storage from '../platform/storage';
import {isOnline} from '../platform/connectivity';
import {readLocalUiTest} from '../platform/legacy';
import {PortalApi} from './api';
import {requestId} from './random-id';
import type {Account} from './types';

export type BugReportBody = {
  text: string;
  screenshot: string | null;
  diagnostics: Record<string, unknown>;
  automatic?: boolean;
};
type Receipt = {id?: string; status: string};
type SendReport = (body: BugReportBody, id: string) => Promise<Receipt>;
type Outbox = {
  submit(scope: string, body: BugReportBody, send: SendReport): Promise<Receipt | null>;
  flush(scope: string, send: SendReport, immediate?: boolean, isCurrent?: () => boolean): Promise<void>;
};
const {createOutbox} = require('../../../../static/shared/bug-report-outbox.js');
const outbox: Outbox = createOutbox(storage, (run: () => Promise<unknown>) => storage.exclusive('bug-reports', run), requestId, isOnline);

export function portalBugReports(base: string, account: Account | null, locale: string) {
  const scope = JSON.stringify([base, account?.id ?? null]);
  const api = new PortalApi(base, () => locale, (url, options) => fetch(url, {...options, credentials: 'omit'}));
  const send: SendReport = (body, id) => api.request('POST', '/bug-reports', body, account, id);
  return {
    async submit(body: BugReportBody) {
      if (!base || readLocalUiTest()) throw new Error('Bug reporting is unavailable in this session.');
      return outbox.submit(scope, body, send);
    },
    flush(immediate: boolean, isCurrent: () => boolean) {
      return outbox.flush(scope, send, immediate, isCurrent);
    },
  };
}
