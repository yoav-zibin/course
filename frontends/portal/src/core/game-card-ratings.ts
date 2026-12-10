// Ratings on game cards ("92% 👍 · 25 ratings"): every card asks for its game's rating,
// and the asks made within a moment go out together as one GET /games/ratings (at most
// 100 ids each), so a screen of carousels costs a request or two, not one per card.
// Kept free of React so it can be tested directly.

export interface CardRating {
  ratings: number;
  percent_up: number;
}

/** GET /games/ratings?ids=…: only games with at least 5 votes are listed. */
export type FetchRatings = (ids: string[]) => Promise<Record<string, CardRating>>;

export const CARD_RATINGS_MAX_IDS = 100;

export interface RatingsBatcher {
  /** The game's rating, null when it has fewer than 5 votes, undefined until known. */
  get(gameId: string): CardRating | null | undefined;
  /** Asks for the game's rating (once; later asks reuse the answer). */
  request(gameId: string): void;
  /** Records a rating the server just sent (after a vote), so cards match it. */
  set(gameId: string, rating: CardRating | null): void;
  /** Calls [listener] whenever ratings arrive; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Replaces how ratings are fetched (the portal's request function changes). */
  setFetch(fetch: FetchRatings): void;
}

export function createRatingsBatcher(fetch: FetchRatings, delayMs = 50): RatingsBatcher {
  const known = new Map<string, CardRating | null>();
  const pending = new Set<string>();
  const inFlight = new Set<string>();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const notify = () => listeners.forEach(listener => listener());

  const flush = () => {
    timer = null;
    const ids = [...pending];
    pending.clear();
    for (let start = 0; start < ids.length; start += CARD_RATINGS_MAX_IDS) {
      const chunk = ids.slice(start, start + CARD_RATINGS_MAX_IDS);
      chunk.forEach(id => inFlight.add(id));
      fetch(chunk).then(ratings => {
        for (const id of chunk) if (!known.has(id)) known.set(id, ratings[id] ?? null);
        notify();
      }).catch(() => {
        // The rating is a nicety: stay quiet, and let a later screen ask again.
      }).finally(() => chunk.forEach(id => inFlight.delete(id)));
    }
  };

  return {
    get: gameId => known.get(gameId),
    request(gameId) {
      if (!gameId || known.has(gameId) || pending.has(gameId) || inFlight.has(gameId)) return;
      pending.add(gameId);
      timer ??= setTimeout(flush, delayMs);
    },
    set(gameId, rating) {
      known.set(gameId, rating);
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setFetch(next) { fetch = next; },
  };
}
