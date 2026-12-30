import { WaterManager } from './water/WaterManager.js';
import { WakeManager } from './water/WakeManager.js';
import { WaterTransitionTracker } from './water/WaterTransitionTracker.js';
import { WAKE_TUNING_DEFAULTS } from './water/WakeTuning.js';
import { WaterlineStudioApp } from './apps/WaterlineStudioApp.js';
import { MODULE_ID } from './data/moduleId.js';
import { createWaterlineContext } from './composition/createWaterlineContext.js';

// ---------------------------------------------------------------
// Register the Water FX behavior type at module load time.
// This MUST happen before Game.initializeDocuments() runs, which
// validates embedded RegionBehavior types during Scene._initialize.
// The init hook fires AFTER document initialization in v14, so
// registration inside a hook is too late - scenes with existing
// waterFX behaviors would fail validation and be purged.
// ---------------------------------------------------------------
try {
    WaterManager.registerBehavior();
} catch (err) {
    console.error('Ionrift Waterline | Behavior registration failed at module load:', err);
}

globalThis.WaterManager = WaterManager;
globalThis.WakeManager = WakeManager;

// ---------------------------------------------------------------
// Init: Register settings and remaining hooks
// ---------------------------------------------------------------
Hooks.once('init', async () => {
    createWaterlineContext();
    // Register Handlebars template for studio and partials
    const loader = foundry.applications?.handlebars?.loadTemplates ?? globalThis.loadTemplates;
    if (loader) {
        await loader([
            `modules/${MODULE_ID}/templates/studio.hbs`,
            `modules/${MODULE_ID}/templates/parts/deck-zones.hbs`,
            `modules/${MODULE_ID}/templates/parts/hero-controls.hbs`,
            `modules/${MODULE_ID}/templates/parts/tab-wakes.hbs`,
            `modules/${MODULE_ID}/templates/parts/advanced-drawer.hbs`
        ]);
    }

    // ── Hidden / world settings ──────────────────────────────────────────────
    game.settings.register(MODULE_ID, 'waterCustomPresets', {
        scope: 'world',
        config: false,
        type: Object,
        default: {}
    });

    // world-scope: GM sets tuning once; Foundry broadcasts to all connected clients automatically
    game.settings.register(MODULE_ID, 'wakeTuning', {
        scope: 'world',
        config: false,
        type: Object,
        default: foundry.utils.deepClone(WAKE_TUNING_DEFAULTS)
    });

    // ── Body: module-specific config ─────────────────────────────────────────
    game.settings.register(MODULE_ID, 'enableTokenWake', {
        name: game.i18n.localize('IonriftWaterline.SettingsEnableTokenWake'),
        hint: game.i18n.localize('IonriftWaterline.SettingsEnableTokenWakeHint'),
        scope: 'client',
        config: false,
        type: Boolean,
        default: true
    });

    game.settings.registerMenu(MODULE_ID, 'rippleTuning', {
        name: game.i18n.localize('IonriftWaterline.SettingsRippleTuning'),
        label: game.i18n.localize('IonriftWaterline.SettingsRippleTuningLabel'),
        hint: game.i18n.localize('IonriftWaterline.SettingsRippleTuningHint'),
        icon: 'fas fa-water',
        type: class extends FormApplication {
            render() { WaterlineStudioApp.show(); return this; }
            async _updateObject() {}
            get template() { return ''; }
        },
        restricted: true   // GM only -- players see the effect but cannot adjust it
    });

    game.settings.register(MODULE_ID, 'autoSeedAmbientSounds', {
        name: game.i18n.localize('IonriftWaterline.SettingsAutoSeedSounds'),
        hint: game.i18n.localize('IonriftWaterline.SettingsAutoSeedSoundsHint'),
        scope: 'world',
        config: true,
        type: Boolean,
        default: true
    });

    // ── Footer: SettingsLayout wires Discord, Wiki, and places debug last ─────
    const SettingsLayout = game.ionrift?.library?.SettingsLayout;
    SettingsLayout?.registerFooter(MODULE_ID, {
        wiki: 'https://github.com/ionrift-gm/ionrift-waterline/wiki'
    });

    // debug must be registered after registerFooter so injectLayout places it in the footer zone
    game.settings.register(MODULE_ID, 'debug', {
        name: game.i18n.localize('IonriftWaterline.SettingsDebug'),
        hint: game.i18n.localize('IonriftWaterline.SettingsDebugHint'),
        scope: 'client',
        config: false,
        type: Boolean,
        default: false
    });
});

// GM-local change (dialog fires this hook after every slider adjustment)
Hooks.on(`${MODULE_ID}.wakeTuningChanged`, () => WakeManager.onWakeTuningChanged());

// World-setting sync: fires on ALL clients when the GM saves wakeTuning to the server.
// Ensures players automatically adopt the GM's tuning without any action on their part.
Hooks.on('updateSetting', (setting) => {
    if (setting?.key === `${MODULE_ID}.wakeTuning`) {
        WakeManager.onWakeTuningChanged();
    }
});
// ---------------------------------------------------------------
// Scene Controls: Waterline on the Regions palette.
// ---------------------------------------------------------------
Hooks.on('getSceneControlButtons', (controls) => {
    if (!game.user.isGM) return;

    const isV13 = !Array.isArray(controls);

    if (isV13) {
        // Inject Waterline into the regions control group
        if (controls.regions?.tools) {
            controls.regions.tools['waterline-studio'] = {
                name: 'waterline-studio',
                title: game.i18n.localize('IonriftWaterline.SettingsWaterlineStudio'),
                icon: 'fas fa-water',
                order: 20,
                button: true,
                onClick: () => WaterlineStudioApp.show({ tab: 'water' }),
                onChange: () => {}
            };
        }
    } else {
        // v12: inject Waterline into the regions control
        const regionsControl = controls.find(c => c.name === 'regions');
        if (regionsControl?.tools) {
            regionsControl.tools.push(
                { name: 'waterline-studio', title: game.i18n.localize('IonriftWaterline.SettingsWaterlineStudio'),
                  icon: 'fas fa-water', onClick: () => WaterlineStudioApp.show({ tab: 'water' }), button: true }
            );
        }
    }
});

// ---------------------------------------------------------------
// Canvas Ready: Initialize water manager and render water regions
// ---------------------------------------------------------------
// Start compiling the water shader in the background while the scene loads
Hooks.on('canvasInit', (cnv) => WaterManager.prepareShader(cnv?.scene));

Hooks.on('canvasReady', async () => {
    WaterlineStudioApp.closeIfOpen();
    WaterManager.clearSampledColorCache?.();
    WaterManager.init();
    await WaterManager.refreshAll();
    WakeManager.init();
    WaterTransitionTracker.init();
    WaterManager.notifyAudioPlanChanged(null);
});

Hooks.on('canvasTearDown', () => {
    WaterlineStudioApp.closeIfOpen();
    WaterTransitionTracker.destroy();
    WakeManager.destroy();
    WaterManager.destroyAll();
    WaterManager.clearSampledColorCache?.();
});

// ---------------------------------------------------------------
// Region & Behavior Updates: Re-render water when anything changes
// ---------------------------------------------------------------
Hooks.on('updateRegion', (regionDoc, changes) => {
    const app = WaterlineStudioApp._instance;
    const isGeometryChange = Boolean(changes?.shapes || changes?.flags?.[MODULE_ID]?.holes);
    const isElevationChange = Boolean(changes?.elevation !== undefined || changes?.levels !== undefined);
    if (isGeometryChange || isElevationChange) {
        WaterManager.notifyAudioPlanChanged(regionDoc?.id ?? null);
    }
    if (app?.isSavingFX) return;
    if (isGeometryChange || isElevationChange) {
        WaterManager.debouncedRefresh();
    }
    if (changes?.name !== undefined || isGeometryChange) {
        app?.render();
    }
});
Hooks.on('createRegion', (regionDoc) => {
    WaterManager.debouncedRefresh();
    const app = WaterlineStudioApp._instance;
    if (app) {
        const behaviors = Array.from(regionDoc?.behaviors?.values?.() ?? regionDoc?.behaviors ?? []);
        if (regionDoc?.id && !behaviors.some(b => b.type === `${MODULE_ID}.waterFX`)) {
            app.selectedUnattachedRegionId = regionDoc.id;
        }
        app.render();
    }
});
Hooks.on('deleteRegion', (regionDoc) => {
    WaterManager.debouncedRefresh();
    WaterManager.notifyAudioPlanChanged(regionDoc?.id ?? null);
    WaterlineStudioApp._instance?.render();
});
Hooks.on('refreshRegion', (placeable) => WaterlineStudioApp.onRefreshRegion(placeable));

// Behavior CRUD
Hooks.on('createRegionBehavior', (behaviorDoc) => {
    WaterManager.debouncedRefresh();
    if (behaviorDoc?.type === `${MODULE_ID}.waterFX`) {
        WaterManager.notifyAudioPlanChanged(behaviorDoc.parent?.id ?? null);
    }
});
Hooks.on('updateRegionBehavior', (behaviorDoc, changes) => WaterManager.onUpdateBehavior(behaviorDoc, changes));
Hooks.on('deleteRegionBehavior', (behaviorDoc) => {
    WaterManager.debouncedRefresh();
    if (behaviorDoc?.type === `${MODULE_ID}.waterFX`) {
        WaterManager.notifyAudioPlanChanged(behaviorDoc.parent?.id ?? null);
    }
});

// ---------------------------------------------------------------
// Canvas Region Selection: Sync active region in Waterline Studio
// ---------------------------------------------------------------
Hooks.on('controlRegion', (placeable, controlled) => {
    if (!controlled || !game.user.isGM) return;
    const app = WaterlineStudioApp._instance;
    if (!app) return;
    if (app.sampler?.isActive || app.sampler?.editingRegionId) return;
    const region = placeable.document;
    const regionId = region?.id;
    if (!regionId) return;
    const behaviors = Array.from(region.behaviors?.values?.() ?? region.behaviors ?? []);
    if (behaviors.some(b => b.type === `${MODULE_ID}.waterFX`)) {
        if (regionId !== app.activeRegionId) {
            app.loadRegion(regionId);
        }
    } else if (app.regionPickActive) {
        void app.adoptRegion(regionId);
    } else if (app.selectedUnattachedRegionId !== regionId) {
        app.selectedUnattachedRegionId = regionId;
        app.render();
    }
});

// ---------------------------------------------------------------
// Token Movement: Emit water wake ripples & settled transition hooks
// ---------------------------------------------------------------
Hooks.on('updateToken', (tokenDoc, changes) => {
    WakeManager.onTokenUpdate(tokenDoc, changes);
    WaterTransitionTracker.onTokenUpdate(tokenDoc, changes);
});
Hooks.on('deleteToken', (tokenDoc) => WaterTransitionTracker.onTokenDelete(tokenDoc));
Hooks.on('refreshToken', (token) => WakeManager.onTokenRefresh(token));

// ---------------------------------------------------------------
// Token Config: inject "No water ripples" toggle on Identity tab
// ---------------------------------------------------------------
Hooks.on('renderTokenConfig', (app, html) => {
    const tokenDoc = app.document ?? app.object?.document ?? app.object;
    if (!tokenDoc) return;

    // Normalise: v13 passes a plain Element; v12 passes a jQuery object
    const root = html instanceof Element ? html : html[0];
    if (!root) return;

    const checked = tokenDoc?.getFlag?.(MODULE_ID, 'noRipple') ?? false;

    const fieldHtml = `
        <div class="form-group">
            <label>${game.i18n.localize('IonriftWaterline.tokenConfig.noRippleLabel')}</label>
            <div class="form-fields">
                <input type="checkbox" name="flags.${MODULE_ID}.noRipple" ${checked ? 'checked' : ''} />
            </div>
            <p class="hint">${game.i18n.localize('IonriftWaterline.tokenConfig.noRippleHint')}</p>
        </div>`;

    // .tab[data-tab="identity"] targets the content panel; nav links share data-tab but lack .tab class
    const target = root.querySelector('.tab[data-tab="identity"]')
        ?? root.querySelector('section[data-tab="identity"]')
        ?? root.querySelector('form');
    if (target) target.insertAdjacentHTML('beforeend', fieldHtml);

    app.setPosition?.({ height: 'auto' });
});
