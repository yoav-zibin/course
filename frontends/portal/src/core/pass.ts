// The pass track: lifetime goals with claimable rewards. Kept free of React
// so the ordering and claim rules can be tested directly. Progress and
// claiming live on the server (GET /me/record, POST /me/pass/claim); this
// module only reads the answers the record already carries.
import type {PassData, PassTierState} from './feature-bundle';

/** Tiers the player finished but has not claimed yet, in track order. */
export function claimableTiers(pass: PassData): PassTierState[] {
  return pass.tiers.filter(tier => tier.done && !tier.claimed);
}

/** The next goal the player is working toward: the first unfinished tier. */
export function nextGoal(pass: PassData): PassTierState | null {
  return pass.tiers.find(tier => !tier.done) ?? null;
}

/** A tier's progress as a 0–100 fill percentage. */
export function tierProgressPercent(tier: PassTierState): number {
  if (tier.target <= 0) return 0;
  return Math.round(100 * Math.min(tier.progress, tier.target) / tier.target);
}
