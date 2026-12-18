import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../src/ha-disabled-card.js";
import {
  createHass,
  installCardHelpers,
  installHaEditorElements,
  mountEditor,
  shadow,
} from "./helpers.js";

const INNER_CARD = {
  type: "button",
  entity: "light.kitchen",
  name: "Kitchen",
};

function baseConfig(overrides = {}) {
  return {
    type: "custom:disabled-card",
    locked: true,
    card: INNER_CARD,
    ...overrides,
  };
}

describe("disabled-card-editor", () => {
  beforeEach(() => {
    document.body.replaceChildren();
    installCardHelpers();
    installHaEditorElements();
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it("renders wrapper lock and appearance controls", async () => {
    const el = await mountEditor(baseConfig({ opacity: 0.3, badge: "Stored" }));
    expect(shadow(el, "[data-field='lock-mode']").value).toBe("always");
    expect(shadow(el, "[data-field='opacity']").value).toBe("0.3");
    expect(shadow(el, "[data-field='badge']").value).toBe("Stored");
    expect(shadow(el, "[data-field='badge_position']").value).toBe("top-right");
    expect(shadow(el, "[data-field='cursor']").value).toBe("default");
  });

  it("reads and writes the Cursor dropdown without emitting the default", async () => {
    const el = await mountEditor(baseConfig({ cursor: "not-allowed" }));
    const cursor = shadow(el, "[data-field='cursor']");
    expect(cursor.value).toBe("not-allowed");
    expect(
      [...cursor.options].map((option) => [option.value, option.textContent])
    ).toEqual([
      ["default", "Default (arrow)"],
      ["not-allowed", "Not allowed"],
    ]);

    const handler = vi.fn();
    el.addEventListener("config-changed", handler);

    cursor.value = "default";
    cursor.dispatchEvent(new Event("change", { bubbles: true }));

    let config = handler.mock.calls.at(-1)[0].detail.config;
    expect(config).not.toHaveProperty("cursor");
    expect(shadow(el, "[data-field='cursor']").value).toBe("default");

    cursor.value = "not-allowed";
    cursor.dispatchEvent(new Event("change", { bubbles: true }));

    config = handler.mock.calls.at(-1)[0].detail.config;
    expect(config.cursor).toBe("not-allowed");
    expect(shadow(el, "[data-field='cursor']").value).toBe("not-allowed");
  });

  it("shows Default (arrow) when cursor is omitted or invalid", async () => {
    const omitted = await mountEditor(baseConfig());
    expect(shadow(omitted, "[data-field='cursor']").value).toBe("default");

    const invalid = await mountEditor(baseConfig({ cursor: "pointer" }));
    expect(shadow(invalid, "[data-field='cursor']").value).toBe("default");
  });

  it("emits locked false when Unlocked is selected and never emits disabled", async () => {
    const el = await mountEditor(baseConfig({ disabled: true }));
    const handler = vi.fn();
    el.addEventListener("config-changed", handler);

    const mode = shadow(el, "[data-field='lock-mode']");
    mode.value = "unlocked";
    mode.dispatchEvent(new Event("change", { bubbles: true }));

    expect(handler).toHaveBeenCalled();
    const config = handler.mock.calls.at(-1)[0].detail.config;
    expect(config.locked).toBe(false);
    expect(config).not.toHaveProperty("disabled");
    expect(config.card).toEqual(INNER_CARD);
  });

  it("switches to entity lock mode and writes entity, state, and invert", async () => {
    const el = await mountEditor(baseConfig());
    const handler = vi.fn();
    el.addEventListener("config-changed", handler);

    const mode = shadow(el, "[data-field='lock-mode']");
    mode.value = "entity";
    mode.dispatchEvent(new Event("change", { bubbles: true }));

    const entity = shadow(el, "[data-field='entity']");
    expect(entity).toBeTruthy();
    entity.value = "input_boolean.vacation_mode";
    entity.dispatchEvent(new Event("change", { bubbles: true }));

    const state = shadow(el, "[data-field='state']");
    state.value = "on";
    state.dispatchEvent(new Event("change", { bubbles: true }));

    const invert = shadow(el, "[data-field='invert']");
    invert.checked = true;
    invert.dispatchEvent(new Event("change", { bubbles: true }));

    const config = handler.mock.calls.at(-1)[0].detail.config;
    expect(config.locked).toEqual({
      entity: "input_boolean.vacation_mode",
      state: "on",
    });
    expect(config.invert).toBe(true);
    expect(config).not.toHaveProperty("disabled");
  });

  it("preserves advanced conditions and shows a YAML note", async () => {
    const conditions = [
      { entity: "input_boolean.vacation_mode", state: "on" },
      { entity: "cover.garage", state: "closed" },
    ];
    const el = await mountEditor(
      baseConfig({ locked: undefined, conditions, opacity: 0.45 })
    );

    expect(shadow(el, "[data-field='lock-mode']").value).toBe("advanced");
    expect(shadow(el, "[data-role='advanced-note']").hidden).toBe(false);

    const handler = vi.fn();
    el.addEventListener("config-changed", handler);
    const opacity = shadow(el, "[data-field='opacity']");
    opacity.value = "0.2";
    opacity.dispatchEvent(new Event("input", { bubbles: true }));

    const config = handler.mock.calls.at(-1)[0].detail.config;
    expect(config.conditions).toEqual(conditions);
    expect(config.opacity).toBe(0.2);
    expect(config).not.toHaveProperty("disabled");
  });

  it("forwards hass, lovelace, and card value to hui-card-element-editor", async () => {
    const hass = createHass({ "light.kitchen": "on" });
    const lovelace = { config: { views: [] } };
    const el = await mountEditor(baseConfig(), hass, lovelace);
    const inner = shadow(el, "hui-card-element-editor");

    expect(inner).toBeTruthy();
    expect(inner.hass).toBe(hass);
    expect(inner.lovelace).toBe(lovelace);
    expect(inner.value).toEqual(INNER_CARD);
  });

  it("stops inner config-changed events and re-emits the wrapped card", async () => {
    const el = await mountEditor(baseConfig({ locked: true }));
    const inner = shadow(el, "hui-card-element-editor");
    const seen = [];
    el.addEventListener("config-changed", (event) => {
      seen.push(event.detail.config);
    });

    const nextCard = { type: "tile", entity: "light.kitchen" };
    inner.emitConfigChanged(nextCard);

    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      locked: true,
      card: nextCard,
    });
    expect(seen[0]).not.toHaveProperty("disabled");
    expect(seen[0]).not.toEqual(nextCard);
  });
});
