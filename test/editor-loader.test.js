import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureHaCardEditorLoaded } from "../src/ha-disabled-card.js";

describe("ensureHaCardEditorLoaded", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the nested editor through loadCardHelpers and the conditional card", async () => {
    const getConfigElement = vi.fn(async () => {
      if (!customElements.get("hui-card-element-editor")) {
        customElements.define(
          "hui-card-element-editor",
          class extends HTMLElement {}
        );
      }
      if (!customElements.get("hui-card-picker")) {
        customElements.define("hui-card-picker", class extends HTMLElement {});
      }
      return document.createElement("div");
    });

    window.loadCardHelpers = vi.fn(async () => ({
      createCardElement: (config) => {
        const el = document.createElement("div");
        el._config = config;
        Object.defineProperty(el, "constructor", {
          value: { getConfigElement },
        });
        return el;
      },
    }));

    const loaded = await ensureHaCardEditorLoaded();
    expect(window.loadCardHelpers).toHaveBeenCalled();
    expect(getConfigElement).toHaveBeenCalled();
    expect(loaded).toBe(true);
    expect(customElements.get("hui-card-element-editor")).toBeTruthy();
  });
});
