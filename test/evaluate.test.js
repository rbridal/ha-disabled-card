import { describe, expect, it } from "vitest";
import {
  evaluateCondition,
  evaluateLocked,
  isTruthyState,
} from "../src/ha-disabled-card.js";
import { createHass } from "./helpers.js";

describe("isTruthyState", () => {
  it.each(["on", "true", "home", "open", "playing", "locked", "ON", "Locked"])(
    "treats %s as truthy",
    (state) => {
      expect(isTruthyState(state)).toBe(true);
    }
  );

  it.each(["off", "false", "closed", "idle", "unknown", "unavailable", ""])(
    "treats %s as falsy",
    (state) => {
      expect(isTruthyState(state)).toBe(false);
    }
  );
});

describe("evaluateLocked", () => {
  const hass = createHass({
    "input_boolean.vacation_mode": "on",
    "input_boolean.guest_mode": "off",
    "cover.garage": "open",
    "lock.front_door": "locked",
    "media_player.living_room": {
      state: "playing",
      attributes: { source: "Spotify", volume_level: 0.4 },
    },
    "alarm_control_panel.home": "armed_away",
  });

  it("defaults to locked when omitted", () => {
    expect(evaluateLocked({ card: { type: "entity" } }, hass)).toBe(true);
  });

  it("honors static true and false", () => {
    expect(evaluateLocked({ locked: true }, hass)).toBe(true);
    expect(evaluateLocked({ locked: false }, hass)).toBe(false);
  });

  it("evaluates an entity ID string against truthy states", () => {
    expect(
      evaluateLocked({ locked: "input_boolean.vacation_mode" }, hass)
    ).toBe(true);
    expect(evaluateLocked({ locked: "input_boolean.guest_mode" }, hass)).toBe(
      false
    );
    expect(evaluateLocked({ locked: "cover.garage" }, hass)).toBe(true);
    expect(evaluateLocked({ locked: "lock.front_door" }, hass)).toBe(true);
    expect(evaluateLocked({ locked: "media_player.living_room" }, hass)).toBe(
      true
    );
    expect(evaluateLocked({ locked: "sensor.missing" }, hass)).toBe(false);
  });

  it("evaluates state and state_not conditions", () => {
    expect(
      evaluateLocked(
        { locked: { entity: "input_boolean.vacation_mode", state: "on" } },
        hass
      )
    ).toBe(true);
    expect(
      evaluateLocked(
        { locked: { entity: "input_boolean.vacation_mode", state: "off" } },
        hass
      )
    ).toBe(false);
    expect(
      evaluateLocked(
        {
          locked: {
            entity: "input_boolean.guest_mode",
            state_not: "on",
          },
        },
        hass
      )
    ).toBe(true);
    expect(
      evaluateLocked(
        {
          locked: {
            entity: "alarm_control_panel.home",
            state_not: "disarmed",
          },
        },
        hass
      )
    ).toBe(true);
  });

  it("matches arrays of state and state_not values", () => {
    expect(
      evaluateLocked(
        {
          locked: {
            entity: "alarm_control_panel.home",
            state: ["armed_home", "armed_away"],
          },
        },
        hass
      )
    ).toBe(true);
    expect(
      evaluateLocked(
        {
          locked: {
            entity: "alarm_control_panel.home",
            state_not: ["disarmed", "armed_home"],
          },
        },
        hass
      )
    ).toBe(true);
    expect(
      evaluateLocked(
        {
          locked: {
            entity: "alarm_control_panel.home",
            state_not: ["armed_away", "armed_home"],
          },
        },
        hass
      )
    ).toBe(false);
  });

  it("reads attributes when attribute is set", () => {
    expect(
      evaluateLocked(
        {
          locked: {
            entity: "media_player.living_room",
            attribute: "source",
            state: "Spotify",
          },
        },
        hass
      )
    ).toBe(true);
    expect(
      evaluateLocked(
        {
          locked: {
            entity: "media_player.living_room",
            attribute: "source",
            state_not: ["Radio", "TV"],
          },
        },
        hass
      )
    ).toBe(true);
  });

  it("treats a condition array as AND by default", () => {
    expect(
      evaluateLocked(
        {
          locked: [
            { entity: "input_boolean.vacation_mode", state: "on" },
            { entity: "cover.garage", state: "open" },
          ],
        },
        hass
      )
    ).toBe(true);
    expect(
      evaluateLocked(
        {
          locked: [
            { entity: "input_boolean.vacation_mode", state: "on" },
            { entity: "input_boolean.guest_mode", state: "on" },
          ],
        },
        hass
      )
    ).toBe(false);
  });

  it("supports OR via condition_mode or a grouped condition object", () => {
    expect(
      evaluateLocked(
        {
          condition_mode: "or",
          locked: [
            { entity: "input_boolean.vacation_mode", state: "on" },
            { entity: "input_boolean.guest_mode", state: "on" },
          ],
        },
        hass
      )
    ).toBe(true);
    expect(
      evaluateLocked(
        {
          locked: {
            condition: "or",
            conditions: [
              { entity: "input_boolean.guest_mode", state: "on" },
              { entity: "lock.front_door", state: "locked" },
            ],
          },
        },
        hass
      )
    ).toBe(true);
  });

  it("supports a top-level conditions array when locked is omitted", () => {
    expect(
      evaluateLocked(
        {
          conditions: [{ entity: "input_boolean.guest_mode", state: "off" }],
        },
        hass
      )
    ).toBe(true);
  });

  it("inverts the evaluated result", () => {
    expect(
      evaluateLocked(
        { locked: "input_boolean.vacation_mode", invert: true },
        hass
      )
    ).toBe(false);
    expect(evaluateLocked({ locked: false, invert: true }, hass)).toBe(true);
    expect(
      evaluateLocked(
        {
          invert: true,
          locked: { entity: "input_boolean.guest_mode", state: "on" },
        },
        hass
      )
    ).toBe(true);
  });

  it("does not treat a legacy disabled key as the lock flag", () => {
    expect(evaluateLocked({ disabled: false }, hass)).toBe(true);
    expect(evaluateLocked({ locked: false, disabled: true }, hass)).toBe(false);
  });
});

describe("evaluateCondition", () => {
  it("falls back to a truthy entity check when no state matcher is given", () => {
    const hass = createHass({ "input_boolean.vacation_mode": "on" });
    expect(
      evaluateCondition({ entity: "input_boolean.vacation_mode" }, hass)
    ).toBe(true);
  });
});
