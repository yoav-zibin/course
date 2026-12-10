// Ratings page: games' 👍 / 👎 votes from /admin/game-votes, lowest share of 👍 first
// (games with at least 5 votes). Each row opens the game's latest 👎 comments.

"use strict";

const $ = (id) => document.getElementById(id);
const t = (key, params, fallback) => I18n.t(key, params || {}, fallback);

/** The latest 👎 comments of one game, newest first, under its row. */
async function toggleComments(row, game, button) {
  const open = row.nextElementSibling?.classList.contains("comments");
  if (open) {
    row.nextElementSibling.remove();
    button.textContent = t("ui.admin.show_comments", {}, "👎 comments");
    button.setAttribute("aria-expanded", "false");
    return;
  }
  button.disabled = true;
  try {
    const response = await fetch(`/admin/game-votes/${encodeURIComponent(game.game_id)}/comments`);
    if (!response.ok) throw new Error(`GET comments: ${response.status}`);
    const { comments } = await response.json();
    const cell = el("td", { colSpan: 5 }, comments.length
      ? comments.map((c) => el("div", { class: "comment" },
          el("div", { class: "who" }, `${formatTime(c.at)} · ${c.player_name || c.user_id}`),
          el("div", { class: "text", textContent: c.comment })))
      : el("p", { class: "muted", textContent: t("ui.admin.no_comments", {}, "No 👎 comments yet.") }));
    row.after(el("tr", { class: "comments" }, cell));
    button.textContent = t("ui.admin.hide_comments", {}, "Hide comments");
    button.setAttribute("aria-expanded", "true");
  } catch (error) {
    $("error").textContent = t("ui.admin.ratings_load_failed", { message: error.message }, "Couldn't load the ratings: {message}");
  } finally {
    button.disabled = false;
  }
}

function render(data) {
  $("hint").textContent = t("ui.admin.ratings_hint", { min: data.min_ratings }, "Lowest share of 👍 first · games with at least {min} ratings");
  if (!data.games.length) {
    $("ratings").replaceChildren(el("p", { class: "muted", textContent: t("ui.admin.no_ratings", { min: data.min_ratings }, "No game has {min} ratings yet.") }));
    return;
  }
  const rows = data.games.map((game) => {
    const button = el("button", { type: "button", class: "toggle", "aria-expanded": "false",
      textContent: t("ui.admin.show_comments", {}, "👎 comments") });
    const row = el("tr", { "data-game-id": game.game_id },
      el("td", {}, el("a", { href: `/game/${encodeURIComponent(game.game_id)}`, target: "_blank", rel: "noopener", textContent: game.name }),
        el("span", { class: "id", textContent: game.game_id })),
      el("td", { class: "num" }, `${game.percent_up}%`, el("span", { class: "bar", "aria-hidden": "true" },
        el("span", { style: `width:${game.percent_up}%` }))),
      el("td", { class: "num", textContent: `👍 ${game.up} · 👎 ${game.down}` }),
      el("td", { class: "num", "data-label": t("ui.admin.col_ratings", {}, "Ratings").toLowerCase(), textContent: String(game.ratings) }),
      el("td", {}, button));
    button.addEventListener("click", () => toggleComments(row, game, button));
    return row;
  });
  $("ratings").replaceChildren(el("table", {},
    el("thead", {}, el("tr", {},
      el("th", { textContent: t("ui.admin.col_game", {}, "Game") }),
      el("th", { class: "num", textContent: "% 👍" }),
      el("th", { class: "num", textContent: "👍 · 👎" }),
      el("th", { class: "num", textContent: t("ui.admin.col_ratings", {}, "Ratings") }),
      el("th", {}))),
    el("tbody", {}, rows)));
}

async function refresh() {
  try {
    const response = await fetch("/admin/game-votes");
    if (!response.ok) throw new Error(`GET /admin/game-votes: ${response.status}`);
    render(await response.json());
    $("error").textContent = "";
    $("freshness").textContent = t("ui.admin.loaded", { time: formatTime(new Date().toISOString()) }, "Loaded {time}");
  } catch (error) {
    $("error").textContent = t("ui.admin.ratings_load_failed", { message: error.message }, "Couldn't load the ratings: {message}");
  }
}

$("refresh").addEventListener("click", refresh);
refresh();
