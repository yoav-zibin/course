// The token store: spend your tokens on frames, name colors and profile pictures, then
// wear them. The server decides what is bought and worn; this page shows the answers.
// The catalog is public (GET /store/cosmetics); what you own and wear is yours
// (GET /users/me/store); your public profile (GET /users/{id}) shows how others see you.

"use strict";

const $ = (id) => document.getElementById(id);
let catalog = null; // every cosmetic, once loaded
let store = null; // your balance and cosmetics, or null when logged out
let profile = null; // your public profile: picture, frame and name color
let busy = false;

const SECTIONS = [
  ["frame", () => I18n.t("ui.store.kind_frame", {}, "Frames")],
  ["name_color", () => I18n.t("ui.store.kind_name_color", {}, "Name colors")],
  ["avatar", () => I18n.t("ui.store.kind_avatar", {}, "Profile pictures")],
];

async function load() {
  const account = Auth.current();
  $("store-login-note").hidden = Boolean(account);
  store = null;
  profile = null;
  try {
    catalog ??= await apiRequest("GET", "/store/cosmetics");
    if (account) {
      [store, profile] = await Promise.all([
        apiRequest("GET", "/users/me/store", { user: account }),
        apiRequest("GET", `/users/${account.id}`),
      ]);
      syncAccountPicture(account);
    }
  } catch (error) {
    toast(error.message);
  }
  render();
}

/** Buys ("POST"), wears ("PUT") or takes off ("DELETE") a cosmetic. */
async function change(method, cosmeticId) {
  const account = Auth.current();
  if (!account || busy) return;
  const path =
    method === "POST" ? `/users/me/cosmetics/${cosmeticId}` : `/users/me/equipped/${cosmeticId}`;
  busy = true;
  try {
    store = await apiRequest(method, path, { user: account });
    profile = await apiRequest("GET", `/users/${account.id}`);
    syncAccountPicture(account);
    render();
  } catch (error) {
    toast(error.message);
  } finally {
    busy = false;
  }
}

/** The account menu shows the picture others see, so it follows a worn avatar. */
function syncAccountPicture(account) {
  if (profile && Auth.setPicture?.(account.id, profile.picture_url)) {
    Auth.renderMenu($("account-menu"));
  }
}

function render() {
  const owned = new Set(store?.owned_cosmetic_ids ?? []);
  const worn = new Set(store?.equipped_cosmetic_ids ?? []);
  const cosmetics = catalog ?? [];
  $("store-balance").textContent = String(store?.token_balance ?? 0);
  renderPreview();
  $("store-items").replaceChildren(
    ...SECTIONS.map(([kind, title]) =>
      el(
        "section",
        { class: "store-section" },
        el("h2", { textContent: title() }),
        el(
          "div",
          { class: `store-grid store-grid-${kind}` },
          ...cosmetics
            .filter((item) => item.kind === kind)
            .map((item) => renderItem(item, owned.has(item.id), worn.has(item.id))),
        ),
      ),
    ),
  );
}

function renderPreview() {
  const account = Auth.current();
  const picture = profile?.picture_url ?? account?.picture_url ?? "";
  $("store-preview-avatar").replaceChildren(
    picture
      ? el("img", { src: picture, alt: "" })
      : el("span", { class: "store-avatar-empty", "aria-hidden": "true" }),
  );
  $("store-preview-avatar").dataset.frame = profile?.frame ?? "";
  const name = $("store-preview-name");
  name.textContent = profile?.display_name ?? account?.display_name ?? "";
  name.style.color = profile?.name_color ?? "";
}

function renderSample(item) {
  if (item.kind === "frame") {
    return el("span", { class: "store-frame-sample", "data-frame": item.id, "aria-hidden": "true" });
  }
  if (item.kind === "name_color") {
    return el("span", {
      class: "store-name-sample",
      style: `color: ${item.color}`,
      textContent: I18n.t("ui.store.name_sample", {}, "Aa"),
    });
  }
  return el("img", { class: "store-picture", src: item.picture, alt: item.name, loading: "lazy" });
}

function renderItem(item, isOwned, isWorn) {
  let action;
  if (!isOwned) {
    action = el("button", {
      type: "button",
      class: "primary",
      disabled: !store,
      textContent: I18n.t("ui.store.buy_price", { price: item.price }, `Buy · ${item.price} tokens`),
      onclick: () => change("POST", item.id),
    });
  } else if (isWorn) {
    action = el("button", {
      type: "button",
      textContent: I18n.t("ui.store.take_off", {}, "Take off"),
      onclick: () => change("DELETE", item.id),
    });
  } else {
    action = el("button", {
      type: "button",
      class: "primary",
      textContent: I18n.t("ui.store.wear", {}, "Wear"),
      onclick: () => change("PUT", item.id),
    });
  }
  const status = isWorn
    ? I18n.t("ui.store.worn", {}, "Wearing")
    : isOwned
      ? I18n.t("ui.store.owned", {}, "Owned")
      : (store?.token_balance ?? 0) >= item.price
        ? ""
        : I18n.t("ui.store.not_enough", {}, "Not enough tokens yet");
  return el(
    "article",
    { class: `store-item${isOwned ? " is-owned" : ""}${isWorn ? " is-worn" : ""}` },
    renderSample(item),
    el("h3", { textContent: item.name }),
    el("p", { class: "store-item-status muted", textContent: status }),
    action,
  );
}

function renderAccountMenu() {
  Auth.renderMenu($("account-menu"));
}

document.addEventListener("auth-changed", () => {
  renderAccountMenu();
  load();
});
document.addEventListener("i18n-changed", render);
renderAccountMenu();
load();
