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
