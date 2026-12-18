import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CARD_VERSION,
  LEGACY_DISABLED_WARNING,
} from "../src/ha-disabled-card.js";
import {
  createHass,
  installCardHelpers,
  installHaEditorElements,
  mountCard,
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
    card: INNER_CARD,
    ...overrides,
  };
}

describe("disabled-card element", () => {
  beforeEach(() => {
    document.body.replaceChildren();
    installCardHelpers();
    installHaEditorElements();
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it("registers the custom element and customCards entry", () => {
    expect(customElements.get("disabled-card")).toBeTruthy();
    const entry = window.customCards.find((card) => card.type === "disabled-card");
    expect(entry).toMatchObject({
      type: "disabled-card",
      name: "Disabled Card",
    });
    expect(entry.description).toBeTruthy();
    expect(customElements.get("disabled-card-editor")).toBeTruthy();
    expect(CARD_VERSION).toBe("0.3.0");
  });

  it("exposes a visual editor and stub config without the reserved disabled key", async () => {
    const Card = customElements.get("disabled-card");
    const stub = Card.getStubConfig();
    expect(stub).toMatchObject({
      locked: true,
      opacity: 0.45,
      card: { type: "markdown", content: "Select a card to wrap" },
    });
    expect(stub).not.toHaveProperty("disabled");

    const editor = await Card.getConfigElement();
    expect(editor.tagName).toBe("DISABLED-CARD-EDITOR");
  });

  it("warns when a legacy disabled key is present", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await mountCard(
      baseConfig({ locked: false, disabled: true }),
      createHass()
    );
    expect(warn).toHaveBeenCalledWith(LEGACY_DISABLED_WARNING);
  });

  it("locks from invert and top-level conditions", async () => {
    const inverted = await mountCard(
      baseConfig({ locked: false, invert: true }),
      createHass()
    );
    expect(shadow(inverted, ".card-container").hasAttribute("inert")).toBe(true);

    const conditioned = await mountCard(
      baseConfig({
        conditions: [{ entity: "input_boolean.vacation_mode", state: "on" }],
      }),
      createHass({ "input_boolean.vacation_mode": "on" })
    );
    expect(shadow(conditioned, ".card-container").hasAttribute("inert")).toBe(
      true
    );
  });

  it("requires a wrapped card config", () => {
    const el = document.createElement("disabled-card");
    expect(() => el.setConfig({ type: "custom:disabled-card" })).toThrow(
      /card/i
    );
  });

  it("instantiates the inner card and forwards hass", async () => {
    const hass = createHass({ "light.kitchen": "on" });
    const el = await mountCard(baseConfig({ locked: false }), hass);
    const inner = shadow(el, ".mock-inner-card");
    expect(inner._config).toMatchObject(INNER_CARD);
    expect(inner.hass).toBe(hass);

    const nextHass = createHass({ "light.kitchen": "off" });
    el.hass = nextHass;
    expect(inner.hass).toBe(nextHass);
  });

  it("applies inert, overlay, and dimming when locked: true", async () => {
    const el = await mountCard(baseConfig({ locked: true }), createHass());
    const container = shadow(el, ".card-container");
    const overlay = shadow(el, ".overlay");

    expect(container.hasAttribute("inert")).toBe(true);
    expect(overlay.hidden).toBe(false);
    expect(container.style.opacity).toBe("0.45");
    expect(getComputedStyle(overlay).position || overlay.style.position).toBeTruthy();
    expect(overlay.className).toBe("overlay");
  });

  it("removes inert, overlay, and dimming when locked: false", async () => {
    const el = await mountCard(baseConfig({ locked: false }), createHass());
    const container = shadow(el, ".card-container");
    const overlay = shadow(el, ".overlay");

    expect(container.hasAttribute("inert")).toBe(false);
    expect(overlay.hidden).toBe(true);
    expect(container.style.opacity).toBe("");
    expect(container.style.filter).toBe("");
  });

  it("reevaluates entity-driven locked state on hass updates", async () => {
    const el = await mountCard(
      baseConfig({ locked: "input_boolean.vacation_mode" }),
      createHass({ "input_boolean.vacation_mode": "off" })
    );
    expect(shadow(el, ".card-container").hasAttribute("inert")).toBe(false);

    el.hass = createHass({ "input_boolean.vacation_mode": "on" });
    expect(shadow(el, ".card-container").hasAttribute("inert")).toBe(true);
    expect(shadow(el, ".overlay").hidden).toBe(false);
  });

  it("blocks overlay pointer and keyboard events while disabled", async () => {
    const el = await mountCard(baseConfig({ locked: true }), createHass());
    const overlay = shadow(el, ".overlay");
    const inner = shadow(el, ".mock-inner-card");

    for (const type of [
      "click",
      "mousedown",
      "mouseup",
      "pointerdown",
      "pointerup",
      "touchstart",
      "touchend",
      "contextmenu",
      "keydown",
    ]) {
      const event = new Event(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
      });
      overlay.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }

    const innerClick = new Event("click", {
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    inner.dispatchEvent(innerClick);
    expect(innerClick.defaultPrevented).toBe(true);
    expect(inner.clicks).toBe(0);
  });

  it("does not block events when the card is enabled", async () => {
    const el = await mountCard(baseConfig({ locked: false }), createHass());
    const inner = shadow(el, ".mock-inner-card");
    const event = new Event("click", { bubbles: true, cancelable: true });
    inner.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(inner.clicks).toBe(1);
  });

  it("applies custom opacity, grayscale, overlay color, and badge", async () => {
    const el = await mountCard(
      baseConfig({
        locked: true,
        opacity: 0.3,
        grayscale: true,
        overlay_color: "rgba(0, 0, 0, 0.12)",
        badge: "Stored",
        badge_position: "bottom-left",
      }),
      createHass()
    );

    const container = shadow(el, ".card-container");
    const overlay = shadow(el, ".overlay");
    const badge = shadow(el, ".badge");

    expect(container.style.opacity).toBe("0.3");
    expect(container.style.filter).toBe("grayscale(1)");
    expect(overlay.style.background).toBe("rgba(0, 0, 0, 0.12)");
    expect(badge.hidden).toBe(false);
    expect(badge.textContent).toBe("Stored");
    expect(badge.className).toContain("bottom-left");
  });

  it("omits the badge by default", async () => {
    const el = await mountCard(baseConfig({ locked: true }), createHass());
    expect(shadow(el, ".badge").hidden).toBe(true);
  });

  it("uses the default arrow cursor on the locked overlay", async () => {
    const el = await mountCard(baseConfig({ locked: true }), createHass());
    const overlay = shadow(el, ".overlay");
    const css = el.shadowRoot.querySelector("style").textContent;

    expect(overlay.hidden).toBe(false);
    expect(overlay.style.cursor).toBe("default");
    expect(css).toContain("cursor: default");
    expect(css).not.toMatch(/\.overlay\s*\{[^}]*cursor:\s*not-allowed/s);
  });

  it("applies cursor: not-allowed on the locked overlay", async () => {
    const el = await mountCard(
      baseConfig({ locked: true, cursor: "not-allowed" }),
      createHass()
    );
    expect(shadow(el, ".overlay").style.cursor).toBe("not-allowed");
  });

  it("falls back to the default cursor when cursor is invalid", async () => {
    const el = await mountCard(
      baseConfig({ locked: true, cursor: "pointer" }),
      createHass()
    );
    expect(shadow(el, ".overlay").style.cursor).toBe("default");
  });

  it("fires hass-notification when tap_message is set", async () => {
    const el = await mountCard(
      baseConfig({ locked: true, tap_message: "Vacation mode is on" }),
      createHass()
    );
    const overlay = shadow(el, ".overlay");
    const handler = vi.fn();
    el.addEventListener("hass-notification", handler);

    overlay.dispatchEvent(
      new Event("click", { bubbles: true, cancelable: true, composed: true })
    );

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][0].detail).toEqual({
      message: "Vacation mode is on",
    });
  });

  it("forwards getCardSize and getGridOptions from the inner card", async () => {
    const el = await mountCard(baseConfig({ locked: true }), createHass());
    expect(el.getCardSize()).toBe(4);
    expect(el.getGridOptions()).toEqual({ columns: 6, rows: 2, min_rows: 2 });
  });

  it("falls back when the inner card has no size helpers", async () => {
    installCardHelpers({ cardSize: null, gridOptions: null });
    const el = await mountCard(baseConfig({ locked: false }), createHass());
    expect(el.getCardSize()).toBe(3);
    expect(el.getGridOptions()).toEqual({});
  });

  it("does not disable interaction in edit mode or preview", async () => {
    const el = await mountCard(baseConfig({ locked: true }), createHass());
    const inner = shadow(el, ".mock-inner-card");

    el.editMode = true;
    expect(el.editMode).toBe(true);
    expect(inner.editMode).toBe(true);
    expect(shadow(el, ".card-container").hasAttribute("inert")).toBe(false);
    expect(shadow(el, ".overlay").hidden).toBe(true);
    expect(shadow(el, ".card-container").style.opacity).toBe("");

    el.editMode = false;
    el.preview = true;
    expect(inner.preview).toBe(true);
    expect(shadow(el, ".card-container").hasAttribute("inert")).toBe(false);
    expect(shadow(el, ".overlay").hidden).toBe(true);

    el.preview = false;
    expect(shadow(el, ".card-container").hasAttribute("inert")).toBe(true);
    expect(shadow(el, ".overlay").hidden).toBe(false);
  });

  it("keeps the host layout styles needed by sections and stacks", async () => {
    const el = await mountCard(baseConfig({ locked: false }), createHass());
    const css = el.shadowRoot.querySelector("style").textContent;
    expect(css).toContain(":host");
    expect(css).toContain("display: block");
    expect(css).toContain("height: 100%");
  });
});
