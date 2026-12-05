// Keep the shared auction rules and expose only public auction information.
const masterpiece = auctionSpec({lots: 6});

masterpiece.scores = S => S.coins.map((coins, seat) => coins + S.won[seat]);

masterpiece.panels = S => {
  const panels = [{
    id: "portfolio",
    kind: "list",
    items: S.coins.map((coins, seat) => ({
      k: "portfolio_row",
      p: {coins, art: S.won[seat], total: coins + S.won[seat]},
    })),
  }];

  if (!S.over) {
    panels.push({
      id: "lot",
      kind: "list",
      items: [
        {k: "lot_of", p: {lot: S.lot + 1, total: S.vals.length}},
        {k: "estimate", p: {value: S.est[S.lot]}},
        {k: "bids_in", p: {count: S.bids.filter(bid => bid >= 0).length, total: S.n}},
      ],
    });
  }
  if (S.recap) {
    const {lot, w, top, value} = S.recap;
    panels.push({
      id: "recap",
      kind: "text",
      items: [
        {k: "sold_lot", p: {lot: lot + 1, seat: w + 1}},
        {k: "sale_amounts", p: {bid: top, value}},
      ],
    });
  }
  return panels;
};

const game = defineGame(masterpiece);
