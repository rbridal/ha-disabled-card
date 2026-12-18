/**
 * Disabled Card — Home Assistant Lovelace wrapper
 * custom:disabled-card
 *
 * Renders any wrapped card in a read-only, dimmed, click/keyboard-disabled state.
 * Vanilla custom element, Shadow DOM, zero runtime dependencies.
 *
 * The lock flag is `locked`, not `disabled`. Home Assistant reserves top-level
 * `disabled` on every LovelaceCardConfig and hides the card when it is truthy.
 */

const CARD_VERSION = "0.3.0";
const CARD_TAG = "disabled-card";
const EDITOR_TAG = "disabled-card-editor";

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

const CURSOR_VALUES = new Set(["default", "not-allowed"]);

const DEFAULTS = {
  locked: true,
  invert: false,
  opacity: 0.45,
  grayscale: 0,
  overlay_color: "transparent",
  badge_position: "top-right",
  cursor: "default",
  condition_mode: "and",
};

const LEGACY_DISABLED_WARNING =
  "disabled-card: Home Assistant reserves the top-level `disabled` key on every Lovelace card and hides the card when it is set. Use `locked` instead of `disabled`.";

const CONDITIONAL_STUB = {
  type: "conditional",
  conditions: [],
  card: { type: "entities", entities: [] },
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

function warnLegacyDisabled(config) {
  if (config && Object.prototype.hasOwnProperty.call(config, "disabled")) {
    console.warn(LEGACY_DISABLED_WARNING);
  }
}

function evaluateLocked(config, hass) {
  const cfg = config || {};
  let locked = DEFAULTS.locked;

  if (Array.isArray(cfg.conditions) && (cfg.locked === undefined || cfg.locked === null)) {
    locked = evaluateConditionList(cfg.conditions, hass, cfg.condition_mode);
  } else if (cfg.locked === undefined || cfg.locked === null) {
    locked = DEFAULTS.locked;
  } else if (typeof cfg.locked === "boolean") {
    locked = cfg.locked;
  } else if (typeof cfg.locked === "string") {
    locked = isTruthyState(readEntityValue(hass, cfg.locked));
  } else if (Array.isArray(cfg.locked)) {
    locked = evaluateConditionList(cfg.locked, hass, cfg.condition_mode);
  } else if (isPlainObject(cfg.locked)) {
    locked = evaluateCondition(cfg.locked, hass);
  } else {
    locked = Boolean(cfg.locked);
  }

  if (cfg.invert === true) {
    locked = !locked;
  }

  return locked;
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

function normalizeCursor(value) {
  const cursor = normalizeString(value || DEFAULTS.cursor).toLowerCase();
  return CURSOR_VALUES.has(cursor) ? cursor : DEFAULTS.cursor;
}

function cardConfigKey(cardConfig) {
  try {
    return JSON.stringify(cardConfig);
  } catch (_err) {
    return String(cardConfig);
  }
}

function isAdvancedLockConfig(config) {
  if (!config) {
    return false;
  }
  if (Array.isArray(config.conditions) && (config.locked === undefined || config.locked === null)) {
    return true;
  }
  if (Array.isArray(config.locked)) {
    return true;
  }
  if (isPlainObject(config.locked)) {
    const group = normalizeString(config.locked.condition || "").toLowerCase();
    if (group === "and" || group === "or" || group === "not") {
      return true;
    }
    if (Array.isArray(config.locked.conditions) || Array.isArray(config.locked.and) || Array.isArray(config.locked.or)) {
      return true;
    }
  }
  return false;
}

function getLockMode(config) {
  if (isAdvancedLockConfig(config)) {
    return "advanced";
  }
  const locked = config?.locked;
  if (locked === false) {
    return "unlocked";
  }
  if (typeof locked === "string") {
    return "entity";
  }
  if (isPlainObject(locked) && locked.entity) {
    return "entity";
  }
  return "always";
}

function readEntityLock(config) {
  const locked = config?.locked;
  if (typeof locked === "string") {
    return { entity: locked, state: "", state_not: "" };
  }
  if (isPlainObject(locked)) {
    return {
      entity: normalizeString(locked.entity),
      state: locked.state === undefined || locked.state === null ? "" : String(locked.state),
      state_not:
        locked.state_not === undefined || locked.state_not === null
          ? ""
          : String(locked.state_not),
    };
  }
  return { entity: "", state: "", state_not: "" };
}

function omitEmpty(config, key) {
  if (config[key] === undefined || config[key] === null || config[key] === "") {
    delete config[key];
  }
}

function stripLegacyDisabled(config) {
  const next = { ...(config || {}) };
  delete next.disabled;
  return next;
}

function fireConfigChanged(element, config) {
  element.dispatchEvent(
    new CustomEvent("config-changed", {
      detail: { config },
      bubbles: true,
      composed: true,
    })
  );
}

async function loadCardHelpersSafe() {
  if (typeof window.loadCardHelpers !== "function") {
    return null;
  }
  try {
    return await window.loadCardHelpers();
  } catch (_err) {
    return null;
  }
}

async function ensureHaCardEditorLoaded() {
  if (customElements.get("hui-card-element-editor") && customElements.get("hui-card-picker")) {
    return true;
  }

  const helpers = await loadCardHelpersSafe();

  if (!customElements.get("hui-card-element-editor")) {
    try {
      const ConditionalCard = customElements.get("hui-conditional-card");
      if (ConditionalCard && typeof ConditionalCard.getConfigElement === "function") {
        await ConditionalCard.getConfigElement();
      }
    } catch (_err) {
      // Fall through to helper-based loading.
    }
  }

  if (!customElements.get("hui-card-element-editor") && helpers?.createCardElement) {
    try {
      const card = helpers.createCardElement(CONDITIONAL_STUB);
      const ctor = card?.constructor;
      if (ctor && typeof ctor.getConfigElement === "function") {
        await ctor.getConfigElement();
      }
    } catch (_err) {
      // Editor may still register asynchronously.
    }
  }

  if (!customElements.get("hui-card-picker") && helpers?.createCardElement) {
    try {
      const card = helpers.createCardElement(CONDITIONAL_STUB);
      const ctor = card?.constructor;
      if (ctor && typeof ctor.getConfigElement === "function") {
        await ctor.getConfigElement();
      }
    } catch (_err) {
      // Picker is optional; the nested editor is the important piece.
    }
  }

  try {
    await Promise.race([
      customElements.whenDefined("hui-card-element-editor"),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch (_err) {
    // Ignore timeout/abort; caller handles a missing editor.
  }

  return Boolean(customElements.get("hui-card-element-editor"));
}

async function ensureEntityPickerLoaded() {
  if (customElements.get("ha-entity-picker")) {
    return true;
  }
  await loadCardHelpersSafe();
  if (customElements.get("ha-entity-picker")) {
    return true;
  }
  customElements.whenDefined("ha-entity-picker").catch(() => {});
  return Boolean(customElements.get("ha-entity-picker"));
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
    cursor: default;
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

const EDITOR_STYLES = `
  :host {
    display: block;
    color: var(--primary-text-color, #212121);
    font-family: var(--paper-font-body1_-_font-family, inherit);
  }

  .editor {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px;
    border: 1px solid var(--divider-color, #e0e0e0);
    border-radius: var(--ha-card-border-radius, 12px);
    background: var(--card-background-color, var(--ha-card-background, #fff));
  }

  .section h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
    color: var(--primary-text-color, #212121);
  }

  .row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .row.inline {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  label,
  .label {
    font-size: 13px;
    color: var(--secondary-text-color, #727272);
  }

  input[type="text"],
  input[type="number"],
  select {
    width: 100%;
    box-sizing: border-box;
    min-height: 40px;
    padding: 8px 10px;
    border: 1px solid var(--divider-color, #e0e0e0);
    border-radius: 8px;
    background: var(--card-background-color, #fff);
    color: var(--primary-text-color, #212121);
    font: inherit;
  }

  input[type="range"] {
    width: 100%;
  }

  .range-value {
    font-variant-numeric: tabular-nums;
    color: var(--primary-text-color, #212121);
  }

  .note {
    margin: 0;
    padding: 8px 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
    color: var(--primary-text-color, #212121);
    font-size: 13px;
    line-height: 1.4;
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  button {
    appearance: none;
    border: 1px solid var(--divider-color, #e0e0e0);
    background: var(--secondary-background-color, #f5f5f5);
    color: var(--primary-text-color, #212121);
    border-radius: 8px;
    padding: 6px 10px;
    font: inherit;
    cursor: pointer;
  }

  button:hover {
    border-color: var(--primary-color, #03a9f4);
  }

  .card-editor-host,
  .card-picker-host {
    min-height: 48px;
  }

  .fallback {
    margin: 0;
    color: var(--secondary-text-color, #727272);
    font-size: 13px;
  }

  [hidden] {
    display: none !important;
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

  static async getConfigElement() {
    await ensureHaCardEditorLoaded();
    return document.createElement(EDITOR_TAG);
  }

  static getStubConfig() {
    return {
      locked: true,
      opacity: 0.45,
      card: {
        type: "markdown",
        content: "Select a card to wrap",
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

    warnLegacyDisabled(config);
    this._config = { ...config };
    this._ensureDom();
    this._createOrUpdateCard();
    this._applyLockedState();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._card) {
      this._card.hass = hass;
    }
    this._applyLockedState();
  }

  get hass() {
    return this._hass;
  }

  set editMode(value) {
    this._editMode = Boolean(value);
    this._forwardEditFlags();
    this._applyLockedState();
  }

  get editMode() {
    return this._editMode;
  }

  set preview(value) {
    this._preview = Boolean(value);
    this._forwardEditFlags();
    this._applyLockedState();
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
      this._applyLockedState();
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

  _shouldLockInteraction() {
    if (!this._config || this._isEditContext()) {
      return false;
    }
    return evaluateLocked(this._config, this._hass);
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
      this._applyLockedState();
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

  _applyLockedState() {
    if (!this._wrapper || !this._config) {
      return;
    }

    const locked = this._shouldLockInteraction();
    this._blocking = locked;
    this.toggleAttribute("data-locked", locked);

    const opacity = clampOpacity(
      this._config.opacity === undefined ? DEFAULTS.opacity : this._config.opacity
    );
    const grayscale = normalizeGrayscale(this._config.grayscale);
    const overlayColor =
      this._config.overlay_color === undefined
        ? DEFAULTS.overlay_color
        : String(this._config.overlay_color);
    const cursor = normalizeCursor(this._config.cursor);

    if (locked) {
      this._cardContainer.setAttribute("inert", "");
      this._cardContainer.inert = true;
      this._cardContainer.style.opacity = String(opacity);
      this._cardContainer.style.filter = grayscale > 0 ? `grayscale(${grayscale})` : "";
      this._overlay.hidden = false;
      this._overlay.style.background = overlayColor;
      this._overlay.style.cursor = cursor;
      this._overlay.setAttribute("aria-hidden", "false");
      this._overlay.setAttribute(
        "aria-label",
        this._config.tap_message || this._config.badge || "Locked"
      );
    } else {
      this._cardContainer.removeAttribute("inert");
      this._cardContainer.inert = false;
      this._cardContainer.style.opacity = "";
      this._cardContainer.style.filter = "";
      this._overlay.hidden = true;
      this._overlay.style.background = "";
      this._overlay.style.cursor = "";
      this._overlay.setAttribute("aria-hidden", "true");
      this._overlay.removeAttribute("aria-label");
    }

    this._renderBadge(locked);
  }

  _renderBadge(locked) {
    const text = this._config?.badge;
    if (!locked || text === undefined || text === null || text === "") {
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

class DisabledCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = null;
    this._hass = null;
    this._lovelace = null;
    this._cardEditor = null;
    this._cardPicker = null;
    this._entityPicker = null;
    this._pickingCard = false;
    this._codeEditor = false;
    this._loadToken = 0;
    this._onInnerCardChanged = (event) => this._handleInnerCardChanged(event);
    this._onCardPicked = (event) => this._handleCardPicked(event);
  }

  setConfig(config) {
    if (!isPlainObject(config)) {
      throw new Error("Invalid configuration");
    }
    warnLegacyDisabled(config);
    this._config = stripLegacyDisabled(config);
    this._ensureDom();
    this._syncControls();
    this._syncCardEditor();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._entityPicker) {
      this._entityPicker.hass = hass;
    }
    if (this._cardEditor) {
      this._cardEditor.hass = hass;
    }
    if (this._cardPicker) {
      this._cardPicker.hass = hass;
    }
  }

  get hass() {
    return this._hass;
  }

  set lovelace(lovelace) {
    this._lovelace = lovelace;
    if (this._cardEditor) {
      this._cardEditor.lovelace = lovelace;
    }
    if (this._cardPicker) {
      this._cardPicker.lovelace = lovelace;
    }
  }

  get lovelace() {
    return this._lovelace;
  }

  connectedCallback() {
    this._ensureDom();
    if (this._config) {
      this._syncControls();
      this._syncCardEditor();
    }
  }

  _ensureDom() {
    if (this._root) {
      return;
    }

    const style = document.createElement("style");
    style.textContent = EDITOR_STYLES;

    this._root = document.createElement("div");
    this._root.className = "editor";
    this._root.innerHTML = `
      <section class="section" data-section="lock">
        <h3>Lock</h3>
        <div class="row">
          <label for="lock-mode">Lock mode</label>
          <select id="lock-mode" data-field="lock-mode">
            <option value="always">Always locked</option>
            <option value="unlocked">Unlocked</option>
            <option value="entity">Entity</option>
            <option value="advanced">Advanced (YAML)</option>
          </select>
        </div>
        <p class="note" data-role="advanced-note" hidden>
          This card uses advanced <code>conditions</code> or a condition list.
          Those stay unchanged here; edit complex conditions in YAML.
        </p>
        <div class="entity-fields" data-role="entity-fields" hidden>
          <div class="row">
            <span class="label">Entity</span>
            <div data-role="entity-picker"></div>
          </div>
          <div class="row">
            <label for="lock-state">State</label>
            <input id="lock-state" data-field="state" type="text" placeholder="Optional, e.g. on" />
          </div>
          <div class="row">
            <label for="lock-state-not">State not</label>
            <input id="lock-state-not" data-field="state_not" type="text" placeholder="Optional, e.g. off" />
          </div>
        </div>
        <div class="row inline">
          <label for="lock-invert">Invert</label>
          <input id="lock-invert" data-field="invert" type="checkbox" />
        </div>
      </section>

      <section class="section" data-section="appearance">
        <h3>Appearance</h3>
        <div class="row">
          <label for="opacity">Opacity <span class="range-value" data-role="opacity-value">0.45</span></label>
          <input id="opacity" data-field="opacity" type="range" min="0" max="1" step="0.05" />
        </div>
        <div class="row">
          <label for="grayscale">Grayscale <span class="range-value" data-role="grayscale-value">0</span></label>
          <input id="grayscale" data-field="grayscale" type="range" min="0" max="1" step="0.05" />
        </div>
        <div class="row">
          <label for="badge">Badge</label>
          <input id="badge" data-field="badge" type="text" placeholder="Optional label" />
        </div>
        <div class="row">
          <label for="badge-position">Badge position</label>
          <select id="badge-position" data-field="badge_position">
            <option value="top-right">Top right</option>
            <option value="top-left">Top left</option>
            <option value="bottom-right">Bottom right</option>
            <option value="bottom-left">Bottom left</option>
          </select>
        </div>
        <div class="row">
          <label for="tap-message">Tap message</label>
          <input id="tap-message" data-field="tap_message" type="text" placeholder="Optional toast when tapped while locked" />
        </div>
        <div class="row">
          <label for="cursor">Cursor</label>
          <select id="cursor" data-field="cursor">
            <option value="default">Default (arrow)</option>
            <option value="not-allowed">Not allowed</option>
          </select>
        </div>
      </section>

      <section class="section" data-section="card">
        <div class="header">
          <h3>Wrapped card</h3>
          <div class="actions">
            <button type="button" data-action="toggle-code">Show code editor</button>
            <button type="button" data-action="change-card">Change card</button>
          </div>
        </div>
        <div class="card-editor-host" data-role="card-editor"></div>
        <div class="card-picker-host" data-role="card-picker" hidden></div>
        <p class="fallback" data-role="card-editor-fallback" hidden>
          The wrapped card editor is still loading. You can also edit the card in YAML.
        </p>
      </section>
    `;

    this.shadowRoot.append(style, this._root);
    this._bindControls();
  }

  _bindControls() {
    this._root.querySelector("[data-field='lock-mode']").addEventListener("change", (event) => {
      this._updateLockMode(event.target.value);
    });
    this._root.querySelector("[data-field='state']").addEventListener("change", () => {
      this._updateEntityLock();
    });
    this._root.querySelector("[data-field='state_not']").addEventListener("change", () => {
      this._updateEntityLock();
    });
    this._root.querySelector("[data-field='invert']").addEventListener("change", (event) => {
      this._patchConfig({ invert: event.target.checked ? true : undefined });
    });
    this._root.querySelector("[data-field='opacity']").addEventListener("input", (event) => {
      const value = clampOpacity(event.target.value);
      this._root.querySelector("[data-role='opacity-value']").textContent = String(value);
      this._patchConfig({ opacity: value });
    });
    this._root.querySelector("[data-field='grayscale']").addEventListener("input", (event) => {
      const value = normalizeGrayscale(event.target.value);
      this._root.querySelector("[data-role='grayscale-value']").textContent = String(value);
      this._patchConfig({ grayscale: value });
    });
    this._root.querySelector("[data-field='badge']").addEventListener("change", (event) => {
      this._patchConfig({ badge: event.target.value || undefined });
    });
    this._root.querySelector("[data-field='badge_position']").addEventListener("change", (event) => {
      this._patchConfig({ badge_position: event.target.value });
    });
    this._root.querySelector("[data-field='tap_message']").addEventListener("change", (event) => {
      this._patchConfig({ tap_message: event.target.value || undefined });
    });
    this._root.querySelector("[data-field='cursor']").addEventListener("change", (event) => {
      const cursor = normalizeCursor(event.target.value);
      this._patchConfig({ cursor: cursor === DEFAULTS.cursor ? undefined : cursor });
    });
    this._root.querySelector("[data-action='toggle-code']").addEventListener("click", () => {
      this._toggleCodeEditor();
    });
    this._root.querySelector("[data-action='change-card']").addEventListener("click", () => {
      this._pickingCard = !this._pickingCard;
      this._syncCardEditor();
    });
  }

  _field(name) {
    return this._root.querySelector(`[data-field='${name}']`);
  }

  _syncControls() {
    if (!this._root || !this._config) {
      return;
    }

    const mode = getLockMode(this._config);
    const modeSelect = this._field("lock-mode");
    modeSelect.value = mode;
    modeSelect.querySelector("option[value='advanced']").hidden = mode !== "advanced";

    const advanced = mode === "advanced";
    this._root.querySelector("[data-role='advanced-note']").hidden = !advanced;
    this._root.querySelector("[data-role='entity-fields']").hidden = mode !== "entity";

    this._field("invert").checked = this._config.invert === true;

    const opacity = clampOpacity(
      this._config.opacity === undefined ? DEFAULTS.opacity : this._config.opacity
    );
    this._field("opacity").value = String(opacity);
    this._root.querySelector("[data-role='opacity-value']").textContent = String(opacity);

    const grayscale = normalizeGrayscale(this._config.grayscale);
    this._field("grayscale").value = String(grayscale);
    this._root.querySelector("[data-role='grayscale-value']").textContent = String(grayscale);

    this._field("badge").value = this._config.badge ? String(this._config.badge) : "";
    this._field("badge_position").value = normalizeBadgePosition(this._config.badge_position);
    this._field("tap_message").value = this._config.tap_message
      ? String(this._config.tap_message)
      : "";
    this._field("cursor").value = normalizeCursor(this._config.cursor);

    if (mode === "entity") {
      const entityLock = readEntityLock(this._config);
      this._field("state").value = entityLock.state;
      this._field("state_not").value = entityLock.state_not;
      this._ensureEntityPicker(entityLock.entity);
    }
  }

  async _ensureEntityPicker(entityId) {
    const host = this._root.querySelector("[data-role='entity-picker']");
    const token = ++this._loadToken;
    if (!host) {
      return;
    }

    if (!customElements.get("ha-entity-picker")) {
      this._mountEntityFallback(host, entityId);
    }

    await ensureEntityPickerLoaded();
    if (token !== this._loadToken || !host) {
      return;
    }

    if (customElements.get("ha-entity-picker")) {
      if (!this._entityPicker || this._entityPicker.tagName !== "HA-ENTITY-PICKER") {
        host.replaceChildren();
        const picker = document.createElement("ha-entity-picker");
        picker.allowCustomEntity = true;
        picker.addEventListener("value-changed", (event) => {
          event.stopPropagation();
          this._setEntityId(event.detail?.value || "");
        });
        host.append(picker);
        this._entityPicker = picker;
      }
      this._entityPicker.hass = this._hass;
      this._entityPicker.value = entityId || "";
      return;
    }

    this._mountEntityFallback(host, entityId);
  }

  _mountEntityFallback(host, entityId) {
    if (!this._entityPicker || this._entityPicker.tagName !== "INPUT") {
      host.replaceChildren();
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = "entity.id";
      input.setAttribute("data-field", "entity");
      input.addEventListener("change", () => {
        this._setEntityId(input.value.trim());
      });
      host.append(input);
      this._entityPicker = input;
    }
    this._entityPicker.value = entityId || "";
  }

  _updateLockMode(mode) {
    if (!this._config) {
      return;
    }
    if (mode === "advanced") {
      this._syncControls();
      return;
    }

    const next = stripLegacyDisabled(this._config);
    delete next.conditions;

    if (mode === "always") {
      next.locked = true;
    } else if (mode === "unlocked") {
      next.locked = false;
    } else if (mode === "entity") {
      const current = readEntityLock(this._config);
      next.locked = current.entity || "";
    }

    this._commitConfig(next);
  }

  _setEntityId(entityId) {
    if (!this._config || getLockMode(this._config) === "advanced") {
      return;
    }
    const current = readEntityLock(this._config);
    this._writeEntityLock({ ...current, entity: entityId });
  }

  _updateEntityLock() {
    if (!this._config || getLockMode(this._config) === "advanced") {
      return;
    }
    const current = readEntityLock(this._config);
    this._writeEntityLock({
      ...current,
      state: this._field("state").value.trim(),
      state_not: this._field("state_not").value.trim(),
    });
  }

  _writeEntityLock({ entity, state, state_not }) {
    const next = stripLegacyDisabled(this._config);
    delete next.conditions;
    if (state || state_not) {
      const locked = { entity };
      if (state) {
        locked.state = state;
      }
      if (state_not) {
        locked.state_not = state_not;
      }
      next.locked = locked;
    } else {
      next.locked = entity;
    }
    this._commitConfig(next);
  }

  _patchConfig(patch) {
    if (!this._config) {
      return;
    }
    const next = stripLegacyDisabled({ ...this._config, ...patch });
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) {
        delete next[key];
      }
    }
    omitEmpty(next, "badge");
    omitEmpty(next, "tap_message");
    if (next.invert !== true) {
      delete next.invert;
    }
    if (normalizeCursor(next.cursor) === DEFAULTS.cursor) {
      delete next.cursor;
    }
    this._commitConfig(next);
  }

  _commitConfig(config) {
    const next = stripLegacyDisabled(config);
    this._config = next;
    this._syncControls();
    fireConfigChanged(this, next);
  }

  async _syncCardEditor() {
    if (!this._root || !this._config) {
      return;
    }

    const editorHost = this._root.querySelector("[data-role='card-editor']");
    const pickerHost = this._root.querySelector("[data-role='card-picker']");
    const fallback = this._root.querySelector("[data-role='card-editor-fallback']");
    const changeButton = this._root.querySelector("[data-action='change-card']");
    const codeButton = this._root.querySelector("[data-action='toggle-code']");
    const hasCard = isPlainObject(this._config.card) && this._config.card.type;
    const showPicker = this._pickingCard || !hasCard;

    changeButton.textContent = this._pickingCard ? "Cancel" : "Change card";
    codeButton.hidden = showPicker;
    codeButton.textContent = this._codeEditor ? "Show visual editor" : "Show code editor";

    editorHost.hidden = showPicker;
    pickerHost.hidden = !showPicker;

    await ensureHaCardEditorLoaded();

    if (showPicker) {
      this._mountCardPicker(pickerHost, fallback);
      return;
    }

    this._mountCardElementEditor(editorHost, fallback);
  }

  _mountCardElementEditor(host, fallback) {
    if (!customElements.get("hui-card-element-editor")) {
      fallback.hidden = false;
      host.replaceChildren();
      this._cardEditor = null;
      return;
    }

    fallback.hidden = true;
    if (!this._cardEditor || this._cardEditor.parentNode !== host) {
      host.replaceChildren();
      const editor = document.createElement("hui-card-element-editor");
      editor.addEventListener("config-changed", this._onInnerCardChanged);
      host.append(editor);
      this._cardEditor = editor;
    }

    this._cardEditor.hass = this._hass;
    this._cardEditor.lovelace = this._lovelace;
    this._cardEditor.value = this._config.card;
    if (this._codeEditor && this._cardEditor.GUImode !== false) {
      this._cardEditor.GUImode = false;
    }
  }

  _mountCardPicker(host, fallback) {
    if (!customElements.get("hui-card-picker")) {
      fallback.hidden = false;
      fallback.textContent =
        "The card picker is still loading. You can also choose the wrapped card in YAML.";
      host.replaceChildren();
      this._cardPicker = null;
      return;
    }

    fallback.hidden = true;
    if (!this._cardPicker || this._cardPicker.parentNode !== host) {
      host.replaceChildren();
      const picker = document.createElement("hui-card-picker");
      picker.addEventListener("config-changed", this._onCardPicked);
      host.append(picker);
      this._cardPicker = picker;
    }
    this._cardPicker.hass = this._hass;
    this._cardPicker.lovelace = this._lovelace;
  }

  _handleInnerCardChanged(event) {
    event.stopPropagation();
    if (!this._config) {
      return;
    }
    const card = event.detail?.config;
    if (!card) {
      return;
    }
    const next = stripLegacyDisabled({ ...this._config, card });
    this._config = next;
    fireConfigChanged(this, next);
  }

  _handleCardPicked(event) {
    event.stopPropagation();
    if (!this._config) {
      return;
    }
    const card = event.detail?.config;
    if (!card) {
      return;
    }
    this._pickingCard = false;
    const next = stripLegacyDisabled({ ...this._config, card });
    this._commitConfig(next);
    this._syncCardEditor();
  }

  _toggleCodeEditor() {
    this._codeEditor = !this._codeEditor;
    if (this._cardEditor && typeof this._cardEditor.toggleMode === "function") {
      this._cardEditor.toggleMode();
    } else if (this._cardEditor) {
      this._cardEditor.GUImode = !this._codeEditor;
    }
    const codeButton = this._root.querySelector("[data-action='toggle-code']");
    codeButton.textContent = this._codeEditor ? "Show visual editor" : "Show code editor";
  }
}

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, DisabledCard);
}

if (!customElements.get(EDITOR_TAG)) {
  customElements.define(EDITOR_TAG, DisabledCardEditor);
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
  LEGACY_DISABLED_WARNING,
  evaluateCondition,
  evaluateLocked,
  isTruthyState,
  clampOpacity,
  normalizeGrayscale,
  normalizeCursor,
  isAdvancedLockConfig,
  getLockMode,
  ensureHaCardEditorLoaded,
  DisabledCard,
  DisabledCardEditor,
};
