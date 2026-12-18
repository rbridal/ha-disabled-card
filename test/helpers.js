export function createHass(states = {}) {
  const mapped = {};
  for (const [entityId, value] of Object.entries(states)) {
    if (value && typeof value === "object" && "state" in value) {
      mapped[entityId] = {
        entity_id: entityId,
        attributes: {},
        ...value,
      };
    } else {
      mapped[entityId] = {
        entity_id: entityId,
        state: String(value),
        attributes: {},
      };
    }
  }
  return { states: mapped };
}

export function installCardHelpers(options = {}) {
  const created = [];
  window.loadCardHelpers = async () => ({
    createCardElement: (config) => {
      const el = document.createElement("div");
      el.className = "mock-inner-card";
      el._config = config;
      el.hass = undefined;
      el.preview = false;
      el.editMode = false;
      el.clicks = 0;
      el.setConfig = (next) => {
        el._config = next;
      };
      el.setConfig(config);
      el.addEventListener("click", () => {
        el.clicks += 1;
      });
      if (options.cardSize !== null) {
        el.getCardSize = () => options.cardSize ?? 4;
      }
      if (options.gridOptions !== null) {
        el.getGridOptions = () =>
          options.gridOptions ?? { columns: 6, rows: 2, min_rows: 2 };
      }
      created.push(el);
      return el;
    },
  });
  return created;
}

export async function mountCard(config, hass) {
  const el = document.createElement("disabled-card");
  document.body.append(el);
  el.setConfig(config);
  if (hass) {
    el.hass = hass;
  }
  await waitForInnerCard(el);
  return el;
}

export async function waitForInnerCard(el, attempts = 30) {
  for (let i = 0; i < attempts; i += 1) {
    const inner = el.shadowRoot?.querySelector(".mock-inner-card, .error");
    if (inner) {
      return inner;
    }
    await Promise.resolve();
  }
  throw new Error("Inner card did not render");
}

export function shadow(el, selector) {
  return el.shadowRoot.querySelector(selector);
}

export function installHaEditorElements() {
  if (!customElements.get("hui-card-element-editor")) {
    customElements.define(
      "hui-card-element-editor",
      class HuiCardElementEditor extends HTMLElement {
        constructor() {
          super();
          this._hass = undefined;
          this._lovelace = undefined;
          this._value = undefined;
          this.GUImode = true;
        }

        set hass(hass) {
          this._hass = hass;
        }

        get hass() {
          return this._hass;
        }

        set lovelace(lovelace) {
          this._lovelace = lovelace;
        }

        get lovelace() {
          return this._lovelace;
        }

        set value(value) {
          this._value = value;
        }

        get value() {
          return this._value;
        }

        toggleMode() {
          this.GUImode = !this.GUImode;
        }

        emitConfigChanged(config) {
          this.dispatchEvent(
            new CustomEvent("config-changed", {
              detail: { config },
              bubbles: true,
              composed: true,
            })
          );
        }
      }
    );
  }

  if (!customElements.get("hui-card-picker")) {
    customElements.define(
      "hui-card-picker",
      class HuiCardPicker extends HTMLElement {
        constructor() {
          super();
          this._hass = undefined;
          this._lovelace = undefined;
        }

        set hass(hass) {
          this._hass = hass;
        }

        get hass() {
          return this._hass;
        }

        set lovelace(lovelace) {
          this._lovelace = lovelace;
        }

        get lovelace() {
          return this._lovelace;
        }

        emitConfigChanged(config) {
          this.dispatchEvent(
            new CustomEvent("config-changed", {
              detail: { config },
              bubbles: true,
              composed: true,
            })
          );
        }
      }
    );
  }
}

export async function mountEditor(config, hass, lovelace) {
  const el = document.createElement("disabled-card-editor");
  document.body.append(el);
  el.setConfig(config);
  if (hass) {
    el.hass = hass;
  }
  if (lovelace) {
    el.lovelace = lovelace;
  }
  await waitForCardEditor(el);
  return el;
}

export async function waitForCardEditor(el, attempts = 40) {
  for (let i = 0; i < attempts; i += 1) {
    const editor = el.shadowRoot?.querySelector(
      "hui-card-element-editor, hui-card-picker, [data-role='card-editor-fallback']:not([hidden])"
    );
    if (editor) {
      return editor;
    }
    await Promise.resolve();
  }
  throw new Error("Wrapped card editor did not render");
}
