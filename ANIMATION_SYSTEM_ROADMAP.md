# Live Icon Studio — Motion Recipe Engine Roadmap

## Product direction

The Live Editor is an SVG drawing and animation workspace. It has two independent responsibilities:

1. **Icon editing:** create, select, transform, style, group and import vector objects.
2. **Motion authoring:** describe how each object animates through an ordered recipe of effects.

The editor does not use an absolute-time timeline, keyframe scrubber or deleted-object archive. Deleting an object removes it from the current document; undo and redo operate on normal document snapshots.

## Motion recipe data model

Each animated object stores a versioned recipe in `data-motion-recipe`:

```js
{
  version: 1,
  repeat: "infinite",
  steps: [
    { type: "draw", duration: 0.8, easing: "ease-in-out", amount: 12 },
    { type: "spin", duration: 1.2, easing: "linear", amount: 12 },
    { type: "recoil", duration: 0.35, easing: "ease-out", amount: 12 }
  ]
}
```

The array order defines the sequence. Each step starts when the previous step finishes. No absolute start timestamp is stored. Effects within a future step may support parallel properties, but the user-facing sequence remains easy to understand.

Supported recipe effects in the first engine version:
- Draw reveal
- Spin
- Recoil
- Pulse
- Alarm ring
- Coin flip

Durations, easing and effect-specific parameters belong to each recipe step. Recipe repetition belongs to the recipe as a whole.

## Runtime architecture

- **Web Animations API (WAAPI):** browser-managed transform and property animation playback, pause, resume and cancellation.
- **Motion recipe compiler:** converts ordered steps into normalised offsets for live playback.
- **SVG export compiler:** translates the same recipe into SVG `animate` / `animateTransform` elements, keeping export independent from the editor runtime.
- **Custom SVG renderer:** reserved for effects that need to update path geometry or other vector data per frame. Use a frame loop only when WAAPI cannot express the effect cleanly.

The editor's drawing and object manipulation code must not own animation time. Playback is per object and recipes can run simultaneously on different objects.

## Current implementation

### Phase 1 — Remove the legacy timeline architecture
- [x] Remove the timeline scrubber, ruler and timestamp inputs.
- [x] Remove keyframe snapshots and geometry interpolation by absolute timestamp.
- [x] Remove deleted-object archives and historical preview clones.
- [x] Keep editor undo/redo independent from animation playback.
- [x] Keep drawing tools, SVG geometry editing, selection, multi-selection, zoom, pan, import and export isolated from animation state.
- [x] Replace the old sequence evaluator with a versioned ordered recipe model.
- [x] Add WAAPI-based live playback and recipe-based SVG export.
- [x] Add engine tests for recipe normalisation and sequence compilation.

### Phase 2 — Finish the recipe authoring experience
- [x] Give every recipe step editable duration, easing and applicable effect parameters.
- [x] Add drag-and-drop and keyboard-accessible step reordering.
- [x] Add duplicate-step and remove-step actions.
- [x] Add per-step enable/disable and one-step preview.
- [x] Keep preview state coherent when switching objects and add isolated one-step previews.
- [ ] Verify preview state through extended undo/redo and multi-object interaction testing.
- [ ] Add recipe presets that users can apply to one or multiple selected objects.
- [ ] Migrate simple CSS animation presets into the shared recipe effect library.

### Phase 3 — Advanced vector motion
- [ ] Add path-following and object-orientation controls.
- [ ] Add geometry-aware curve endpoint animation.
- [ ] Add path morphing where source and destination geometries are compatible.
- [ ] Add parallel property lanes inside a single recipe step.
- [ ] Add interaction triggers such as on-load, hover, click and manual play.

### Phase 4 — Export and reliability
- [ ] Test live-preview/export parity for every supported recipe effect.
- [ ] Test multiple objects animating simultaneously.
- [ ] Test finite repeat counts, infinite repeat and pause/resume.
- [ ] Add reduced-motion behaviour and explicit playback controls.
- [ ] Preserve recipe metadata in an editable project format while keeping standalone SVG export clean.

## Implementation guardrails

- Keep changes scoped to the Live Editor; do not modify the Static Editor.
- Preserve the working drawing, selection, geometry inspector, undo/redo, import and export interactions.
- Make isolated changes and check for missing DOM references after each structural edit.
- Keep the recipe compiler independent from the DOM so its model can be unit tested.
- Prefer browser-managed animation for ordinary transforms; add a custom frame renderer only for vector behaviours that require it.
