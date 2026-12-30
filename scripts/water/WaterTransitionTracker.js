import { WaterManager, isDocOnActiveLevel } from './WaterManager.js';

export const WATERLINE_HOOKS = Object.freeze({
    TOKEN_ENTERED_WATER: 'ionrift.waterline.tokenEnteredWater',
    TOKEN_EXITED_WATER: 'ionrift.waterline.tokenExitedWater'
});

/**
 * Tracks settled token occupancy inside Waterline polygons and emits decoupled
 * spatial entry and exit hooks (`ionrift.waterline.tokenEnteredWater` / `tokenExitedWater`).
 *
 * Evaluates committed `TokenDocument` coordinates on `updateToken` so 60Hz drag
 * previews and slide animations on `refreshToken` never trigger false transitions.
 */
export class WaterTransitionTracker {
    /** @type {Map<string, Set<string>>} tokenId -> occupied regionIds */
    static #occupiedByToken = new Map();

    /**
     * Seed current water occupancy silently on scene readiness without firing entry hooks.
     */
    static init() {
        WaterTransitionTracker.#occupiedByToken.clear();
        if (!WaterManager.hasActiveZones) return;

        const tokens = globalThis.canvas?.tokens?.placeables
            ?? globalThis.canvas?.scene?.tokens?.contents
            ?? [];

        for (const entry of tokens) {
            const tokenDoc = entry?.document ?? entry;
            const tokenId = tokenDoc?.id ?? tokenDoc?._id ?? entry?.id;
            if (!tokenId || !isDocOnActiveLevel(tokenDoc)) continue;

            const center = WaterTransitionTracker.resolveCommittedCenter(tokenDoc);
            if (!center) continue;

            const regions = WaterManager.getTokenWaterRegions(tokenDoc, center.x, center.y);
            if (regions.length > 0) {
                WaterTransitionTracker.#occupiedByToken.set(tokenId, new Set(regions));
            }
        }
    }

    /**
     * Clear tracked occupancy on scene teardown.
     */
    static destroy() {
        WaterTransitionTracker.#occupiedByToken.clear();
    }

    /**
     * Read the set of water region IDs currently occupied by a token.
     * @param {string} tokenId
     * @returns {string[]}
     */
    static getOccupiedRegions(tokenId) {
        const set = WaterTransitionTracker.#occupiedByToken.get(tokenId);
        return set ? Array.from(set) : [];
    }

    /**
     * Compute token center in world pixels from committed `TokenDocument` fields
     * (rather than animated PIXI placeable position, which lags behind `updateToken`).
     * @param {TokenDocument|object} tokenDoc
     * @param {object|null} [changes=null]
     * @returns {{ x: number, y: number }|null}
     */
    static resolveCommittedCenter(tokenDoc, changes = null) {
        if (!tokenDoc) return null;
        const x = Number(changes?.x ?? tokenDoc.x);
        const y = Number(changes?.y ?? tokenDoc.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

        const gridSize = Number(globalThis.canvas?.grid?.size ?? globalThis.canvas?.dimensions?.size ?? 100) || 100;
        const widthUnits = Number(changes?.width ?? tokenDoc.width ?? 1) || 1;
        const heightUnits = Number(changes?.height ?? tokenDoc.height ?? 1) || 1;

        return {
            x: x + (widthUnits * gridSize) * 0.5,
            y: y + (heightUnits * gridSize) * 0.5
        };
    }

    /**
     * Evaluate a committed token document update and emit entry/exit hooks for any region delta.
     * @param {TokenDocument|object} tokenDoc
     * @param {object|null} [changes=null]
     * @returns {{ entered: string[], exited: string[] }}
     */
    static onTokenUpdate(tokenDoc, changes = null) {
        const tokenId = tokenDoc?.id ?? tokenDoc?._id;
        if (!tokenId) return { entered: [], exited: [] };

        if (changes && !WaterTransitionTracker.#isSpatialOrPolicyChange(changes)) {
            return { entered: [], exited: [] };
        }

        const prevSet = WaterTransitionTracker.#occupiedByToken.get(tokenId) ?? new Set();
        let nextRegions = [];

        if (isDocOnActiveLevel(tokenDoc)) {
            const center = WaterTransitionTracker.resolveCommittedCenter(tokenDoc, changes);
            if (center) {
                const elev = changes?.elevation !== undefined ? Number(changes.elevation) : undefined;
                nextRegions = WaterManager.getTokenWaterRegions(tokenDoc, center.x, center.y, elev, changes);
            }
        }

        const nextSet = new Set(nextRegions);
        const entered = [];
        const exited = [];

        for (const regionId of prevSet) {
            if (!nextSet.has(regionId)) exited.push(regionId);
        }
        for (const regionId of nextSet) {
            if (!prevSet.has(regionId)) entered.push(regionId);
        }

        if (nextSet.size > 0) {
            WaterTransitionTracker.#occupiedByToken.set(tokenId, nextSet);
        } else {
            WaterTransitionTracker.#occupiedByToken.delete(tokenId);
        }

        if (exited.length === 0 && entered.length === 0) {
            return { entered, exited };
        }

        const actorId = tokenDoc.actor?.id ?? tokenDoc.actorId ?? null;
        const sceneId = tokenDoc.parent?.id ?? globalThis.canvas?.scene?.id ?? null;

        for (const regionId of exited) {
            globalThis.Hooks?.callAll?.(WATERLINE_HOOKS.TOKEN_EXITED_WATER, {
                actorId,
                tokenId,
                sceneId,
                regionId
            });
        }

        for (const regionId of entered) {
            globalThis.Hooks?.callAll?.(WATERLINE_HOOKS.TOKEN_ENTERED_WATER, {
                actorId,
                tokenId,
                sceneId,
                regionId
            });
        }

        return { entered, exited };
    }

    /**
     * Remove a deleted token from tracking without firing exit hooks for despawned placeables.
     * @param {TokenDocument|object} tokenDoc
     */
    static onTokenDelete(tokenDoc) {
        const tokenId = tokenDoc?.id ?? tokenDoc?._id;
        if (tokenId) WaterTransitionTracker.#occupiedByToken.delete(tokenId);
    }

    static #isSpatialOrPolicyChange(changes) {
        if (!changes || typeof changes !== 'object') return false;
        if (
            'x' in changes
            || 'y' in changes
            || 'width' in changes
            || 'height' in changes
            || 'elevation' in changes
            || 'hidden' in changes
            || 'movementAction' in changes
            || 'movement' in changes
            || 'flags' in changes
        ) {
            return true;
        }
        if (globalThis.foundry?.utils?.flattenObject) {
            const flat = globalThis.foundry.utils.flattenObject(changes);
            return Object.keys(flat).some(k =>
                k === 'x'
                || k === 'y'
                || k === 'elevation'
                || k === 'hidden'
                || k === 'movementAction'
                || k.endsWith('.x')
                || k.endsWith('.y')
                || k.includes('noRipple')
            );
        }
        return false;
    }
}
