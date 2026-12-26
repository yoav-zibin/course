import type {RecordData} from '../core/feature-bundle';

export interface GameProgressAccount {
  baseUrl: string;
  accountId?: string;
  load: () => Promise<RecordData>;
  isCurrent: () => boolean;
}

export interface GameServices {
  label: string;
  linked(accountId: string): Promise<boolean>;
  stop(accountId: string): Promise<void>;
  sync(account: GameProgressAccount, view?: 'leaderboard' | 'achievements'): Promise<void>;
}

export const gameServices: GameServices | undefined = undefined;
