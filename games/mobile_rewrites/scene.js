const WIDTH = 480;
const PALETTE = ["#ffe0a1", "#92ded3", "#e8a5b5", "#bdb9ff"];
const short = (s, n) => {
  const chars = Array.from(String(s));
  return chars.length > n ? chars.slice(0, n-1).join("")+"…" : chars.join("");
};

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state || {};
    const t = key => (input.strings || {})[key] || WORDS[key];
    const active = input.status === "ongoing" && !input.replay && input.acting_for_player_index != null;
    const options = active ? view.options || [] : [];
    const text = options.some(o => o.text);
    let draft = previous?.step === view.step ? previous.draft : "";
    if (text && event?.type === "change" && event.id === "entry" && typeof event.value === "string") {
      draft = Array.from(event.value).slice(0, 72).join("");
    }

    const labels = [];
    const pieces = [];
    const controls = [];
    const label = (id,text,x,y,font_size,color="#fdf2d5") =>
      labels.push({id,text,x,y,font_size,color});
    if (active) label("phase",t(view.hint || "choose"),24,23,21);
    for (const [seat,player] of (input.players || []).entries()) {
      label("score_"+seat,short(player.name,10)+" · "+String(view.scores?.[seat] ?? 0),
        24+235*(seat%2),61+25*Math.floor(seat/2),16,PALETTE[seat]);
    }
    for (const [i,value] of (view.board || []).entries()) {
      if (i >= 12) break;
      const columns = view.wide ? 1 : 3;
      const x = view.wide ? WIDTH/2 : 84+156*(i%3);
      const y = 131+Math.floor(i/columns)*(view.wide ? 30 : 53);
      pieces.push({
        id:"board_"+i, board:"table", type:view.wide ? "wide" : "tile",
        position:{x,y}, text:short(value,view.wide ? 46 : 13),
      });
    }
    let y = view.wide ? 442 : 362;
    for (const [i,line] of (view.history || []).slice(-3).entries()) {
      label("event_"+i,short(line,42),24,y,17,"#eee1d3");
      y+=27;
    }
    if (text) controls.push({id:"entry",kind:"text",label:t("entry"),value:draft});
    for (const option of options) {
      controls.push({id:"index_"+option.index,kind:"button",label:option.label,
        disabled:Boolean(option.text && !draft.trim())});
    }
    const result = {scene:{labels,pieces,controls},local_state:{step:view.step ?? 0,draft}};
    if (event?.type === "tap") {
      const option = options.find(o => event.id === "index_"+o.index);
      if (option && (!option.text || draft.trim())) {
        result.make_move = option.text ? {index:option.index,entry:draft.trim()} : {index:option.index};
      }
    }
    return result;
  },
};
