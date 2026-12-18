import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../src/ha-disabled-card.js";
import { createHass, installCardHelpers, mountCard, shadow } from "./helpers.js";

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
  });

  it("requires a wrapped card config", () => {
    const el = document.createElement("disabled-card");
    expect(() => el.setConfig({ type: "custom:disabled-card" })).toThrow(
      /card/i
    );
  });

  it("instantiates the inner card and forwards hass", async () => {
    const hass = createHass({ "light.kitchen": "on" });
    const el = await mountCard(baseConfig({ disabled: false }), hass);
    const inner = shadow(el, ".mock-inner-card");
    expect(inner._config).toMatchObject(INNER_CARD);
    expect(inner.hass).toBe(hass);

    const nextHass = createHass({ "light.kitchen": "off" });
    el.hass = nextHass;
    expect(inner.hass).toBe(nextHass);
  });

  it("applies inert, overlay, and dimming when disabled: true", async () => {
    const el = await mountCard(baseConfig({ disabled: true }), createHass());
    const container = shadow(el, ".card-container");
    const overlay = shadow(el, ".overlay");

    expect(container.hasAttribute("inert")).toBe(true);
    expect(overlay.hidden).toBe(false);
    expect(container.style.opacity).toBe("0.45");
    expect(getComputedStyle(overlay).position || overlay.style.position).toBeTruthy();
    expect(overlay.className).toBe("overlay");
  });

  it("removes inert, overlay, and dimming when disabled: false", async () => {
    const el = await mountCard(baseConfig({ disabled: false }), createHass());
    const container = shadow(el, ".card-container");
    const overlay = shadow(el, ".overlay");

    expect(container.hasAttribute("inert")).toBe(false);
    expect(overlay.hidden).toBe(true);
    expect(container.style.opacity).toBe("");
    expect(container.style.filter).toBe("");
  });

  it("reevaluates entity-driven disabled state on hass updates", async () => {
    const el = await mountCard(
      baseConfig({ disabled: "input_boolean.vacation_mode" }),
      createHass({ "input_boolean.vacation_mode": "off" })
    );
    expect(shadow(el, ".card-container").hasAttribute("inert")).toBe(false);

    el.hass = createHass({ "input_boolean.vacation_mode": "on" });
    expect(shadow(el, ".card-container").hasAttribute("inert")).toBe(true);
    expect(shadow(el, ".overlay").hidden).toBe(false);
  });

  it("blocks overlay pointer and keyboard events while disabled", async () => {
    const el = await mountCard(baseConfig({ disabled: true }), createHass());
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
    const el = await mountCard(baseConfig({ disabled: false }), createHass());
    const inner = shadow(el, ".mock-inner-card");
    const event = new Event("click", { bubbles: true, cancelable: true });
    inner.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(inner.clicks).toBe(1);
  });

  it("applies custom opacity, grayscale, overlay color, and badge", async () => {
    const el = await mountCard(
      baseConfig({
        disabled: true,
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
    const el = await mountCard(baseConfig({ disabled: true }), createHass());
    expect(shadow(el, ".badge").hidden).toBe(true);
  });

  it("fires hass-notification when tap_message is set", async () => {
    const el = await mountCard(
      baseConfig({ disabled: true, tap_message: "Vacation mode is on" }),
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
    const el = await mountCard(baseConfig({ disabled: true }), createHass());
    expect(el.getCardSize()).toBe(4);
    expect(el.getGridOptions()).toEqual({ columns: 6, rows: 2, min_rows: 2 });
  });

  it("falls back when the inner card has no size helpers", async () => {
    installCardHelpers({ cardSize: null, gridOptions: null });
    const el = await mountCard(baseConfig({ disabled: false }), createHass());
    expect(el.getCardSize()).toBe(3);
    expect(el.getGridOptions()).toEqual({});
  });

  it("does not disable interaction in edit mode or preview", async () => {
    const el = await mountCard(baseConfig({ disabled: true }), createHass());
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
    const el = await mountCard(baseConfig({ disabled: false }), createHass());
    const css = el.shadowRoot.querySelector("style").textContent;
    expect(css).toContain(":host");
    expect(css).toContain("display: block");
    expect(css).toContain("height: 100%");
  });
});
