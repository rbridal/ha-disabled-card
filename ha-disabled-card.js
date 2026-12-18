/**
 * Disabled Card — Home Assistant Lovelace wrapper
 * custom:disabled-card
 *
 * Renders any wrapped card in a read-only, dimmed, click/keyboard-disabled state.
 * Vanilla custom element, Shadow DOM, zero runtime dependencies.
 */

const CARD_VERSION = "1.0.0";
const CARD_TAG = "disabled-card";

const TRUTHY_STATES = new Set(["on", "true", "home", "open", "playing", "locked"]);

const BLOCKED_EVENTS = [
  "click",
  "mousedown",
  "mouseup",
  "pointerdown",
  "pointerup",
  "touchstart",
  "touchend",
  "contextmenu",
  "keydown",
  "keyup",
  "keypress",
  "dblclick",
];

const BADGE_POSITIONS = new Set([
  "top-right",
  "top-left",
  "bottom-right",
  "bottom-left",
]);

const DEFAULTS = {
  disabled: true,
  invert: false,
  opacity: 0.45,
  grayscale: 0,
  overlay_color: "transparent",
  badge_position: "top-right",
  condition_mode: "and",
};

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeString(value) {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value);
}

function valuesEqual(actual, expected) {
  const left = normalizeString(actual);
  const right = normalizeString(expected);
  return left === right || left.toLowerCase() === right.toLowerCase();
}

function toValueList(value) {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function isTruthyState(state) {
  if (state === undefined || state === null) {
    return false;
  }
  if (state === true) {
    return true;
  }
  return TRUTHY_STATES.has(normalizeString(state).toLowerCase());
}

function readEntityValue(hass, entityId, attribute) {
  const stateObj = hass?.states?.[entityId];
  if (!stateObj) {
    return undefined;
  }
  if (attribute) {
    return stateObj.attributes?.[attribute];
  }
  return stateObj.state;
}

function matchListedValues(actual, expected) {
  const list = toValueList(expected);
  if (!list.length) {
    return false;
  }
  if (actual === undefined || actual === null) {
    return false;
  }
  return list.some((item) => valuesEqual(actual, item));
}

function evaluateCondition(condition, hass) {
  if (typeof condition === "string") {
    return isTruthyState(readEntityValue(hass, condition));
  }

  if (!isPlainObject(condition)) {
    return false;
  }

  const groupMode = normalizeString(condition.condition || "").toLowerCase();
  if (groupMode === "or" || Array.isArray(condition.or)) {
    const list = condition.conditions || condition.or || [];
    return Array.isArray(list) && list.some((item) => evaluateCondition(item, hass));
  }
  if (groupMode === "and" || Array.isArray(condition.and)) {
    const list = condition.conditions || condition.and || [];
    return Array.isArray(list) && list.every((item) => evaluateCondition(item, hass));
  }
  if (groupMode === "not" && condition.conditions) {
    const list = Array.isArray(condition.conditions)
      ? condition.conditions
      : [condition.conditions];
    return !list.every((item) => evaluateCondition(item, hass));
  }

  if (!condition.entity) {
    return false;
  }

  const actual = readEntityValue(hass, condition.entity, condition.attribute);

  if (Object.prototype.hasOwnProperty.call(condition, "state")) {
    return matchListedValues(actual, condition.state);
  }
  if (Object.prototype.hasOwnProperty.call(condition, "state_not")) {
    if (actual === undefined || actual === null) {
      return true;
    }
    return !matchListedValues(actual, condition.state_not);
  }

  return isTruthyState(actual);
}

function evaluateConditionList(list, hass, mode) {
  if (!Array.isArray(list) || list.length === 0) {
    return false;
  }
  const useOr = normalizeString(mode).toLowerCase() === "or";
  return useOr
    ? list.some((item) => evaluateCondition(item, hass))
    : list.every((item) => evaluateCondition(item, hass));
}

function evaluateDisabled(config, hass) {
  const cfg = config || {};
  let disabled = DEFAULTS.disabled;

  if (Array.isArray(cfg.conditions) && cfg.disabled === undefined) {
    disabled = evaluateConditionList(cfg.conditions, hass, cfg.condition_mode);
  } else if (cfg.disabled === undefined || cfg.disabled === null) {
    disabled = DEFAULTS.disabled;
  } else if (typeof cfg.disabled === "boolean") {
    disabled = cfg.disabled;
  } else if (typeof cfg.disabled === "string") {
    disabled = isTruthyState(readEntityValue(hass, cfg.disabled));
  } else if (Array.isArray(cfg.disabled)) {
    disabled = evaluateConditionList(cfg.disabled, hass, cfg.condition_mode);
  } else if (isPlainObject(cfg.disabled)) {
    disabled = evaluateCondition(cfg.disabled, hass);
  } else {
    disabled = Boolean(cfg.disabled);
  }

  if (cfg.invert === true) {
    disabled = !disabled;
  }

  return disabled;
}

function clampOpacity(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return DEFAULTS.opacity;
  }
  return Math.min(1, Math.max(0, number));
}

function normalizeGrayscale(value) {
  if (value === true) {
    return 1;
  }
  if (value === false || value === undefined || value === null) {
    return 0;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return 0;
  }
  return Math.min(1, Math.max(0, number));
}

function normalizeBadgePosition(value) {
  const position = normalizeString(value || DEFAULTS.badge_position).toLowerCase();
  return BADGE_POSITIONS.has(position) ? position : DEFAULTS.badge_position;
}

function cardConfigKey(cardConfig) {
  try {
    return JSON.stringify(cardConfig);
  } catch (_err) {
    return String(cardConfig);
  }
}

const CARD_STYLES = `
  :host {
    display: block;
    height: 100%;
    position: relative;
  }

  :host([hidden]) {
    display: none !important;
  }

  .wrapper {
    position: relative;
    display: block;
    height: 100%;
    min-height: 0;
  }

  .card-container {
    display: block;
    height: 100%;
    min-height: 0;
    transition: opacity 120ms ease, filter 120ms ease;
  }

  .card-container > * {
    height: 100%;
  }

  .overlay {
    position: absolute;
    inset: 0;
    z-index: 10;
    pointer-events: auto;
    cursor: not-allowed;
    background: transparent;
    border-radius: var(--ha-card-border-radius, 12px);
  }

  .overlay[hidden] {
    display: none !important;
  }

  .badge {
    position: absolute;
    z-index: 11;
    pointer-events: none;
    max-width: calc(100% - 16px);
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
    line-height: 1.4;
    color: var(--primary-text-color, #fff);
    background: color-mix(in srgb, var(--card-background-color, #1c1c1c) 78%, transparent);
    border: 1px solid color-mix(in srgb, var(--divider-color, #888) 70%, transparent);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .badge[hidden] {
    display: none !important;
  }

  .badge.top-right { top: 8px; right: 8px; }
  .badge.top-left { top: 8px; left: 8px; }
  .badge.bottom-right { bottom: 8px; right: 8px; }
  .badge.bottom-left { bottom: 8px; left: 8px; }

  .error {
    padding: 16px;
    color: var(--error-color, #db4437);
    background: var(--card-background-color, #fff);
    border-radius: var(--ha-card-border-radius, 12px);
    border: 1px solid var(--divider-color, #e0e0e0);
  }
`;

class DisabledCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = null;
    this._hass = null;
    this._card = null;
    this._cardKey = null;
    this._editMode = false;
    this._preview = false;
    this._layout = undefined;
    this._createToken = 0;
    this._helpersPromise = null;
    this._blocking = false;
    this._onBlockEvent = (event) => this._blockEvent(event);
    this._onOverlayBlockEvent = (event) => this._blockEvent(event, true);
  }

  static getStubConfig() {
    return {
      type: "custom:disabled-card",
      disabled: true,
      card: {
        type: "entity",
        entity: "sun.sun",
      },
    };
  }

  setConfig(config) {
    if (!isPlainObject(config)) {
      throw new Error("Invalid configuration");
    }
    if (!isPlainObject(config.card)) {
      throw new Error("You need to define a card");
    }
    if (!config.card.type) {
      throw new Error("The wrapped card needs a type");
    }

    this._config = { ...config };
    this._ensureDom();
    this._createOrUpdateCard();
    this._applyDisabledState();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._card) {
      this._card.hass = hass;
    }
    this._applyDisabledState();
  }

  get hass() {
    return this._hass;
  }

  set editMode(value) {
    this._editMode = Boolean(value);
    this._forwardEditFlags();
    this._applyDisabledState();
  }

  get editMode() {
    return this._editMode;
  }

  set preview(value) {
    this._preview = Boolean(value);
    this._forwardEditFlags();
    this._applyDisabledState();
  }

  get preview() {
    return this._preview;
  }

  set layout(value) {
    this._layout = value;
    if (this._card) {
      this._card.layout = value;
    }
  }

  get layout() {
    return this._layout;
  }

  connectedCallback() {
    this._ensureDom();
    this._bindHostBlockers(true);
    if (this._config) {
      this._createOrUpdateCard();
      this._applyDisabledState();
    }
  }

  disconnectedCallback() {
    this._bindHostBlockers(false);
  }

  getCardSize() {
    if (this._card && typeof this._card.getCardSize === "function") {
      return this._card.getCardSize();
    }
    return this._card ? 3 : 1;
  }

  getGridOptions() {
    if (this._card && typeof this._card.getGridOptions === "function") {
      return this._card.getGridOptions() || {};
    }
    if (this._card && typeof this._card.getLayoutOptions === "function") {
      return this._card.getLayoutOptions() || {};
    }
    return {};
  }

  getLayoutOptions() {
    if (this._card && typeof this._card.getLayoutOptions === "function") {
      return this._card.getLayoutOptions();
    }
    return this.getGridOptions();
  }

  _ensureDom() {
    if (this._wrapper) {
      return;
    }

    const style = document.createElement("style");
    style.textContent = CARD_STYLES;

    this._wrapper = document.createElement("div");
    this._wrapper.className = "wrapper";

    this._cardContainer = document.createElement("div");
    this._cardContainer.className = "card-container";

    this._overlay = document.createElement("div");
    this._overlay.className = "overlay";
    this._overlay.hidden = true;
    this._overlay.setAttribute("aria-hidden", "true");
    this._overlay.tabIndex = -1;

    this._badge = document.createElement("div");
    this._badge.className = "badge top-right";
    this._badge.hidden = true;

    this._wrapper.append(this._cardContainer, this._overlay, this._badge);
    this.shadowRoot.append(style, this._wrapper);

    for (const type of BLOCKED_EVENTS) {
      this._overlay.addEventListener(type, this._onOverlayBlockEvent, {
        capture: true,
      });
    }
  }

  _bindHostBlockers(enable) {
    for (const type of BLOCKED_EVENTS) {
      if (enable) {
        this.addEventListener(type, this._onBlockEvent, true);
      } else {
        this.removeEventListener(type, this._onBlockEvent, true);
      }
    }
  }

  _isEditContext() {
    return this._editMode || this._preview;
  }

  _shouldDisableInteraction() {
    if (!this._config || this._isEditContext()) {
      return false;
    }
    return evaluateDisabled(this._config, this._hass);
  }

  async _createOrUpdateCard() {
    if (!this._config || !this._cardContainer) {
      return;
    }

    const nextKey = cardConfigKey(this._config.card);
    if (this._card && this._cardKey === nextKey) {
      this._forwardCardState();
      return;
    }

    const token = ++this._createToken;

    try {
      const helpers = await this._loadHelpers();
      if (token !== this._createToken) {
        return;
      }
      if (!helpers || typeof helpers.createCardElement !== "function") {
        throw new Error("Home Assistant card helpers are unavailable");
      }

      const card = helpers.createCardElement(this._config.card);
      if (token !== this._createToken) {
        return;
      }

      this._cardContainer.replaceChildren(card);
      this._card = card;
      this._cardKey = nextKey;
      this._forwardCardState();
      this._applyDisabledState();
      this.dispatchEvent(
        new CustomEvent("card-updated", { bubbles: true, composed: true })
      );
    } catch (err) {
      if (token !== this._createToken) {
        return;
      }
      this._showError(err instanceof Error ? err.message : String(err));
    }
  }

  _loadHelpers() {
    if (!this._helpersPromise) {
      if (typeof window.loadCardHelpers !== "function") {
        this._helpersPromise = Promise.reject(
          new Error("window.loadCardHelpers() is not available")
        );
      } else {
        this._helpersPromise = Promise.resolve(window.loadCardHelpers());
      }
    }
    return this._helpersPromise;
  }

  _forwardCardState() {
    if (!this._card) {
      return;
    }
    if (this._hass) {
      this._card.hass = this._hass;
    }
    this._forwardEditFlags();
    if (this._layout !== undefined) {
      this._card.layout = this._layout;
    }
  }

  _forwardEditFlags() {
    if (!this._card) {
      return;
    }
    this._card.preview = this._preview;
    this._card.editMode = this._editMode;
  }

  _applyDisabledState() {
    if (!this._wrapper || !this._config) {
      return;
    }

    const disabled = this._shouldDisableInteraction();
    this._blocking = disabled;
    this.toggleAttribute("data-disabled", disabled);

    const opacity = clampOpacity(
      this._config.opacity === undefined ? DEFAULTS.opacity : this._config.opacity
    );
    const grayscale = normalizeGrayscale(this._config.grayscale);
    const overlayColor =
      this._config.overlay_color === undefined
        ? DEFAULTS.overlay_color
        : String(this._config.overlay_color);

    if (disabled) {
      this._cardContainer.setAttribute("inert", "");
      this._cardContainer.inert = true;
      this._cardContainer.style.opacity = String(opacity);
      this._cardContainer.style.filter = grayscale > 0 ? `grayscale(${grayscale})` : "";
      this._overlay.hidden = false;
      this._overlay.style.background = overlayColor;
      this._overlay.setAttribute("aria-hidden", "false");
      this._overlay.setAttribute(
        "aria-label",
        this._config.tap_message || this._config.badge || "Disabled"
      );
    } else {
      this._cardContainer.removeAttribute("inert");
      this._cardContainer.inert = false;
      this._cardContainer.style.opacity = "";
      this._cardContainer.style.filter = "";
      this._overlay.hidden = true;
      this._overlay.style.background = "";
      this._overlay.setAttribute("aria-hidden", "true");
      this._overlay.removeAttribute("aria-label");
    }

    this._renderBadge(disabled);
  }

  _renderBadge(disabled) {
    const text = this._config?.badge;
    if (!disabled || text === undefined || text === null || text === "") {
      this._badge.hidden = true;
      this._badge.textContent = "";
      return;
    }

    const position = normalizeBadgePosition(this._config.badge_position);
    this._badge.hidden = false;
    this._badge.textContent = String(text);
    this._badge.className = `badge ${position}`;
  }

  _blockEvent(event, fromOverlay = false) {
    if (!this._blocking) {
      return;
    }
    // Host-level capture runs before overlay listeners. Let overlay events
    // continue so the overlay can block them and optionally show tap_message.
    if (
      !fromOverlay &&
      event.currentTarget === this &&
      (event.target === this._overlay || this._overlay?.contains(event.target))
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (fromOverlay) {
      this._maybeShowTapMessage(event);
    }
  }

  _maybeShowTapMessage(event) {
    if (event.type === "keydown") {
      const key = event.key;
      if (key !== "Enter" && key !== " " && key !== "Spacebar") {
        return;
      }
    } else if (event.type !== "click") {
      return;
    }
    const message = this._config?.tap_message;
    if (!message) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent("hass-notification", {
        bubbles: true,
        composed: true,
        detail: { message: String(message) },
      })
    );
  }

  _showError(message) {
    this._card = null;
    this._cardKey = null;
    const error = document.createElement("div");
    error.className = "error";
    error.textContent = `Disabled Card: ${message}`;
    this._cardContainer.replaceChildren(error);
  }
}

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, DisabledCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: "Disabled Card",
    description:
      "Wrap any Lovelace card and render it read-only, dimmed, and click/keyboard-disabled.",
    preview: true,
    documentationURL: "https://github.com/rbridal/ha-disabled-card",
  });
}

console.info(
  `%c DISABLED-CARD %c ${CARD_VERSION} `,
  "color: white; background: #455a64; font-weight: 700;",
  "color: #455a64; background: #eceff1; font-weight: 700;"
);

export {
  CARD_VERSION,
  TRUTHY_STATES,
  BLOCKED_EVENTS,
  DEFAULTS,
  evaluateCondition,
  evaluateDisabled,
  isTruthyState,
  clampOpacity,
  normalizeGrayscale,
  DisabledCard,
};
