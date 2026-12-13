import { MODULE_ID } from '../data/moduleId.js';
import { MapBorderDetector } from './MapBorderDetector.js';
import { WaterColorSampler } from './WaterColorSampler.js';
import { WaterShapeEstimator } from './WaterShapeEstimator.js';

/**
 * Semantic acoustic profiles for Waterline spatial AmbientSound emitters.
 * Geometry is computed in grid squares and converted to scene distance units.
 */
export const WATER_SOUND_PROFILES = {
    drips: {
        key: 'drips',
        soundKey: 'WATERLINE_AMB_DRIPS',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.drips'); },
        topology: 'basin',
        insetSquares: 0.5,
        reachSquares: 3.5,
        volume: 0.28
    },
    pond: {
        key: 'pond',
        soundKey: 'WATERLINE_AMB_POND',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.pond'); },
        topology: 'basin',
        insetSquares: 1.5,
        reachSquares: 5.5,
        volume: 0.34
    },
    bubbling: {
        key: 'bubbling',
        soundKey: 'WATERLINE_AMB_BUBBLING',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.bubbling'); },
        topology: 'basin',
        insetSquares: 1.5,
        reachSquares: 5.0,
        volume: 0.32
    },
    lake: {
        key: 'lake',
        soundKey: 'WATERLINE_AMB_LAKE',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.lake'); },
        topology: 'shore',
        insetSquares: 2.0,
        reachSquares: 8.0,
        volume: 0.40
    },
    brook: {
        key: 'brook',
        soundKey: 'WATERLINE_AMB_BROOK',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.brook'); },
        topology: 'channel',
        insetSquares: 1.5,
        reachSquares: 5.5,
        volume: 0.36
    },
    river: {
        key: 'river',
        soundKey: 'WATERLINE_AMB_RIVER',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.river'); },
        topology: 'channel',
        insetSquares: 2.2,
        reachSquares: 7.5,
        volume: 0.44
    },
    torrent: {
        key: 'torrent',
        soundKey: 'WATERLINE_AMB_TORRENT',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.torrent'); },
        topology: 'channel',
        insetSquares: 2.8,
        reachSquares: 11.5,
        volume: 0.54
    },
    coast_gentle: {
        key: 'coast_gentle',
        soundKey: 'WATERLINE_AMB_COAST_GENTLE',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.coast_gentle'); },
        topology: 'shore',
        insetSquares: 2.2,
        reachSquares: 9.5,
        volume: 0.45
    },
    coast_surf: {
        key: 'coast_surf',
        soundKey: 'WATERLINE_AMB_COAST_SURF',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.coast_surf'); },
        topology: 'shore',
        insetSquares: 2.5,
        reachSquares: 12.5,
        volume: 0.54
    },
    ocean: {
        key: 'ocean',
        soundKey: 'WATERLINE_AMB_OCEAN',
        get label() { return game.i18n.localize('IonriftWaterline.audio.profiles.ocean'); },
        topology: 'ocean',
        insetSquares: 4.0,
        reachSquares: 18.0,
        volume: 0.48
    }
};

/**
 * Computes large spatial AmbientSound emitter placements for Waterline waterbodies
 * using a pure-JS scanline raster + 2D Euclidean Distance Transform (EDT).
 */
export class WaterEmitterSeeder {
    static MAX_GRID_DIM = 128;
    static MAX_EMITTERS_PER_BODY = 8;

    /**
     * Determine whether newly created waterbodies of this archetype nominate spatial sound by default.
     * Governed by the world setting `autoSeedAmbientSounds` (puddles remain silent unless enabled).
     * @param {string} archetype
     * @returns {boolean}
     */
    static getDefaultAmbientEnabled(archetype) {
        let autoSeed = true;
        try {
            if (game?.settings?.settings?.has?.(`${MODULE_ID}.autoSeedAmbientSounds`)) {
                autoSeed = Boolean(game.settings.get(MODULE_ID, 'autoSeedAmbientSounds'));
            }
        } catch {
            autoSeed = true;
        }
        if (!autoSeed) return false;
        return archetype !== 'puddle';
    }

    /**
     * Resolve the semantic sound profile key from a waterbody's behavior configuration.
     * @param {object} [config]
     * @returns {string} key in WATER_SOUND_PROFILES
     */
    static resolveProfileKey(config = {}) {
        const explicit = config?.ambientProfile;
        if (explicit && explicit !== 'auto' && WATER_SOUND_PROFILES[explicit]) {
            return explicit;
        }

        const archetype = config?.archetype || 'river';
        const waterType = String(config?.waterType || '').toLowerCase();
        const speed = Number.isFinite(config?.speed) ? config.speed : 1.0;
        const riverWaves = Number.isFinite(config?.riverWaves) ? config.riverWaves : 0.0;
        const shoreWaves = Number.isFinite(config?.shoreWaves) ? config.shoreWaves : 0.2;
        const lakeWaves = Number.isFinite(config?.lakeWaves) ? config.lakeWaves : 0.0;

        switch (archetype) {
            case 'puddle':
                if (waterType === 'puddle_slime') return 'bubbling';
                return 'drips';

            case 'pond':
                if (waterType === 'cistern') return 'drips';
                if (waterType === 'pond_hotspring' || waterType === 'swamp') return 'bubbling';
                return 'pond';

            case 'river':
                if (waterType === 'torrent' || speed >= 1.60 || riverWaves >= 0.75) return 'torrent';
                if (waterType === 'canal' || waterType === 'river_forest' || speed < 0.98) return 'brook';
                return 'river';

            case 'lake':
                if (waterType === 'lake_windswept' || shoreWaves >= 0.28 || lakeWaves >= 0.50) return 'coast_gentle';
                return 'lake';

            case 'coast':
                if (waterType === 'coast_gentle' || waterType === 'bay_chop' || shoreWaves <= 0.35) return 'coast_gentle';
                return 'coast_surf';

            case 'ocean':
                return 'ocean';

            default:
                return 'river';
        }
    }

    /**
     * Compute the full emitter plan for a live RegionDocument.
     * @param {RegionDocument} regionDoc
     * @param {object|null} [dimensions=null]
     * @param {object|null} [overrideSystem=null]
     * @returns {object|null}
     */
    static computePlanForRegion(regionDoc, dimensions = null, overrideSystem = null) {
        if (!regionDoc) return null;
        const behaviors = Array.from(regionDoc.behaviors?.values?.() ?? regionDoc.behaviors?.contents ?? regionDoc.behaviors ?? []);
        const beh = behaviors.find(b => b?.type === `${MODULE_ID}.waterFX` && !b.disabled);
        if (!beh && !overrideSystem) return null;

        const system = { ...(beh?.system ?? {}), ...(overrideSystem ?? {}) };
        let pointSets = WaterColorSampler.extractPoints(regionDoc);
        if (!pointSets.length) {
            const single = WaterShapeEstimator.extractRegionPoints(regionDoc);
            if (single && single.length >= 6) pointSets = [single];
        }

        const polygons = pointSets
            .filter(pts => Array.isArray(pts) && pts.length >= 6)
            .map(pts => ({ points: pts, holes: Array.isArray(pts.holes) ? pts.holes : [] }));

        const floorMeta = this.#resolveRegionFloor(regionDoc);
        const dims = dimensions || regionDoc.parent?.dimensions || canvas?.dimensions || null;

        return this.computePlanFromPolygons(polygons, system, dims, {
            regionId: regionDoc.id,
            regionName: regionDoc.name || 'Water',
            ...floorMeta
        });
    }

    /**
     * Compute a live preview emitter plan for an unsaved candidate polygon in the Waterline Workbench.
     * @param {object} candidate - { points, holes, estimation }
     * @param {object} [fx={}]
     * @param {string} [archetype='river']
     * @param {string} [waterType='river']
     * @param {object|null} [dimensions=null]
     * @returns {object}
     */
    static computePlanForCandidate(candidate, fx = {}, archetype = 'river', waterType = 'river', dimensions = null) {
        const pts = candidate?.points;
        const polygons = (Array.isArray(pts) && pts.length >= 6)
            ? [{ points: pts, holes: Array.isArray(candidate?.holes) ? candidate.holes : [] }]
            : [];
        const config = {
            ...fx,
            archetype,
            waterType
        };
        return this.computePlanFromPolygons(polygons, config, dimensions || canvas?.dimensions || null, {
            regionId: null,
            regionName: 'Candidate',
            elevation: 0,
            levels: null
        });
    }

    /**
     * Compute emitter coordinates, radii, volumes, and sound keys from polygon geometry.
     * @param {Array<{ points: number[], holes?: number[][] }>} polygons
     * @param {object} [config={}]
     * @param {object|null} [dimensions=null]
     * @param {object} [meta={}]
     * @returns {{
     *   regionId: string|null,
     *   enabled: boolean,
     *   walls: boolean,
     *   reachScale: number,
     *   profileMode: string,
     *   profileKey: string,
     *   profileLabel: string,
     *   soundKey: string,
     *   gridSize: number,
     *   gridDistance: number,
     *   gridUnits: string,
     *   reachSquares: number,
     *   reachDistance: number,
     *   elevation: number,
     *   levels: string[]|null,
     *   emitters: Array<{ x: number, y: number, radius: number, radiusPx: number, radiusSquares: number, volume: number, walls: boolean, soundKey: string, profileKey: string, seedIndex: number }>
     * }}
     */
    static computePlanFromPolygons(polygons, config = {}, dimensions = null, meta = {}) {
        const dims = dimensions || canvas?.dimensions || {
            size: 100,
            distance: 5,
            units: 'ft',
            sceneX: 0,
            sceneY: 0,
            sceneWidth: 4000,
            sceneHeight: 3000
        };

        const gridSize = Math.max(10, Number(dims.size || canvas?.grid?.size || canvas?.scene?.grid?.size) || 100);
        const gridDistance = Math.max(0.1, Number(dims.distance || canvas?.scene?.grid?.distance) || 5);
        const gridUnits = String(dims.units ?? canvas?.scene?.grid?.units ?? 'ft').trim() || 'ft';

        const enabled = Boolean(config?.ambientAudio);
        const walls = Boolean(config?.ambientWalls);
        const reachScale = Math.min(2.0, Math.max(0.5, Number(config?.ambientReachScale) || 1.0));
        const profileMode = (config?.ambientProfile && config.ambientProfile !== 'auto' && WATER_SOUND_PROFILES[config.ambientProfile])
            ? config.ambientProfile
            : 'auto';

        const profileKey = this.resolveProfileKey(config);
        const profile = WATER_SOUND_PROFILES[profileKey] ?? WATER_SOUND_PROFILES.river;
        const { reachSquares, volume } = this.#computeScaledReachAndVolume(profile, config, reachScale);
        const reachDistance = +(reachSquares * gridDistance).toFixed(1);

        const elevation = Number.isFinite(meta.elevation) ? meta.elevation : 0;
        const levels = Array.isArray(meta.levels) && meta.levels.length > 0 ? meta.levels : null;

        if (!Array.isArray(polygons) || polygons.length === 0) {
            return {
                regionId: meta.regionId ?? null,
                enabled,
                walls,
                reachScale,
                profileMode,
                profileKey,
                profileLabel: profile.label,
                soundKey: profile.soundKey,
                gridSize,
                gridDistance,
                gridUnits,
                reachSquares: +reachSquares.toFixed(2),
                reachDistance,
                elevation,
                levels,
                polygons: [],
                emitters: []
            };
        }

        // Always compute geometry even when disabled if caller asks for preview, or return fast when disabled?
        // Computing geometry takes ~1-2ms and lets the Workbench display planned emitter count / preview rings.
        let rawEmitters = [];
        for (const poly of polygons) {
            const polyEmitters = this.#seedSinglePolygon(poly.points, poly.holes ?? [], {
                profile,
                profileKey,
                reachSquares,
                reachScale,
                volume,
                walls,
                gridSize,
                gridDistance,
                dims
            });
            rawEmitters.push(...polyEmitters);
        }

        // Enforce global per-waterbody cap so huge multi-polygon regions stay lightweight
        if (rawEmitters.length > this.MAX_EMITTERS_PER_BODY) {
            rawEmitters = this.#thinEmittersToCap(rawEmitters, this.MAX_EMITTERS_PER_BODY);
        }

        // Deterministic spatial ordering so round-robin audio variations never collide on neighbors
        rawEmitters = this.#orderEmittersSpatially(rawEmitters);

        const emitters = rawEmitters.map((em, idx) => ({
            ...em,
            elevation,
            ...(levels ? { levels } : {}),
            seedIndex: idx
        }));

        return {
            regionId: meta.regionId ?? null,
            enabled,
            walls,
            reachScale,
            profileMode,
            profileKey,
            profileLabel: profile.label,
            soundKey: profile.soundKey,
            gridSize,
            gridDistance,
            gridUnits,
            reachSquares: +reachSquares.toFixed(2),
            reachDistance,
            elevation,
            levels,
            polygons,
            emitters
        };
    }

    static #computeScaledReachAndVolume(profile, config, reachScale) {
        let reach = profile.reachSquares;
        let vol = profile.volume;

        const speed = Number.isFinite(config?.speed) ? config.speed : 1.0;
        const riverWaves = Number.isFinite(config?.riverWaves) ? config.riverWaves : 0.0;
        const shoreWaves = Number.isFinite(config?.shoreWaves) ? config.shoreWaves : 0.2;
        const waterType = String(config?.waterType || '').toLowerCase();

        if (profile.key === 'river') {
            const energy = Math.min(1, Math.max(0, ((speed - 0.95) / 0.65) * 0.6 + riverWaves * 0.4));
            reach += energy * 2.0;
            vol += energy * 0.05;
        } else if (profile.key === 'torrent') {
            const energy = Math.min(1, Math.max(0, (speed - 1.5) * 0.5 + riverWaves * 0.4));
            reach += energy * 2.0;
            vol += energy * 0.05;
        } else if (profile.key === 'coast_surf') {
            const surfEnergy = Math.min(1, Math.max(0, (shoreWaves - 0.45) / 0.45));
            reach += surfEnergy * 2.5;
            vol += surfEnergy * 0.06;
        } else if (profile.key === 'ocean') {
            if (waterType === 'ocean_storm') {
                reach += 3.0;
                vol += 0.08;
            } else if (waterType === 'ocean_calm') {
                reach -= 2.0;
                vol -= 0.06;
            }
        }

        reach = Math.max(2.0, reach * reachScale);
        vol = +Math.min(0.75, Math.max(0.15, vol)).toFixed(2);
        return { reachSquares: reach, volume: vol };
    }

    static #seedSinglePolygon(points, holes, ctx) {
        const {
            profile,
            profileKey,
            reachSquares,
            reachScale,
            volume,
            walls,
            gridSize,
            gridDistance,
            dims
        } = ctx;

        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < points.length; i += 2) {
            const x = points[i];
            const y = points[i + 1];
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }

        const polyW = maxX - minX;
        const polyH = maxY - minY;
        if (polyW < 2 || polyH < 2) return [];

        const maxSpanSquares = Math.max(polyW, polyH) / gridSize;

        // 1. Detect map-edge contact so open-sea borders are treated as continuing water
        const borderSig = MapBorderDetector.detect(points, dims);
        const touches = borderSig.touches;

        // 2. Build padded raster grid in pure JS (fast, deterministic, headless-safe)
        const marginPx = gridSize * 2.0;
        const worldMinX = minX - marginPx;
        const worldMinY = minY - marginPx;
        const worldW = polyW + marginPx * 2;
        const worldH = polyH + marginPx * 2;

        const maxDim = this.MAX_GRID_DIM;
        let gridW, gridH;
        if (worldW >= worldH) {
            gridW = maxDim;
            gridH = Math.max(24, Math.round(maxDim * (worldH / worldW)));
        } else {
            gridH = maxDim;
            gridW = Math.max(24, Math.round(maxDim * (worldW / worldH)));
        }

        const cellW = worldW / gridW;
        const cellH = worldH / gridH;
        const cellSquares = ((cellW + cellH) * 0.5) / gridSize;

        const mask = this.#rasterizePolygonMask(
            points,
            holes,
            worldMinX,
            worldMinY,
            cellW,
            cellH,
            gridW,
            gridH,
            touches,
            dims
        );

        let waterCells = 0;
        let landCells = 0;
        const total = gridW * gridH;
        for (let i = 0; i < total; i++) {
            if (mask[i] === 1) waterCells++;
            else landCells++;
        }

        if (waterCells === 0) return [];
        const hasDryLand = landCells > 0;

        // 3. Compute exact 2D Euclidean Distance Transform to dry land (in grid cells -> grid squares)
        const distCells = hasDryLand ? this.#computeEDT(mask, gridW, gridH, 1) : null;

        // Helper to inspect interior water cells inside the actual polygon bounds (ignoring off-map margin bleed)
        const sceneMinX = Number.isFinite(dims.sceneX) ? dims.sceneX : -Infinity;
        const sceneMinY = Number.isFinite(dims.sceneY) ? dims.sceneY : -Infinity;
        const sceneMaxX = Number.isFinite(dims.sceneWidth) ? (sceneMinX + dims.sceneWidth) : Infinity;
        const sceneMaxY = Number.isFinite(dims.sceneHeight) ? (sceneMinY + dims.sceneHeight) : Infinity;

        const interiorCells = [];
        let maxShoreDistSq = 0;
        let sumWX = 0, sumWY = 0;

        for (let gy = 0; gy < gridH; gy++) {
            const wy = worldMinY + (gy + 0.5) * cellH;
            if (wy < Math.max(minY, sceneMinY) || wy > Math.min(maxY, sceneMaxY)) continue;
            const rowOff = gy * gridW;
            for (let gx = 0; gx < gridW; gx++) {
                const idx = rowOff + gx;
                if (mask[idx] !== 1) continue;
                const wx = worldMinX + (gx + 0.5) * cellW;
                if (wx < Math.max(minX, sceneMinX) || wx > Math.min(maxX, sceneMaxX)) continue;

                const dSq = distCells ? (distCells[idx] * cellSquares) : 999;
                if (dSq > maxShoreDistSq) maxShoreDistSq = dSq;
                sumWX += wx;
                sumWY += wy;
                interiorCells.push({ gx, gy, idx, wx, wy, dSq });
            }
        }

        if (interiorCells.length === 0) return [];

        const meanWX = sumWX / interiorCells.length;
        const meanWY = sumWY / interiorCells.length;

        const makeEmitter = (wx, wy, radiusSquares, emitterProfile = profile, emitterProfileKey = profileKey, emitterVol = volume, insetSquares = 0) => {
            const clampedRadiusSq = Math.max(2.0, +radiusSquares.toFixed(2));
            const radiusUnits = +(clampedRadiusSq * gridDistance).toFixed(1);
            const radiusPx = Math.round(clampedRadiusSq * gridSize);
            const insetPx = Math.round(Math.max(0, insetSquares) * gridSize);
            return {
                x: Math.round(wx),
                y: Math.round(wy),
                radius: radiusUnits,
                radiusPx,
                insetPx,
                radiusSquares: clampedRadiusSq,
                volume: emitterVol,
                walls,
                soundKey: emitterProfile.soundKey,
                profileKey: emitterProfileKey
            };
        };

        // ── Topology 1: Pure Open Ocean (zero dry land anywhere on scene) ───────
        if (!hasDryLand) {
            const oceanProfile = WATER_SOUND_PROFILES.ocean;
            const oceanRadiusSq = Math.max(12.0, oceanProfile.reachSquares * reachScale);
            const spacingPx = oceanRadiusSq * gridSize * 1.30;
            const cols = Math.max(1, Math.min(3, Math.ceil(polyW / spacingPx)));
            const rows = Math.max(1, Math.min(3, Math.ceil(polyH / spacingPx)));
            const out = [];
            for (let r = 0; r < rows; r++) {
                const ty = minY + ((r + 0.5) / rows) * polyH;
                for (let c = 0; c < cols; c++) {
                    const tx = minX + ((c + 0.5) / cols) * polyW;
                    out.push(makeEmitter(tx, ty, oceanRadiusSq, oceanProfile, 'ocean', volume, 0));
                }
            }
            return out;
        }

        // ── Topology 2: Compact Basin (single emitter covers entire body) ───────
        const singleCoverThreshold = (profile.insetSquares + reachSquares) * 1.45;
        if (profile.topology === 'basin' && maxSpanSquares <= singleCoverThreshold * 1.25 || maxSpanSquares <= singleCoverThreshold) {
            let best = interiorCells[0];
            let bestScore = -Infinity;
            for (const c of interiorCells) {
                const centerBias = -Math.hypot(c.wx - meanWX, c.wy - meanWY) / (gridSize * 500);
                const score = c.dSq + centerBias;
                if (score > bestScore) {
                    bestScore = score;
                    best = c;
                }
            }
            const effectiveInset = Math.min(best.dSq, 4.0);
            const radiusSq = effectiveInset + reachSquares;
            return [makeEmitter(best.wx, best.wy, radiusSq, profile, profileKey, volume, effectiveInset)];
        }

        // ── Topology 3: Winding / Forked Channels (river, brook, torrent up to 9 squares wide) ──
        if (profile.topology === 'channel' && maxShoreDistSq <= 4.5) {
            // Identify ridge candidates (local distance maxima along X or Y) so emitters sit on the river spine
            const ridgeCells = [];
            for (const c of interiorCells) {
                const d = distCells[c.idx];
                const left = c.gx > 0 ? distCells[c.idx - 1] : 0;
                const right = c.gx < gridW - 1 ? distCells[c.idx + 1] : 0;
                const up = c.gy > 0 ? distCells[c.idx - gridW] : 0;
                const down = c.gy < gridH - 1 ? distCells[c.idx + gridW] : 0;
                const isRidgeX = d >= left && d >= right;
                const isRidgeY = d >= up && d >= down;
                if (isRidgeX || isRidgeY) {
                    ridgeCells.push(c);
                }
            }

            const pool = ridgeCells.length > 0 ? ridgeCells : interiorCells;
            // Sort by shore distance descending so wide main-channel spine points seed first
            const sorted = pool.slice().sort((a, b) => b.dSq - a.dSq);

            const placed = [];
            const tryPackChannel = (spacingFactor) => {
                placed.length = 0;
                for (const c of sorted) {
                    if (c.dSq < Math.min(0.25, maxShoreDistSq * 0.35)) continue;
                    const localInset = Math.min(c.dSq, 4.5);
                    const radSq = localInset + reachSquares;
                    const minSepPx = radSq * gridSize * spacingFactor;

                    let tooClose = false;
                    for (const p of placed) {
                        const sep = Math.hypot(c.wx - p.x, c.wy - p.y);
                        if (sep < Math.min(minSepPx, p.radiusPx * spacingFactor)) {
                            tooClose = true;
                            break;
                        }
                    }
                    if (!tooClose) {
                        placed.push(makeEmitter(c.wx, c.wy, radSq, profile, profileKey, volume, localInset));
                    }
                }

                // Coverage fill: ensure river tips and tributary branches aren't left beyond 0.92 * R
                for (const c of sorted) {
                    let covered = false;
                    for (const p of placed) {
                        if (Math.hypot(c.wx - p.x, c.wy - p.y) <= p.radiusPx * 0.90) {
                            covered = true;
                            break;
                        }
                    }
                    if (!covered) {
                        const localInset = Math.min(c.dSq, 4.5);
                        const radSq = localInset + reachSquares;
                        placed.push(makeEmitter(c.wx, c.wy, radSq, profile, profileKey, volume, localInset));
                    }
                }
            };

            let spacingFactor = 1.15;
            tryPackChannel(spacingFactor);
            while (placed.length > this.MAX_EMITTERS_PER_BODY && spacingFactor < 2.6) {
                spacingFactor += 0.25;
                tryPackChannel(spacingFactor);
            }
            return placed;
        }

        // ── Topology 4: Shoreline Band + Deep Open-Water Fill (coast, lake, ocean with islands) ──
        const targetInset = Math.min(profile.insetSquares, Math.max(0.6, maxShoreDistSq * 0.75));
        const shoreRadiusSq = targetInset + reachSquares;

        const bandMin = Math.max(0.25, targetInset * 0.35);
        const bandMax = Math.max(targetInset * 1.9, targetInset + 1.5);

        const shoreCandidates = interiorCells
            .filter(c => c.dSq >= bandMin && c.dSq <= bandMax)
            .sort((a, b) => Math.abs(a.dSq - targetInset) - Math.abs(b.dSq - targetInset));

        const deepProfileKey = (profileKey === 'coast_surf' || profileKey === 'coast_gentle') ? 'ocean' : profileKey;
        const deepProfile = WATER_SOUND_PROFILES[deepProfileKey] ?? profile;
        const deepVol = Math.max(0.25, +(volume * 0.92).toFixed(2));
        const deepRadiusSq = Math.max(shoreRadiusSq * 1.25, deepProfile.reachSquares * reachScale);

        const placed = [];
        const packShoreAndDeep = (spacingFactor) => {
            placed.length = 0;
            const shoreMinSepPx = shoreRadiusSq * gridSize * spacingFactor;

            const activeShorePool = shoreCandidates.length > 0 ? shoreCandidates : interiorCells;
            for (const c of activeShorePool) {
                let tooClose = false;
                for (const p of placed) {
                    if (Math.hypot(c.wx - p.x, c.wy - p.y) < shoreMinSepPx) {
                        tooClose = true;
                        break;
                    }
                }
                if (!tooClose) {
                    placed.push(makeEmitter(c.wx, c.wy, shoreRadiusSq, profile, profileKey, volume, c.dSq));
                }
            }

            // Deep-water pass: cover open water far offshore (e.g. ships anchored beyond coastal surf)
            const deepCandidates = interiorCells
                .filter(c => c.dSq > bandMax)
                .sort((a, b) => b.dSq - a.dSq);

            const deepMinSepPx = deepRadiusSq * gridSize * Math.max(1.15, spacingFactor);
            for (const c of deepCandidates) {
                let covered = false;
                for (const p of placed) {
                    if (Math.hypot(c.wx - p.x, c.wy - p.y) < Math.max(p.radiusPx * 0.88, deepMinSepPx * 0.78)) {
                        covered = true;
                        break;
                    }
                }
                if (!covered) {
                    placed.push(makeEmitter(c.wx, c.wy, deepRadiusSq, deepProfile, deepProfileKey, deepVol));
                }
            }
        };

        let spacingFactor = 1.15;
        packShoreAndDeep(spacingFactor);
        while (placed.length > this.MAX_EMITTERS_PER_BODY && spacingFactor < 2.8) {
            spacingFactor += 0.25;
            packShoreAndDeep(spacingFactor);
        }

        return placed;
    }

    /**
     * Pure-JS scanline polygon rasterizer (even-odd fill + hole carving + open-water map border extension).
     */
    static #rasterizePolygonMask(points, holes, worldMinX, worldMinY, cellW, cellH, gridW, gridH, touches, dims) {
        const mask = new Uint8Array(gridW * gridH);

        const fillRing = (ring, val) => {
            if (!Array.isArray(ring) || ring.length < 6) return;
            const n = Math.floor(ring.length / 2);
            const xHits = [];

            for (let gy = 0; gy < gridH; gy++) {
                const wy = worldMinY + (gy + 0.5) * cellH;
                xHits.length = 0;

                for (let i = 0, j = n - 1; i < n; j = i++) {
                    const xi = ring[i * 2], yi = ring[i * 2 + 1];
                    const xj = ring[j * 2], yj = ring[j * 2 + 1];
                    if ((yi > wy) !== (yj > wy)) {
                        const xInt = xi + ((wy - yi) * (xj - xi)) / (yj - yi);
                        xHits.push(xInt);
                    }
                }

                if (xHits.length < 2) continue;
                xHits.sort((a, b) => a - b);

                const rowOff = gy * gridW;
                for (let k = 0; k + 1 < xHits.length; k += 2) {
                    const gx0 = Math.max(0, Math.ceil((xHits[k] - worldMinX) / cellW - 0.5));
                    const gx1 = Math.min(gridW - 1, Math.floor((xHits[k + 1] - worldMinX) / cellW - 0.5));
                    for (let gx = gx0; gx <= gx1; gx++) {
                        mask[rowOff + gx] = val;
                    }
                }
            }
        };

        fillRing(points, 1);
        if (Array.isArray(holes)) {
            for (const hole of holes) {
                fillRing(hole, 0);
            }
        }

        // Extend touched map borders across the outer margin so map frame crops aren't treated as dry beaches
        if (touches?.count > 0 && dims) {
            const sX = dims.sceneX ?? 0;
            const sY = dims.sceneY ?? 0;
            const sW = dims.sceneWidth ?? 4000;
            const sH = dims.sceneHeight ?? 3000;
            const band = Math.max(cellW * 1.5, cellH * 1.5, Math.min(sW, sH) * 0.02);

            const leftInnerX = sX + band;
            const rightInnerX = sX + sW - band;
            const topInnerY = sY + band;
            const bottomInnerY = sY + sH - band;

            const leftCol = Math.min(gridW - 1, Math.max(0, Math.round((leftInnerX - worldMinX) / cellW)));
            const rightCol = Math.min(gridW - 1, Math.max(0, Math.round((rightInnerX - worldMinX) / cellW)));
            const topRow = Math.min(gridH - 1, Math.max(0, Math.round((topInnerY - worldMinY) / cellH)));
            const bottomRow = Math.min(gridH - 1, Math.max(0, Math.round((bottomInnerY - worldMinY) / cellH)));

            if (touches.left) {
                for (let gy = 0; gy < gridH; gy++) {
                    const v = mask[gy * gridW + leftCol];
                    if (v === 1) {
                        for (let gx = 0; gx < leftCol; gx++) mask[gy * gridW + gx] = 1;
                    }
                }
            }
            if (touches.right) {
                for (let gy = 0; gy < gridH; gy++) {
                    const v = mask[gy * gridW + rightCol];
                    if (v === 1) {
                        for (let gx = rightCol + 1; gx < gridW; gx++) mask[gy * gridW + gx] = 1;
                    }
                }
            }
            if (touches.top) {
                for (let gx = 0; gx < gridW; gx++) {
                    const v = mask[topRow * gridW + gx];
                    if (v === 1) {
                        for (let gy = 0; gy < topRow; gy++) mask[gy * gridW + gx] = 1;
                    }
                }
            }
            if (touches.bottom) {
                for (let gx = 0; gx < gridW; gx++) {
                    const v = mask[bottomRow * gridW + gx];
                    if (v === 1) {
                        for (let gy = bottomRow + 1; gy < gridH; gy++) mask[gy * gridW + gx] = 1;
                    }
                }
            }
        }

        return mask;
    }

    /**
     * Exact 2D Euclidean Distance Transform in O(N) time (Felzenszwalb-Huttenlocher).
     */
    static #computeEDT(mask, w, h, foregroundVal) {
        const INF = 1e9;
        const total = w * h;
        const dist = new Float32Array(total);

        for (let i = 0; i < total; i++) {
            dist[i] = (mask[i] === foregroundVal) ? INF : 0;
        }

        const maxDim = Math.max(w, h);
        const f = new Float64Array(maxDim);
        const d = new Float64Array(maxDim);
        const v = new Int32Array(maxDim);
        const z = new Float64Array(maxDim + 1);

        for (let x = 0; x < w; x++) {
            for (let y = 0; y < h; y++) f[y] = dist[y * w + x];
            let k = 0;
            v[0] = 0;
            z[0] = -INF;
            z[1] = INF;
            for (let q = 1; q < h; q++) {
                let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
                while (s <= z[k]) {
                    k--;
                    s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
                }
                k++;
                v[k] = q;
                z[k] = s;
                z[k + 1] = INF;
            }
            k = 0;
            for (let q = 0; q < h; q++) {
                while (z[k + 1] < q) k++;
                const dy = q - v[k];
                d[q] = dy * dy + f[v[k]];
            }
            for (let y = 0; y < h; y++) dist[y * w + x] = d[y];
        }

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) f[x] = dist[y * w + x];
            let k = 0;
            v[0] = 0;
            z[0] = -INF;
            z[1] = INF;
            for (let q = 1; q < w; q++) {
                let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
                while (s <= z[k]) {
                    k--;
                    s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
                }
                k++;
                v[k] = q;
                z[k] = s;
                z[k + 1] = INF;
            }
            k = 0;
            for (let q = 0; q < w; q++) {
                while (z[k + 1] < q) k++;
                const dx = q - v[k];
                d[q] = dx * dx + f[v[k]];
            }
            for (let x = 0; x < w; x++) {
                const sqDist = d[x];
                dist[y * w + x] = sqDist >= INF ? maxDim : Math.sqrt(sqDist);
            }
        }

        return dist;
    }

    static #thinEmittersToCap(emitters, cap) {
        if (emitters.length <= cap) return emitters;
        // Farthest-point sampling from largest-radius seed preserves spatial spread across disjoint pools
        const sorted = emitters.slice().sort((a, b) => b.radiusPx - a.radiusPx);
        const chosen = [sorted[0]];
        const used = new Set([0]);

        while (chosen.length < cap) {
            let bestIdx = -1;
            let bestMinDist = -1;
            for (let i = 0; i < sorted.length; i++) {
                if (used.has(i)) continue;
                let minD = Infinity;
                for (const c of chosen) {
                    const d = Math.hypot(sorted[i].x - c.x, sorted[i].y - c.y);
                    if (d < minD) minD = d;
                }
                if (minD > bestMinDist) {
                    bestMinDist = minD;
                    bestIdx = i;
                }
            }
            if (bestIdx < 0) break;
            used.add(bestIdx);
            chosen.push(sorted[bestIdx]);
        }
        return chosen;
    }

    static #orderEmittersSpatially(emitters) {
        if (emitters.length <= 2) return emitters;
        let meanX = 0, meanY = 0;
        for (const e of emitters) {
            meanX += e.x;
            meanY += e.y;
        }
        meanX /= emitters.length;
        meanY /= emitters.length;

        let varXX = 0, varYY = 0, covXY = 0;
        for (const e of emitters) {
            const dx = e.x - meanX;
            const dy = e.y - meanY;
            varXX += dx * dx;
            varYY += dy * dy;
            covXY += dx * dy;
        }
        const axisAngle = 0.5 * Math.atan2(2 * covXY, varXX - varYY);
        const ax = Math.cos(axisAngle);
        const ay = Math.sin(axisAngle);

        return emitters.slice().sort((a, b) => {
            const pa = (a.x - meanX) * ax + (a.y - meanY) * ay;
            const pb = (b.x - meanX) * ax + (b.y - meanY) * ay;
            return pa - pb;
        });
    }

    static #resolveRegionFloor(regionDoc) {
        let elevation = 0;
        const rElev = regionDoc?.elevation;
        if (typeof rElev === 'number' && Number.isFinite(rElev)) {
            elevation = rElev;
        } else if (rElev && typeof rElev === 'object') {
            if (Number.isFinite(rElev.top) && rElev.top <= 0) {
                elevation = rElev.top;
            } else if (Number.isFinite(rElev.bottom)) {
                elevation = rElev.bottom;
            } else if (Number.isFinite(rElev.top)) {
                elevation = rElev.top;
            }
        }

        let levels = null;
        const rawLevels = regionDoc?.levels;
        if (rawLevels instanceof Set || Array.isArray(rawLevels)) {
            const arr = Array.from(rawLevels).filter(l => typeof l === 'string' && l.length > 0);
            if (arr.length > 0) levels = arr;
        } else if (typeof regionDoc?.level === 'string' && regionDoc.level.length > 0) {
            levels = [regionDoc.level];
        }

        return { elevation, levels };
    }
}
