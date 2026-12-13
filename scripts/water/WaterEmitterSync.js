import { MODULE_ID } from '../data/moduleId.js';

/**
 * WaterEmitterSync
 * Reconciles native Foundry AmbientSound embedded documents on canvas.scene.sounds
 * directly from Waterline emitter plans when Ionrift Resonance is not actively
 * managing scene emitters. Preserves any audio path manually assigned by the GM
 * on Foundry's Ambient Sounds layer while keeping coordinates, audible reach,
 * wall occlusion, and elevation synchronized with the waterbody.
 */
export class WaterEmitterSync {
    /** @type {Promise<void>} */
    static #queue = Promise.resolve();

    /**
     * Reconcile native AmbientSound documents for a specific region or the entire scene.
     * @param {object} params
     * @param {Scene|null} params.scene
     * @param {string|null} [params.regionId=null]
     * @param {boolean} [params.forceReseed=false]
     * @param {(regionDoc: object) => object|null} params.getEmitterPlan
     * @returns {Promise<void>}
     */
    static reconcile({ scene, regionId = null, forceReseed = false, getEmitterPlan }) {
        WaterEmitterSync.#queue = WaterEmitterSync.#queue
            .then(() => WaterEmitterSync.#run({ scene, regionId, forceReseed, getEmitterPlan }))
            .catch(err => {
                console.warn('Waterline | Native AmbientSound sync failed:', err);
            });
        return WaterEmitterSync.#queue;
    }

    static get pending() {
        return WaterEmitterSync.#queue;
    }

    static async #run({ scene, regionId, forceReseed, getEmitterPlan }) {
        if (!globalThis.game?.user?.isGM || !scene || !scene.sounds) return;
        if (typeof scene.createEmbeddedDocuments !== 'function') return;
        if (typeof getEmitterPlan !== 'function') return;

        const regionsCol = scene.regions;
        const allRegions = Array.from(regionsCol?.values?.() ?? regionsCol?.contents ?? regionsCol ?? []);
        const toCreate = [];
        const toUpdate = [];
        const toDeleteSet = new Set();

        if (regionId) {
            const regionDoc = typeof regionsCol?.get === 'function'
                ? regionsCol.get(regionId)
                : allRegions.find(r => r?.id === regionId) ?? null;
            const plan = regionDoc ? getEmitterPlan(regionDoc) : null;
            WaterEmitterSync.#collectRegionDiff(scene, regionId, plan, forceReseed, {
                toCreate,
                toUpdate,
                toDeleteSet
            });
        } else {
            const activeRegionIds = new Set();
            for (const regionDoc of allRegions) {
                if (!regionDoc?.id) continue;
                activeRegionIds.add(regionDoc.id);
                const plan = getEmitterPlan(regionDoc);
                WaterEmitterSync.#collectRegionDiff(scene, regionDoc.id, plan, forceReseed, {
                    toCreate,
                    toUpdate,
                    toDeleteSet
                });
            }

            const allSounds = Array.from(scene.sounds?.values?.() ?? scene.sounds?.contents ?? scene.sounds ?? []);
            for (const soundDoc of allSounds) {
                const ownerRegionId = WaterEmitterSync.#getEmitterRegionId(soundDoc);
                if (!ownerRegionId) continue;
                const sid = soundDoc.id ?? soundDoc._id;
                if (sid && !activeRegionIds.has(ownerRegionId)) {
                    toDeleteSet.add(sid);
                }
            }
        }

        const validDeletes = Array.from(toDeleteSet).filter(
            id => Boolean(id) && (typeof scene.sounds?.has !== 'function' || scene.sounds.has(id))
        );

        let changed = false;
        if (validDeletes.length > 0 && typeof scene.deleteEmbeddedDocuments === 'function') {
            await scene.deleteEmbeddedDocuments('AmbientSound', validDeletes);
            changed = true;
        }
        if (toUpdate.length > 0 && typeof scene.updateEmbeddedDocuments === 'function') {
            await scene.updateEmbeddedDocuments('AmbientSound', toUpdate);
            changed = true;
        }
        if (toCreate.length > 0 && typeof scene.createEmbeddedDocuments === 'function') {
            await scene.createEmbeddedDocuments('AmbientSound', toCreate);
            changed = true;
        }

        if (changed) {
            globalThis.canvas?.perception?.update?.({ refreshSounds: true });
            globalThis.canvas?.sounds?.refresh?.();
        }
    }

    static #getEmitterRegionId(soundDoc) {
        const wlFlags = soundDoc?.flags?.[MODULE_ID];
        if (wlFlags?.isWaterlineEmitter && wlFlags.regionId) return wlFlags.regionId;
        const resFlags = soundDoc?.flags?.['ionrift-resonance'];
        if (resFlags?.isWaterlineEmitter && resFlags.waterlineRegionId) return resFlags.waterlineRegionId;
        return null;
    }

    static #getSeedIndex(soundDoc) {
        return soundDoc?.flags?.[MODULE_ID]?.seedIndex
            ?? soundDoc?.flags?.['ionrift-resonance']?.seedIndex
            ?? 0;
    }

    static #collectRegionDiff(scene, regionId, plan, forceReseed, buckets) {
        const { toCreate, toUpdate, toDeleteSet } = buckets;
        const allSounds = Array.from(scene.sounds?.values?.() ?? scene.sounds?.contents ?? scene.sounds ?? []);
        const existing = allSounds
            .filter(s => WaterEmitterSync.#getEmitterRegionId(s) === regionId)
            .sort((a, b) => WaterEmitterSync.#getSeedIndex(a) - WaterEmitterSync.#getSeedIndex(b));

        if (!plan || !plan.enabled || !Array.isArray(plan.emitters) || plan.emitters.length === 0) {
            for (const s of existing) {
                const sid = s.id ?? s._id;
                if (sid) toDeleteSet.add(sid);
            }
            return;
        }

        if (forceReseed && existing.length > 0) {
            for (const s of existing) {
                const sid = s.id ?? s._id;
                if (sid) toDeleteSet.add(sid);
            }
            for (let i = 0; i < plan.emitters.length; i++) {
                const preservedPath = existing[i]?.path || '';
                toCreate.push(WaterEmitterSync.#buildEmitterDoc(regionId, plan.emitters[i], preservedPath, i));
            }
            return;
        }

        for (let i = 0; i < plan.emitters.length; i++) {
            const em = plan.emitters[i];
            const current = existing[i] ?? null;
            if (!current) {
                toCreate.push(WaterEmitterSync.#buildEmitterDoc(regionId, em, '', i));
                continue;
            }

            const curId = current.id ?? current._id;
            const targetElev = Number.isFinite(em.elevation) ? em.elevation : 0;
            const targetWalls = Boolean(em.walls);
            const curWlFlags = current.flags?.[MODULE_ID] ?? {};

            const needsPosUpdate = Math.abs((current.x ?? 0) - em.x) > 1 || Math.abs((current.y ?? 0) - em.y) > 1;
            const needsRadiusUpdate = Math.abs((Number(current.radius) || 0) - em.radius) > 0.2;
            const needsVolumeUpdate = Math.abs((Number(current.volume) ?? 0.5) - em.volume) > 0.01;
            const needsWallsUpdate = Boolean(current.walls) !== targetWalls;
            const needsElevUpdate = (Number(current.elevation) || 0) !== targetElev;
            const needsFlagUpdate = curWlFlags.soundKey !== em.soundKey || curWlFlags.seedIndex !== i;

            if (needsPosUpdate || needsRadiusUpdate || needsVolumeUpdate || needsWallsUpdate || needsElevUpdate || needsFlagUpdate) {
                const patch = {
                    _id: curId,
                    x: em.x,
                    y: em.y,
                    radius: em.radius,
                    volume: em.volume,
                    walls: targetWalls,
                    elevation: targetElev,
                    flags: WaterEmitterSync.#buildFlags(regionId, em, i, Boolean(current.flags?.['ionrift-resonance']?.managedPath))
                };
                if (Array.isArray(em.levels) && em.levels.length > 0) {
                    patch.levels = em.levels;
                }
                toUpdate.push(patch);
            }
        }

        for (let i = plan.emitters.length; i < existing.length; i++) {
            const sid = existing[i].id ?? existing[i]._id;
            if (sid) toDeleteSet.add(sid);
        }
    }

    static #buildFlags(regionId, em, seedIndex, managedPath = false) {
        return {
            [MODULE_ID]: {
                isWaterlineEmitter: true,
                regionId,
                seedIndex,
                soundKey: em.soundKey,
                profileKey: em.profileKey
            },
            'ionrift-resonance': {
                isWaterlineEmitter: true,
                waterlineRegionId: regionId,
                seedIndex,
                soundKey: em.soundKey,
                profileKey: em.profileKey,
                managedPath
            }
        };
    }

    static #buildEmitterDoc(regionId, em, path, seedIndex) {
        const doc = {
            path: path || '',
            x: em.x,
            y: em.y,
            radius: em.radius,
            easing: true,
            walls: Boolean(em.walls),
            repeat: true,
            volume: em.volume,
            elevation: Number.isFinite(em.elevation) ? em.elevation : 0,
            flags: WaterEmitterSync.#buildFlags(regionId, em, seedIndex, false)
        };
        if (Array.isArray(em.levels) && em.levels.length > 0) {
            doc.levels = em.levels;
        }
        return doc;
    }
}
