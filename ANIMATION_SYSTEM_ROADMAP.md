# Live Icon Studio — implementation roadmap

## Product principle
A Live Icon is composed from three independent layers:
1. **Geometry and style** — what the icon is (shape geometry, stroke, fill, grouping and reusable components).
2. **Animation tracks** — what changes over time (drawing progress, motion path, speed/easing, transform and appearance).
3. **Timeline history** — when objects are created, edited and deleted.

The rendered result is evaluated by combining those layers at a requested timestamp. Geometry must never be rewritten just to describe motion.

## Planned track model
Each object receives a stable ID and lifecycle metadata:
- `createdAt`: first timestamp at which it exists.
- `deletedAt`: timestamp at which it stops existing, or null.
- `drawing`: path-reveal progress.
- `path`: positions/angles followed by the object or an individual handle.
- `speed`: duration, easing and speed curve, independent for each path.
- `transform`: position, rotation and scale.
- `appearance`: opacity, fill, stroke and stroke width.
- `geometry`: editable shape/keyframe geometry.

Path and speed are deliberately separate. A single path can be reused with different speed profiles, and one speed profile can be applied to different paths.

## Curve / loading-arc behaviour
A curve keeps a stable centre and radius. Its two endpoint angles are independent path tracks. Both can travel in the same direction, with separate speed profiles; the arc span is calculated from their angular separation. A preset should expose simple Leading speed and Trailing speed controls, with advanced timing available only when expanded.

## User experience
- Start with an empty canvas at 0s.
- Creating a shape records its creation timestamp and initial geometry automatically.
- Editing at another timestamp records a keyframe automatically; an explicit Add keyframe action can be added without removing auto-recording.
- Deleting means **Delete from this time** and retains earlier playback.
- A separate **Remove completely** action is reserved for intentionally erasing all history.
- The timeline duration is a user-controlled range, not a fixed icon length.
- Presets create editable tracks; they never flatten or replace the original geometry.

## Delivery phases

### Phase 1 — Timeline integrity
- [x] Keep deleted objects in an in-session archive.
- [x] Show archived objects at timestamps before deletion.
- [x] Include archive state in undo/redo.
- [x] Give new objects an initial keyframe at creation.
- [x] Interpolate curve geometry as geometry, not as unrelated SVG path numbers.
- [x] Use a short adjustable timeline by default.
- [ ] Persist the archive when a project is saved/reopened.
- [x] Show active object tracks and deleted-object history in one track list.

### Phase 2 — Independent track engine
- [ ] Introduce a versioned per-object animation model.
- [ ] Separate geometry, drawing, path, speed, transform and appearance tracks across all object types (the drawing and elastic-arc track evaluators are in place).
- [ ] Migrate existing keyframes without losing current editor documents.
- [ ] Add visible, individually selectable track rows.

### Phase 3 — Easy animation authoring
- [x] Stroke reveal with per-object start time, independent duration and easing.
- [x] Duplicated shapes receive fresh animation start timestamps.
- [x] Independent curve endpoint paths and speed profiles for the elastic-arc preset.
- [x] Editable leading/trailing speed controls for the elastic-arc preset.
- [ ] Add arbitrary custom path editing and keyframed speed profiles.
- [ ] One-click pulse, spin, draw, bounce and morph presets.
- [ ] Stagger selected objects and align animation starts/ends.

### Phase 4 — Faster icon creation
- [ ] Reusable components and non-destructive grouping.
- [ ] Symmetry / mirror drawing.
- [ ] Radial duplication.
- [ ] Smart alignment and snapping.
- [ ] Style presets and non-destructive icon variations.

### Phase 5 — Production and export
- [ ] Preview the complete composition at any timestamp.
- [ ] Export clean SVG plus animated SVG.
- [ ] Add raster/video export after the timeline engine is stable.
- [ ] Preserve object IDs, tracks and lifecycle data in a project format.

## Safety rails for implementation
- Keep all changes scoped to the Live Editor; do not alter the Static Editor.
- Preserve existing tool interactions, inspector, undo/redo and SVG export.
- Introduce new tracks beside the existing keyframe format first; migrate only with compatibility tests.
- Implement one phase at a time and verify it before starting the next.
