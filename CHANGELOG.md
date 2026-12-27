# Changelog

## [1.4.1] - 2026-12-27

### Fixed
- Water zones and token wakes on other Foundry V14 scene levels no longer bleed onto the active floor.
- Waterbodies placed above ground elevation now trigger token wakes and refresh when region elevation changes.

## [1.4.0] - 2026-12-13

### Added
- Spatial sound emitter seeding for waterbodies with ten water sound profiles and audible reach controls.
- Automatic native scene sound emitter sync and canvas coverage preview.
- World setting to auto-seed spatial sounds on new waterbodies (puddles stay silent by default).

### Changed
- Reorganized the waterbody inspector into Surface, Color, and Spatial Sound tabs with guided map-sampling onboarding.

## [1.3.2] - 2026-11-16

### Fixed
- Performance improvements for token movement when checking water boundaries.

## [1.3.1] - 2026-11-08

### Fixed
- Creatures with flying movement speeds or flight conditions no longer leave ripples or wakes when crossing water at ground elevation.

## [1.3.0] - 2026-11-01

### Added
- Localized interface labels, settings, and controls for translation support.

## [1.2.0] - 2026-10-26

### Added
- Wave Scale slider for Coastlines, Lakes, and Rivers.

### Changed
- Reworked Coastal shader.
- Refined river and lake shaders.
- Tweaked Shoreline Margin feathering.

### Fixed
- Elevated tokens above water no longer leave ripples or trails.
- Color picker no longer closes while adjusting water tints.

## [1.1.0] - 2026-10-25

### Added
- Create waterbodies directly from drawn scene regions using From Region in Waterline Studio.
- Island and obstacle holes inside sampled waterbodies, with shoreline foam and waves around interior edges.

### Fixed
- Waterbody tint overrides persist properly instead of resetting to preset defaults.
- Default scene region fill overlays stay hidden on Waterline waterbodies.
- Selecting or deleting regions on the canvas stays in sync with Waterline Studio.

## [1.0.5] - 2026-10-18

### Added
- Water sounds through Ionrift Resonance: entering, leaving and wading through water each have their own sound, set up in Resonance's Waterline tab.

### Changed
- Refreshed Waterline Studio layout and detection panel styling.
- Simpler hint text for complex water boundaries.

## [1.0.4] - 2026-10-11

### Added
- Shoreline tracing now follows complex piers, jetties, and coastal geometry using marching squares.

### Fixed
- Water shader skirts no longer bleed beyond the canvas boundary on bounded scenes.

## [1.0.3] - 2026-10-04

### Fixed
- Eliminated scene startup freeze when loading water shaders.
- Custom water presets now save and persist reliably on waterbodies.

## [1.0.2] - 2026-09-30

### Fixed
- Water no longer renders as solid white over map scenes.

## [1.0.1] - 2026-09-30

### Fixed
- Water now renders on scenes without background image artwork.
- Applying settings to all waterbodies archetypes now updates all matching on the scene.
- Slider adjustments now update water visuals correctly.
- Fix setting persistence for custom water tints.
- Suppressed legacy console notices on Foundry v14.

## [1.0.0] - 2026-09-30

### Added
- Fluid Archetypes: dedicated simulation profiles for Oceans, Coastlines, Rivers, Lakes, Ponds, and Puddles.
- Auto estimation: evaluates new water bodies to assign an archetype and flow heading from geometry.
- Ocean shader with deep sea chop and wave simulations.
- Shoreline shader with surf wash, swash reach, and beach foam.
- River, lake, pond, and puddle shaders with directional cellular flow and reflective swells.
- Modular integration hooks for external modules and systems.

### Removed
- Procedural border walls moved to Ionrift Cartographer.

## [0.2.8] - 2026-09-22

### Restored
- Procedural border wall generation.

## [0.2.7] - 2026-09-22

### Fixed
- Water regions now render at their defined elevation on multi-level maps instead of defaulting to the ground level.
- Token wake ripples now respect scene level elevations and no longer trigger across different floors.

### Removed
- Procedural border wall generation has moved to the Ionrift Cartographer module.

## [0.2.6] - 2026-07-14

### Changed
- Package listing no longer links YouTube demos.
- Package listing uses Foundry's default module icon.

## [0.2.5] - 2026-07-14

### Changed
- Release package no longer includes development tooling files.

## [0.2.4] - 2026-05-29

### Fixed
- Water region behaviors now survive Foundry v14 world upgrades. Previously, the behavior type registered too late and v14's stricter validation would silently drop water effects from scenes during migration.
- Compatibility declared for Foundry v14.

## [0.2.3] - 2026-05-26

### Changed
- Token wake and debug settings moved behind the tuning dialog. The Game Settings list is cleaner.

## [0.2.2] - 2026-05-03

### Added
- **Wake wobble.** Token ripples now feature an organic wobble effect. The wake tuning panel includes new sliders for wobble amplitude and lobe count to create more dynamic ripple shapes.

### Fixed
- Token ripples no longer appear when a token is hidden from players by the GM.

## [0.2.1] - 2026-04-25

### Fixed
- Ripples no longer reappear at old positions when multiple tokens share the shader budget. Displaced ripples now fade out gracefully instead of vanishing and resurfacing.

## [0.2.0] - 2026-04-25

### Token Water Wake
- **Ripple rings.** Tokens moving through water regions emit expanding concentric ripples - visible as shader distortion on the water surface.
- **Idle ripples.** Tokens standing still in water produce gentle ambient ripples at random intervals.
- **Multi-token support.** Shader slots are distributed fairly when multiple tokens are in water at the same time.
- **Per-token opt-out.** Disable ripples for individual tokens via the noRipple flag in Token Config.
- **Elevated tokens.** Tokens with elevation above 0 (flying, climbing) skip the water wake entirely.
- **Wake Tuning panel.** GM-only dialog with live sliders for ripple shape, timing, variance, and shader parameters. Save and load presets per world.

### Changed
- Minimum Foundry version raised to V13.

## 0.1.0 - Initial Release

### Water FX
- Flood-fill water detection with adjustable tolerance and smoothing
- Dual-sweep polygon generation for rivers and coastlines
- Animated PIXI shaders: Voronoi caustics, background distortion, edge fade
- Flow direction control (0-360 degrees)
- Built-in presets: River, Lake, Puddle, Coast, Deep Sea
- Custom preset save/load per world
- Live slider preview with real-time shader updates
- Shift+Click to add area, Ctrl+Click to subtract, Ctrl+Z to undo
- Automatic water color sampling from the map background
- Region behavior integration (Ionrift: Water FX type)

### Border Walls
- Procedural noise-based wall generation along canvas edges
- Straight-wall mode for clean boundaries
- Configurable vertex count, amplitude, jitter, and inset
