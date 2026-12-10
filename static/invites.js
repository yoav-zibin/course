"use strict";

const leaderboard = document.getElementById("leaderboard");
const refreshButton = document.getElementById("refresh");
let report;

function render() {
  if (!report) return;
  leaderboard.replaceChildren(...report.rows.map(({name, total, direct}) =>
    el("tr", {}, el("th", {scope: "row", textContent: name}),
      ...(total === null
        ? [el("td", {colSpan: 2, textContent: I18n.t("ui.students.no_accounts", {}, "No platform account matches this person yet.")})]
        : [el("td", {textContent: total}), el("td", {textContent: direct})]))));
  document.getElementById("freshness").textContent = I18n.t("ui.invites.loaded",
    {time: formatTime(report.generated_at)}, "Loaded {time}");
}

async function refresh() {
  refreshButton.disabled = true;
  const error = document.getElementById("error");
  try {
    const response = await fetch("/admin/referrals/course");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    report = await response.json();
    render();
    error.textContent = "";
  } catch (cause) {
    error.textContent = I18n.t("ui.invites.load_failed", {message: cause.message}, "Couldn't load the invites: {message}");
  } finally {
    refreshButton.disabled = false;
  }
}

refreshButton.addEventListener("click", refresh);
document.addEventListener("i18n-changed", render);
refresh();
