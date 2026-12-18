# Disabled Card

Home Assistant Lovelace wrapper card that renders any wrapped card in a read-only, dimmed, click- and keyboard-disabled state.

Use it as `custom:disabled-card`. The inner card still receives `hass` updates, so it stays visually current, but taps, holds, keyboard focus, and screen-reader interaction are blocked while the wrapper is locked.

- Custom element: `disabled-card`
- Visual editor: `disabled-card-editor`
- Zero runtime CDN dependencies
- Vanilla Web Component with Shadow DOM
- Works in Sections, Masonry, and stack layouts
- Dashboard edit mode stays usable: the wrapper does not lock the card while you edit, move, or delete it

## Why `locked` instead of `disabled`

Home Assistant reserves a top-level `disabled?: boolean` on every Lovelace card config. `hui-card` hides any card whose `config.disabled` is truthy outside dashboard edit mode. A wrapper that used `disabled: true` (or an entity ID / condition object, which is also truthy) would disappear from the dashboard instead of rendering locked.

This card therefore uses `locked` for the same idea: keep the card visible, but make it read-only. If YAML still contains a legacy `disabled` key, the card logs a console warning and the visual editor never writes `disabled` back out.

## Installation

### HACS

1. Open HACS → **Frontend** / **Dashboard**.
2. Add this repository as a custom repository of type **Dashboard**:
   `https://github.com/rbridal/ha-disabled-card`
3. Install **Disabled Card**.
4. Refresh the browser.

HACS installs `ha-disabled-card.js` from `dist/` and registers it as a dashboard resource.

### Manual

1. Copy `ha-disabled-card.js` (or `dist/ha-disabled-card.js`) to `/config/www/ha-disabled-card.js`.
2. Add a dashboard resource:

```yaml
url: /local/ha-disabled-card.js
type: module
```

3. Refresh the browser.

## Visual editor

The card picker and Lovelace card editor both support this card visually:

- **Lock** — Always locked, Unlocked, or Entity (`ha-entity-picker` when Home Assistant has loaded it, otherwise a text field), plus optional `state` / `state_not` and **Invert**.
- **Appearance** — `opacity`, `grayscale`, `badge`, `badge_position`, `tap_message`, and `cursor` (`Default (arrow)` or `Not allowed`).
- **Wrapped card** — Home Assistant's own `<hui-card-element-editor>` is embedded so the inner card can be edited with its native visual editor. **Show code editor** toggles that nested editor, and **Change card** opens `<hui-card-picker>`.

If the YAML uses `conditions:` or a `locked:` condition list, the editor preserves that advanced config and shows a note to edit those conditions in YAML.

## Basic usage

```yaml
type: custom:disabled-card
card:
  type: tile
  entity: light.kitchen
```

`locked` defaults to `true`, so the example above is immediately read-only.

## Configuration

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `card` | object | **required** | Any Lovelace card config. Instantiated with `loadCardHelpers().createCardElement()`. |
| `locked` | boolean, entity ID, condition, or list | `true` | Controls whether the wrapper is locked. See [Lock evaluation](#lock-evaluation). |
| `conditions` | list | | Alias for a condition list when `locked` is omitted. Combined with AND unless `condition_mode: or`. |
| `condition_mode` | `and` \| `or` | `and` | How a `locked` / `conditions` list is combined. |
| `invert` | boolean | `false` | Flip the evaluated locked state. |
| `opacity` | number | `0.45` | Inner card opacity while locked. Clamped to `0..1`. |
| `grayscale` | boolean or number | `0` | `true` is full grayscale. A number is clamped to `0..1`. |
| `overlay_color` | CSS color | `transparent` | Overlay tint, for example `rgba(0, 0, 0, 0.12)`. |
| `badge` | string | omitted | Optional pill label such as `Locked` or `Stored`. |
| `badge_position` | string | `top-right` | `top-right`, `top-left`, `bottom-right`, or `bottom-left`. |
| `tap_message` | string | omitted | If set, tapping the locked overlay fires a `hass-notification` toast. |
| `cursor` | `default` \| `not-allowed` | `default` | Locked overlay cursor. `default` is the normal arrow; `not-allowed` is the circle-with-slash cursor. Omitted or invalid values use `default`. |

## Lock evaluation

### Static toggle

```yaml
type: custom:disabled-card
locked: true
card:
  type: button
  entity: light.porch
```

```yaml
type: custom:disabled-card
locked: false
card:
  type: tile
  entity: light.kitchen
```

### Entity ID

When `locked` is an entity ID, the card is locked while that entity is truthy:

`on`, `true`, `home`, `open`, `playing`, `locked`

```yaml
type: custom:disabled-card
locked: input_boolean.vacation_mode
card:
  type: thermostat
  entity: climate.living_room
```

### Condition object

```yaml
type: custom:disabled-card
locked:
  entity: alarm_control_panel.home
  state: armed_away
card:
  type: lock
  entity: lock.front_door
```

```yaml
type: custom:disabled-card
locked:
  entity: alarm_control_panel.home
  state_not: disarmed
card:
  type: cover
  entity: cover.garage
```

`state` and `state_not` accept a single value or a list:

```yaml
type: custom:disabled-card
locked:
  entity: alarm_control_panel.home
  state:
    - armed_home
    - armed_away
    - armed_night
card:
  type: tile
  entity: lock.front_door
```

Match an attribute instead of the entity state:

```yaml
type: custom:disabled-card
locked:
  entity: media_player.living_room
  attribute: source
  state: Spotify
card:
  type: media-control
  entity: media_player.living_room
```

### Condition lists: AND vs OR

A list is combined with **AND** by default: every condition must match before the card locks.

```yaml
type: custom:disabled-card
locked:
  - entity: input_boolean.vacation_mode
    state: "on"
  - entity: cover.garage
    state: closed
card:
  type: button
  entity: cover.garage
  tap_action:
    action: toggle
```

Use **OR** with `condition_mode: or`, or with a grouped condition object:

```yaml
type: custom:disabled-card
condition_mode: or
locked:
  - entity: input_boolean.vacation_mode
    state: "on"
  - input_boolean.guest_mode
card:
  type: tile
  entity: light.kitchen
```

```yaml
type: custom:disabled-card
locked:
  condition: or
  conditions:
    - entity: input_boolean.vacation_mode
      state: "on"
    - entity: input_boolean.guest_mode
      state: "on"
card:
  type: tile
  entity: light.kitchen
```

`conditions` is accepted as a top-level alias when `locked` is omitted:

```yaml
type: custom:disabled-card
conditions:
  - entity: input_boolean.vacation_mode
    state: "on"
card:
  type: entities
  entities:
    - light.kitchen
    - light.living_room
```

### Invert

```yaml
type: custom:disabled-card
locked: input_boolean.allow_controls
invert: true
card:
  type: tile
  entity: light.kitchen
```

This locks the card unless `input_boolean.allow_controls` is truthy.

## Appearance and feedback

The default locked look is dimmed only: opacity `0.45`, no grayscale, no badge, and the normal arrow cursor.

```yaml
type: custom:disabled-card
locked: true
opacity: 0.35
grayscale: 0.8
overlay_color: rgba(0, 0, 0, 0.12)
badge: Stored
badge_position: top-right
cursor: not-allowed
tap_message: This control is stored and cannot be changed.
card:
  type: tile
  entity: cover.garage
```

## Behavior while locked

When the evaluated state is locked **and** the dashboard is not in edit/preview mode:

- The inner card container gets the HTML `inert` attribute, which blocks mouse, touch, keyboard focus, and assistive tech.
- A full-size overlay intercepts `click`, `mousedown`, `mouseup`, `pointerdown`, `pointerup`, `touchstart`, `touchend`, `contextmenu`, and `keydown`.
- The inner card is dimmed with the configured `opacity` / `grayscale`.
- The overlay uses the configured `cursor` (`default` unless `not-allowed` is set).
- Optional `badge` and `tap_message` are shown or fired.

When the card is not locked, `inert` and the overlay are removed and the wrapped card behaves normally.

## Layout

The wrapper forwards:

- `getCardSize()` to the inner card (fallback `3` if the inner card exists but has no size helper, otherwise `1`)
- `getGridOptions()` so Sections views size the wrapper like the unwrapped card

`:host` is `display: block; height: 100%`, so the card fills Sections grid cells, stacks, and Masonry columns.

## Edit mode

Lovelace sets `editMode` / `preview` on cards in the editor. Disabled Card forwards those flags to the inner card and **turns off** inert, overlay, and dimming while editing. You can still select, move, configure, and delete the wrapper.

## Development

```bash
npm install
npm test
npm run build
```

`npm run build` copies `src/ha-disabled-card.js` to `dist/ha-disabled-card.js` and the repository root so HACS and manual installs can serve the same file.

## License

MIT
