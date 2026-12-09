import {cleanAccounts} from '../core/account-data';
import * as storage from './storage';
import {isQuotaError, translationEvictions} from './recoverable-cache';
import type { Account } from '../core/types';
export const ACCOUNTS_KEY = 'game-platform.accounts.v1';
export const CURRENT_KEY = 'game-platform.current-account.v1';
// Browser storage is already isolated by the serving API origin. Keep these
// established keys shared with Admin and the existing browser sign-in flow.
async function writeAccountSetting(key: string, value: string): Promise<void> {
  try {
    await storage.setItem(key, value);
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    const candidates = await translationEvictions(storage);
    candidates.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
    for (const candidate of candidates) {
      await storage.removeItem(candidate.key);
      try {
        await storage.setItem(key, value);
        return;
      } catch (retryError) {
        if (!isQuotaError(retryError)) throw retryError;
      }
    }
    throw error;
  }
}
export const saveCurrentAccount=(id:string,_base?:string)=>writeAccountSetting(CURRENT_KEY,id);
export const loadCurrentAccount=(_base?:string)=>storage.getItem(CURRENT_KEY);
export async function loadAccounts(_base?:string): Promise<Account[]> { const text = await storage.getItem(ACCOUNTS_KEY); const value = text ? JSON.parse(text) : []; if (!Array.isArray(value)) throw new Error('Saved accounts need recovery'); const accounts=cleanAccounts(value.filter(a => typeof a?.id === 'string' && typeof a.password === 'string')); if(value.some(a=>a&&Object.hasOwn(a,'referral_code')))await writeAccountSetting(ACCOUNTS_KEY,JSON.stringify(accounts)).catch(()=>{});return accounts; }
export async function saveAccounts(accounts: Account[],_base?:string): Promise<void> { await writeAccountSetting(ACCOUNTS_KEY, JSON.stringify(cleanAccounts(accounts))); }
