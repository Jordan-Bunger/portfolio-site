/**
 * UnderfluidSliceScene (v4) — 3-Zone Underfluid Basin + Isolated 3D Crystalline Nexus Safe Zone,
 * Interactive 3D Audiovisual 5-Spoke Skill Lattice + Synergy Hyperedges,
 * 4-Stage XENOGLOSS Decoding + Archivist NPC, Sequential Translator Relay Voiceover,
 * Endless Depth Scaling (Depth I -> II -> III...) & Dual Any%/Depth+ TAS Speedruns
 */

import * as THREE from 'three';
import { createTurbidityParticles } from './shaders/underfluidShaders.js';
import { UnderfluidAudio } from './audio/underfluidAudio.js';
import { XenoLangEngine } from './audio/xenolangAudio.js';
import { VoiceoverEngine } from './audio/voiceoverEngine.js';
import { InputController } from './systems/InputController.js';
import { FluidPhysics } from './systems/FluidPhysics.js';
import { LevelEnvironment } from './systems/LevelEnvironment.js';
import { TriBiomeAtollEnvironment, BIOME_PALETTES } from './systems/TriBiomeAtollEnvironment.js';
import {
  ATOLL_LANDMARKS,
  SANCTUARY_SPAWN_POS,
  ZONE2_LANDMARKS,
  getAtollZoneLabel,
  isInSanctuarySafeZone,
  isInZone2,
} from './systems/AtollWorldMath.js';
import { getCodexEntryIdForEntity } from './data/codexCatalog.js';
import { GamepadUiNavigator } from './systems/GamepadUiNavigator.js';
import { FractureChasmEnvironment, ZONE2_PALETTE } from './systems/FractureChasmEnvironment.js';
import { KhorVexisBoss, createZone2Enemies } from './entities/Zone2Entities.js';
import { visitorStream } from '../../services/visitorStream.js';
import { HelperDroneSquad } from './systems/HelperDroneSquad.js';
import { rollBiomeLootDrop } from './systems/RpgEvolutionSystem.js';
import { DrosteFluidPortal } from './systems/DrosteFluidPortal.js';
import { CombatSystem } from './systems/CombatSystem.js';
import { TutorialGuide, NEXUS_VOICE_LINES } from './systems/TutorialGuide.js';
import { CombatBot } from './systems/CombatBot.js';
import { ProgressionStore, getDepthModifiers } from './systems/ProgressionStore.js';
import { NexusRealm } from './systems/NexusRealm.js';
import { Level0TutorialRealm } from './systems/Level0TutorialRealm.js';
import { achievements } from '../../services/achievements.js';
import { SkillLattice3D } from './systems/SkillLattice3D.js';
import { SilicatePlayer } from './entities/SilicatePlayer.js';
import { AlienFlora } from './entities/AlienFlora.js';
import { AlienFauna } from './entities/AlienFauna.js';
import {
  BasaltSentinel,
  MagmaGeode,
  PrismWeaver,
  ShardStalker,
} from './entities/HostileLithics.js';
import { BossLeviathan } from './entities/BossLeviathan.js';
import {
  LivingBiomeFauna,
  createTriBiomeStrongholdEnemies,
} from './entities/TriBiomeEcology.js';
import { ApexSovereignBoss } from './entities/ApexSovereignBoss.js';
import { SliceHUD } from './ui/SliceHUD.js';
import { LoadoutSanctuaryDrawer } from './ui/LoadoutSanctuaryDrawer.js';
import { TitleScreenOverlay } from './ui/TitleScreenOverlay.js';
import { PauseOptionsModal } from './ui/PauseOptionsModal.js';
import { CodexModal } from './ui/CodexModal.js';
import { WorldMapModal } from './ui/WorldMapModal.js';
import { WorldMarkersOverlay } from './ui/WorldMarkersOverlay.js';

const DEFAULT_TUNING = Object.freeze({
  linearDrag: 2.45,
  dashSpeed: 24.5,
  telegraphScale: 1.0,
  parryWindow: 0.36,
  fogDensity: 0.017,
  lookSensitivity: 1.0,
});

const ASSIST_PRESETS = Object.freeze({
  explorer: {
    id: 'explorer',
    label: 'EXPLORER ASSIST',
    desc: 'Explorer Assist · 50% incoming damage · 1.45× dodge i-frames · 0.48s parry · 1.35× telegraphs',
    damageTakenScale: 0.5,
    iframeScale: 1.45,
    telegraphScale: 1.35,
    parryWindow: 0.48,
  },
  classic: {
    id: 'classic',
    label: 'SOULS CLASSIC',
    desc: 'Classic Souls balance · 100% damage · 0.36s parry · 1.0× telegraphs',
    damageTakenScale: 1.0,
    iframeScale: 1.0,
    telegraphScale: 1.0,
    parryWindow: 0.36,
  },
  hard: {
    id: 'hard',
    label: 'ABYSSAL HARD',
    desc: 'Abyssal Challenge · 125% incoming damage · 0.26s parry · 0.85× faster telegraphs',
    damageTakenScale: 1.25,
    iframeScale: 0.9,
    telegraphScale: 0.85,
    parryWindow: 0.26,
  },
});

const WORLD_BG_HEX = 0x04121d;
const NEXUS_BG_HEX = 0x051a2b;

export class UnderfluidSliceScene {
  constructor({ width, height, onExitToGames, onSetBloomStrength, onSetGraphicsQuality } = {}) {
    this.sceneName = 'SilicateUnderfluid';
    this.ownsInput = true;
    this.hidePortfolioChrome = true;
    this.isolatePortfolioAesthetic = true;
    this.isUnlistedScene = false;
    this.onExitToGames = typeof onExitToGames === 'function' ? onExitToGames : null;
    this.onSetBloomStrength = typeof onSetBloomStrength === 'function' ? onSetBloomStrength : null;
    this.onSetGraphicsQuality = typeof onSetGraphicsQuality === 'function' ? onSetGraphicsQuality : null;

    this.onTitleScreen = true;
    this.codexRevealAll = false;
    this._reducedMotion = false;
    this._playtimeAccumSec = 0;
    this._encounterCheckAccum = 0;
    this._lastPracticeHitId = 0;
    this._deathSequenceTimer = 0;
    this._deathOrigin = new THREE.Vector3();
    this._shallowsKills = 0;
    this._hasShownLootHint = false;
    this._combatMusicCooldown = 0;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(WORLD_BG_HEX);
    this.scene.fog = new THREE.FogExp2(WORLD_BG_HEX, DEFAULT_TUNING.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      64,
      this.viewportWidth / this.viewportHeight,
      0.1,
      165
    );

    this.tuning = { ...DEFAULT_TUNING };
    this.assistPreset = 'classic';
    this.damageTakenScale = 1.0;
    this._parryCueCooldown = 0;
    this.paused = false;
    this.activeRealm = 'world'; // 'tutorial' | 'world' | 'nexus'
    this.waypointModalOpen = false;
    this._conduitFractureActive = false;
    this._conduitFracturePos = new THREE.Vector3(0, -0.4, -44);
    this._welcomedNexus = false;
    this._archivistLineIdx = 0;

    // Persistent progression & RPG stats store
    this.progression = new ProgressionStore();

    // Isolated world container (toggled mutually exclusive with NexusRealm inside the single SceneManager scene!)
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);

    // Abyssal + Tri-Biome dynamic lighting rig (inside worldRoot)
    this.worldAmbientLight = new THREE.AmbientLight(0x38bdf8, 0.56);
    this.worldRoot.add(this.worldAmbientLight);
    this.worldSunLight = new THREE.DirectionalLight(0x7dd3fc, 1.38);
    this.worldSunLight.position.set(16, 48, 18);
    this.worldRoot.add(this.worldSunLight);
    const trenchRim = new THREE.DirectionalLight(0x14b8a6, 0.72);
    trenchRim.position.set(-10, -6, -24);
    this.worldRoot.add(trenchRim);

    // Core subsystems
    this.input = new InputController();
    this.audio = new UnderfluidAudio();
    this.physics = new FluidPhysics();
    this.environment = new LevelEnvironment();
    this.worldRoot.add(this.environment.group);

    // Seamless Land + Air Atoll Biomes & Fluid Surface Membrane + Interconnected Zone 2 (Fracture Chasm)
    this.atollEnv = new TriBiomeAtollEnvironment();
    this.worldRoot.add(this.atollEnv.group);

    this.chasmEnv = new FractureChasmEnvironment();
    this.worldRoot.add(this.chasmEnv.group);
    this.allUpdrafts = [
      ...this.environment.updrafts,
      ...this.atollEnv.updrafts,
      ...this.chasmEnv.updrafts,
    ];
    this.allWorldColliders = [...this.environment.colliders, ...this.chasmEnv.colliders];

    // 3-Slot Typed Helper Drone Squad (Bulwark / Striker / Siphon)
    this.droneSquad = new HelperDroneSquad(this.scene);

    this.turbidity = createTurbidityParticles(540, 48, 26);
    this.turbidity.points.position.z = -18;
    this.worldRoot.add(this.turbidity.points);

    // Player & Combat stay on root scene so they render cleanly in both World and Crystalline Nexus
    this.player = new SilicatePlayer(this.scene);
    this.player.shards = this.progression.state.shards;
    this.scene.add(this.player.group);

    this.flora = new AlienFlora();
    this.worldRoot.add(this.flora.group);

    this.fauna = new AlienFauna();
    this.worldRoot.add(this.fauna.group);

    this.livingFauna = new LivingBiomeFauna();
    this.worldRoot.add(this.livingFauna.group);

    this.standardEnemies = [
      new ShardStalker({ id: 'stalker-1', homePos: new THREE.Vector3(-8.5, -1.2, -2.5) }),
      new ShardStalker({ id: 'stalker-2', homePos: new THREE.Vector3(8.5, 0.8, -3.5) }),
      new PrismWeaver({
        id: 'weaver-1',
        homePos: new THREE.Vector3(11.2, 4.4, -14.5),
        worldScene: this.worldRoot,
      }),
      new MagmaGeode({ id: 'geode-1', homePos: new THREE.Vector3(-9.5, -3.4, -15.5) }),
      new BasaltSentinel({ id: 'sentinel-1', homePos: new THREE.Vector3(0.0, 7.6, -13.5) }),
    ];
    for (const e of this.standardEnemies) {
      this.worldRoot.add(e.group);
    }

    // 2-Phase Boss in the Abyssal Cathedral (z = -46)
    this.boss = new BossLeviathan({
      worldScene: this.worldRoot,
      homePos: new THREE.Vector3(0, 1.5, -46),
      onPhaseChange: (phase) => {
        this.physics.bossArenaLocked = true;
        this.environment.setBossArenaState({ locked: true, phase2: phase === 2 });
        this.audio.setBossMusicPhase(phase);
        if (phase === 1) {
          this.hud.flashBanner('VEX-KHAR, THE PIEZO-CONDUIT AWAKENS', 2500);
          visitorStream.recordDemoEvent('demo_boss_engage', { force: true });
          this._recordCodexEncounter(this.boss);
        } else {
          this.xenolang.speak('boss', 'phase2', { priority: true });
          this.hud.flashBanner('PHASE II · RESONANT OVERDRIVE', 2400);
        }
      },
      onDefeated: () => {
        this.physics.bossArenaLocked = false;
        this.environment.setBossArenaState({ locked: false, phase2: false });
        this.audio.setBossMusicPhase(0);
        this.audio.playBossDefeatedChord();
        this.xenolang.speak('boss', 'defeated', { priority: true });
        visitorStream.recordDemoEvent('demo_boss_defeat', { force: true });
        this._recordCodexDefeat(this.boss);
        setTimeout(() => this.xenolang.speak('player', 'victory', { priority: true }), 1400);

        const isAnyBaseTas = this.bot.mode === 'tas' && this.bot.tasCategory === 'any';
        if (!isAnyBaseTas) {
          const depth = this.progression.state.currentDepth;
          const reward = this.progression.recordBossDefeat(depth);
          this.progression.markZone2Unlocked();
          this.physics.zone2Unlocked = true;
          this.chasmEnv.setSealOpen(true);
          const unlockedStriker = this.progression.unlockDrone('striker');
          this.droneSquad.setUnlockedDrones(this.progression.state.unlockedDrones);
          if (unlockedStriker) {
            this.hud.showToast('✦ DRONE UNLOCKED: STRIKER-02', 'Offense Interceptor joined your squad!', '#38bdf8');
          }
          this.progression.setShards(this.player.shards);
          this._spawnConduitFracture();
          this.hud.flashBanner(
            `CONDUIT FRACTURED · ZONE 2 RIFT SEAL SHATTERED · STRIKER-02 UNLOCKED!`,
            4000
          );
        } else {
          this.hud.flashBanner('ANY% BASE TAS COMPLETE · HEIR OF SILICA FRACTURED!', 3200);
        }
      },
    });
    this.worldRoot.add(this.boss.group);

    // Land, Air & Abyssal Vent Stronghold Guardians + 3-Phase Cross-Biome Apex Sovereign
    this.biomeEnemies = createTriBiomeStrongholdEnemies(this.worldRoot);
    for (const e of this.biomeEnemies) {
      this.worldRoot.add(e.group);
    }

    this.apexBoss = new ApexSovereignBoss({
      worldScene: this.worldRoot,
      onPhaseChange: (phase, biome) => {
        this.audio.setBossMusicPhase(phase >= 2 ? 2 : 1);
        const phaseMsg =
          phase === 1
            ? 'AETHER-KHAR AWAKENS · PHASE I (ABYSSAL FLUID)'
            : phase === 2
            ? 'AETHER-KHAR BREACHES ONTO LAND · PHASE II (CALDERA TERRACE)'
            : 'AETHER-KHAR ASCENDS TO STRATOSPHERE · PHASE III (SKY SPIRE)';
        this.hud.flashBanner(phaseMsg, 2800);
        if (phase === 1) {
          visitorStream.recordDemoEvent('demo_boss_engage', { force: true });
          this._recordCodexEncounter(this.apexBoss);
        }
      },
      onDefeated: () => {
        this.audio.setBossMusicPhase(0);
        this.audio.playBossDefeatedChord();
        visitorStream.recordDemoEvent('demo_boss_defeat', { force: true });
        this._recordCodexDefeat(this.apexBoss);
        this.progression.markApexDefeated();
        this.progression.addBiomeLoot({
          essenceKey: 'hydro',
          essenceAmt: 60,
          catalystKey: 'abyssal_pearl',
          catalystAmt: 2,
        });
        this.progression.addBiomeLoot({
          essenceKey: 'lithic',
          essenceAmt: 60,
          catalystKey: 'caldera_shard',
          catalystAmt: 2,
        });
        this.progression.addBiomeLoot({
          essenceKey: 'aero',
          essenceAmt: 60,
          catalystKey: 'tempest_crystal',
          catalystAmt: 2,
        });
        this.player.shards += this.apexBoss.shardReward;
        this.progression.setShards(this.player.shards);
        this.hud.flashBanner(
          'TRI-BIOME SOVEREIGN VANQUISHED · +1 BOSS CORE & ALL CATALYSTS!',
          4200
        );
      },
    });
    this.worldRoot.add(this.apexBoss.group);

    // Interconnected Zone 2: The Fracture Chasm Lethal Hostiles & 3-Phase Boss KHOR-VEXIS
    this.zone2Enemies = createZone2Enemies(this.worldRoot);
    for (const z2e of this.zone2Enemies) {
      this.worldRoot.add(z2e.group);
    }

    this.khorVexis = new KhorVexisBoss({
      worldScene: this.worldRoot,
      onPhaseChange: (phase) => {
        this.physics.zone2BossLocked = true;
        if (phase === 1) {
          visitorStream.recordDemoEvent('demo_boss_engage', { force: true });
          this._recordCodexEncounter(this.khorVexis);
          this.hud.flashBanner('KHOR-VEXIS, THE ABYSSAL ARBITER AWAKENS', 2800);
        } else if (phase === 2) {
          this.hud.flashBanner('KHOR-VEXIS · PHASE II — ARBITRAL FURY', 2400);
        } else {
          this.hud.flashBanner('KHOR-VEXIS · PHASE III — SOVEREIGN JUDGEMENT', 2600);
        }
      },
      onDefeated: () => {
        this.physics.zone2BossLocked = false;
        this.audio.playBossDefeatedChord();
        visitorStream.recordDemoEvent('demo_boss_defeat', { force: true });
        this._recordCodexDefeat(this.khorVexis);
        this.progression.markKhorVexisDefeated();
        this.player.shards += this.khorVexis.shardReward;
        this.progression.setShards(this.player.shards);
        this.hud.flashBanner(
          'ARBITER VANQUISHED · +1 BOSS CORE & +2600 RESONANCE SHARDS!',
          4200
        );
      },
    });
    this.worldRoot.add(this.khorVexis.group);

    this.allCombatTargets = [
      ...this.standardEnemies,
      this.boss,
      ...this.biomeEnemies,
      this.apexBoss,
      ...this.zone2Enemies,
      this.khorVexis,
    ];

    // Golden Conduit Fracture Portal (spawns in Abyssal Cathedral after Vex-Khar defeat)
    this._buildConduitFracturePortal();

    // Live-Camera Reusable 3D Droste Strange-Loop Portal
    this.portal = new DrosteFluidPortal({
      entryPos: new THREE.Vector3(-7.6, -2.4, 3.2),
      exitPos: new THREE.Vector3(0.0, 9.2, -8.2),
      radius: 2.35,
      scaleFactor: 0.14,
      onTraverse: ({ depth, chainCount }) => {
        this.audio.playPortalLoop();
        this.xenolang.speak('player', 'loop', { cooldownMs: 3200 });
        this.input.rumble({ duration: 160, weak: 0.45, strong: 0.55 });
        this.player.resetTrails(this.physics.position);
        const stats = this._getActiveDerivedStats();
        if (stats.synergyResonantEcho && this.player.counterResonanceTimer > 0) {
          this.player.counterResonanceTimer += 1.5;
        }
        const tag = chainCount >= 1 ? ` · CHAIN ×${chainCount + 1}` : '';
        this.hud.flashBanner(`DROSTE STRANGE LOOP · DEPTH ${depth}${tag}`, 1500);
        if (this.tutorial.recordEvent('drosteLoop')) {
          this._onTutorialCompleted();
        }
      },
      onEnemyLured: (enemy) => {
        this.audio.playPortalLoop();
        this.xenolang.speak('stalker', 'stagger', { cooldownMs: 2200 });
        this.combat.spawnFractureBurst(enemy.position, 0x22f3e8, 16);
        this.hud.flashBanner(`${enemy.name} DROSTE-FOLDED & STAGGERED!`, 1800);
      },
      onCacheUnlocked: () => {
        this.audio.playAttune();
        this.hud.flashBanner('DEPTH-2 RESONANCE CACHE UNSEALED ABOVE SANCTUARY!', 2400);
      },
    });
    this.worldRoot.add(this.portal.group);

    // Isolated 3D Safe Zone (*The Crystalline Nexus*) + Standalone Level 0 Calibration Chamber
    this.nexusRealm = new NexusRealm();
    this.scene.add(this.nexusRealm.group);

    this.level0Realm = new Level0TutorialRealm();
    this.scene.add(this.level0Realm.group);

    this.skillLattice = new SkillLattice3D({
      progressionStore: this.progression,
      audio: this.audio,
      onSelectionChange: (snap) => this.hud.updateSkillInspector(snap),
      onUnlock: (res) => {
        this.player.shards = this.progression.state.shards;
        this._syncActiveStatsToEntities();
        this.input.rumble({ duration: 180, weak: 0.45, strong: 0.72 });
        if (res.newlyLitSynergies?.length) {
          const names = res.newlyLitSynergies.map((s) => s.name).join(' + ');
          this.hud.flashBanner(`✦ SYNERGY HYPEREDGE LIT: ${names}!`, 2600);
        } else if (res.node) {
          this.hud.flashBanner(`ATTUNED: ${res.node.title}`, 1700);
        }
      },
      onClose: () => {
        this.input.uiModalOpen = this.waypointModalOpen;
        this.hud.updateSkillInspector({ isOpen: false });
      },
    });
    this.nexusRealm.skillLatticeMount.add(this.skillLattice.group);

    this.combat = new CombatSystem(this.scene);
    this.tutorial = new TutorialGuide();
    if (this.progression.state.nexusUnlocked) {
      this.tutorial.skip();
    }
    this.bot = new CombatBot();

    // Distinct Synthetic Silicon-Based Alien Languages Engine with 4-stage XENOGLOSS decoding
    this.xenolang = new XenoLangEngine(this.audio, {
      getXenoglossRank: () => this._getActiveDerivedStats().xenoglossRank,
      onCounterResonance: () => {
        const stats = this._getActiveDerivedStats();
        const dur = stats.synergyResonantEcho ? 4.7 : 3.2;
        this.player.triggerCounterResonance(dur);
      },
      onSubtitle: (payload) => {
        this.hud.showSubtitle(payload);
        // Split-channel voiceover: at XENOGLOSS Rank 2+, optionally speak decoded Archivist/Boss lore
        if (
          payload.xenoglossRank >= 2 &&
          (payload.speciesId === 'archivist' || payload.speciesId === 'boss')
        ) {
          const spoken = payload.deepLore || payload.intent;
          if (spoken) this.voiceover?.speakDecodedCue(spoken, payload.xenoglossRank);
        }
      },
    });

    // Sequential Translator Relay Spoken Tutorial Engine
    this.voiceover = new VoiceoverEngine({
      audio: this.audio,
      xenolang: this.xenolang,
      getLocale: () => this.progression.state.locale,
      getVoiceMode: () => this.progression.state.voiceMode,
    });

    this.hud = new SliceHUD({
      initialTuning: this.tuning,
      onExit: () => this.onExitToGames?.(),
      onTuningChange: (key, val) => this._applyTuning(key, val),
      onResetTuning: () => this._resetTuning(),
      onToggleTutorial: () => {
        const on = this.tutorial.toggle();
        if (on && !this.tutorial.completed) this._speakCurrentTutorialStep();
      },
      onOpenLoadout: () => this._toggleLoadoutDrawer(),
      onOpenCodex: () => this._openCodexModal(),
      onOpenMap: () => this._openWorldMap(),
      onOpenOptions: () => this._openPauseOptions({ tab: 'audio' }),
      onCycleDroneStance: () => this._cycleDroneStance(),
      onTriggerDroneCombo: () => this._triggerDroneCombo(),
      onSkipTutorial: () => {
        this.tutorial.skip();
        if (this.activeRealm === 'tutorial') {
          this.exitLevel0ToWorld({ skipped: true });
        } else {
          this._onTutorialCompleted(true);
        }
      },
      onRestartTutorial: () => {
        this.enterLevel0Tutorial();
      },
      onCycleBotMode: () => this._cycleBotMode(),
      onStopBotMode: () => this._restoreHumanControl(),
      onRestartTas: () => this._startFreshTasRun(),
      onSetTasSpeed: (sp) => {
        this.bot.timeScale = sp;
      },
      onSetTasCategory: (cat) => {
        this.bot.setTasCategory(cat);
        if (this.bot.mode === 'tas') this._startFreshTasRun();
      },
      onWarpToBoss: () => this._warpToBossArena(),
      onTogglePause: () => {
        if (this.pauseOptions?.isOpen) {
          this.pauseOptions.close();
        } else {
          this._openPauseOptions({ tab: 'audio' });
        }
      },
      onEnterNexus: () => {
        if (this.activeRealm === 'nexus') {
          this.exitNexusToZone('shallows');
        } else {
          this.enterNexus();
        }
      },
      onCycleVoiceMode: () => {
        const next = this.progression.cycleVoiceMode();
        this.voiceover.cancel();
        const labels = {
          relay: 'VOICE: TRANSLATOR RELAY (ALIEN + VOICE)',
          alien: 'VOICE: ALIEN CONLANG ONLY',
          off: 'VOICEOVER MUTED',
        };
        this.hud.flashBanner(labels[next] || next.toUpperCase(), 1400);
      },
      onSetLocale: (loc) => {
        this.progression.setLocale(loc);
        if (this.tutorial.enabled && !this.tutorial.completed) {
          this._speakCurrentTutorialStep();
        }
      },
      onSkillUnlock: () => this.skillLattice.attemptUnlockSelected(),
      onSkillRespec: () => {
        const res = this.skillLattice.performRespec();
        this.player.shards = this.progression.state.shards;
        this._syncActiveStatsToEntities();
        this.hud.flashBanner(
          `LATTICE RESPEC · REFUNDED ✦ ${res.refundedShards} & ❖ ${res.refundedCores}`,
          2000
        );
      },
      onSkillClose: () => this.skillLattice.close(),
      onWaypointTravel: (dest) => this._handleWaypointTravel(dest),
      onSelectDepth: (delta) => {
        const next = this.progression.setCurrentDepth(this.progression.state.currentDepth + delta);
        this._syncActiveStatsToEntities();
        this._refreshWaypointModal();
        this.hud.flashBanner(`SELECTED ${getDepthModifiers(next).label}`, 1200);
      },
      onWaypointClose: () => this._closeWaypointModal(),
      onApplyPreset: (presetId) => this._applyAssistPreset(presetId),
      onSandboxGrant: () => {
        this.progression.addShards(1500);
        this.progression.state.bossCores += 2;
        this.progression.addBiomeLoot({ essenceKey: 'hydro', essenceAmt: 120, catalystKey: 'abyssal_pearl', catalystAmt: 4 });
        this.progression.addBiomeLoot({ essenceKey: 'lithic', essenceAmt: 120, catalystKey: 'caldera_shard', catalystAmt: 4 });
        this.progression.addBiomeLoot({ essenceKey: 'aero', essenceAmt: 120, catalystKey: 'tempest_crystal', catalystAmt: 4 });
        this.progression.unlockNexus();
        this.progression._save();
        this.player.shards = this.progression.state.shards;
        this.skillLattice.refreshVisuals();
        if (this.skillLattice.isOpen) {
          this.hud.updateSkillInspector(this.skillLattice.getSelectionSnapshot());
        }
        if (this.loadoutDrawer?.isOpen) {
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
        this.audio.playAttune();
        this.hud.flashBanner('SANDBOX GRANT · +1500✦, +2 CORES, ALL ESSENCE & CATALYSTS!', 2400);
      },
      onSandboxHeal: () => {
        this.player.restoreFull();
        this.droneSquad.restoreAllFull(this.physics.position);
        this.audio.playShardPickup();
        this.hud.flashBanner('CHASSIS & HELPER DRONES RESTORED TO 100%', 1500);
      },
      onSandboxResetProfile: () => {
        this.progression.resetProfile();
        this.player.shards = 0;
        this._syncActiveStatsToEntities();
        this.skillLattice.refreshVisuals();
        if (this.skillLattice.isOpen) {
          this.hud.updateSkillInspector(this.skillLattice.getSelectionSnapshot());
        }
        this.hud.flashBanner('PROFILE RESET TO LEVEL-0 BASELINE', 1800);
      },
    });

    // Sanctuary RPG Loadout, Hybrid Evolution, Crafting & 3-Slot Save Drawer ([I])
    this.loadoutDrawer = new LoadoutSanctuaryDrawer({
      onClose: () => {
        this._syncModalInputFlag();
      },
      onUnlockTrait: (traitId) => {
        const res = this.progression.unlockEvolutionTrait(traitId);
        if (res.ok) {
          this._syncActiveStatsToEntities();
          this.audio.playAttune();
          this.hud.flashBanner(`EVOLVED: ${res.trait.name}`, 2000);
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
      },
      onToggleTrait: (traitId) => {
        const res = this.progression.toggleEvolutionSlot(traitId);
        if (res.ok) {
          this._syncActiveStatsToEntities();
          this.audio.playFloraChime(1.4);
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
      },
      onEquipItem: (uid) => {
        const res = this.progression.equipItem(uid);
        if (res.ok) {
          this._syncActiveStatsToEntities();
          this.audio.playShardPickup();
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
      },
      onSocketCore: (uid, coreId) => {
        const res = this.progression.socketCoreIntoItem(uid, coreId);
        if (res.ok) {
          this._syncActiveStatsToEntities();
          this.audio.playAttune();
          this.hud.flashBanner(`SOCKETED CORE INTO ${res.item.name}`, 1800);
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
      },
      onCraftGear: (catalogId) => {
        const res = this.progression.craftGearItem(catalogId);
        if (res.ok) {
          this.player.shards = this.progression.state.shards;
          this._syncActiveStatsToEntities();
          this.audio.playAttune();
          this.hud.flashBanner(`FORGED & EQUIPPED: ${res.item.name}`, 2200);
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
      },
      onCraftCore: (coreId) => {
        const res = this.progression.craftSocketCore(coreId);
        if (res.ok) {
          this.player.shards = this.progression.state.shards;
          this.audio.playShardPickup();
          this.hud.flashBanner(`FORGED SOCKET CORE: ${res.core.name}`, 1800);
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
      },
      onUpgradeDrone: (droneId) => {
        const res = this.progression.upgradeDroneTier(droneId);
        if (res.ok) {
          this.player.shards = this.progression.state.shards;
          this._syncActiveStatsToEntities();
          this.droneSquad.restoreAllFull(this.physics.position);
          this.audio.playDroneTelemetry(false);
          this.hud.flashBanner(`${droneId.toUpperCase()} UPGRADED TO TIER ${res.tier}!`, 2000);
          this.loadoutDrawer.update(this._getLoadoutSnapshot());
        }
      },
      onSwitchSaveSlot: (slot) => {
        this.progression.switchSaveSlot(slot);
        this.player.shards = this.progression.state.shards;
        this._syncActiveStatsToEntities();
        this.audio.playFloraChime(1.2);
        this.hud.flashBanner(`LOADED SAVE SLOT 0${slot}`, 1600);
        this.loadoutDrawer.update(this._getLoadoutSnapshot());
      },
      onTeleportBiome: (key) => this._teleportToBiomeLandmark(key),
    });

    // Live 3D Title Screen, Unified Pause/Options Modal, Progressive 3D Codex, 3D World Map, Gamepad UI & World Markers
    this.worldMarkers = new WorldMarkersOverlay();
    this.gamepadNav = new GamepadUiNavigator();

    this.worldMap = new WorldMapModal({
      onClose: () => {
        this._syncModalInputFlag();
      },
    });

    this.codexModal = new CodexModal({
      onClose: () => {
        this._syncModalInputFlag();
        if (this.onTitleScreen) {
          this.titleScreen.refresh({
            slots: this.progression.getSaveSlotSummaries(),
            activeSlot: this.progression.saveSlot,
            codexStats: this.progression.getCodexProgress(),
            musicActive: this.audio._titleThemeActive,
          });
        }
      },
      onToggleRevealAll: () => {
        this.codexRevealAll = !this.codexRevealAll;
        this.codexModal.update({ revealAll: this.codexRevealAll });
        if (this.pauseOptions?.isOpen) {
          this.pauseOptions.update(this._getPauseOptionsSnapshot());
        }
      },
    });

    this.pauseOptions = new PauseOptionsModal({
      onResume: () => {
        this.paused = false;
        this._syncModalInputFlag();
      },
      onDeployLevel1: () => {
        const wasComplete =
          this.tutorial.completed ||
          (this.tutorial.stepIndex >= 14 && this.tutorial._openedLoadout);
        this.tutorial.skip();
        this.exitLevel0ToWorld({ skipped: !wasComplete });
      },
      onReturnToTitle: () => {
        this._saveCurrentProgress(false);
        this._showTitleScreen();
      },
      onExitToPortfolio: () => this.onExitToGames?.(),
      onOptionsChange: (patch) => {
        const next = this.progression.updateOptions(patch);
        this._applyGameOptions(next);
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onResetOptions: () => {
        const next = this.progression.resetOptions();
        this._applyGameOptions(next);
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onCycleVoiceMode: () => {
        this.progression.cycleVoiceMode();
        this.voiceover.cancel();
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onSetLocale: (loc) => {
        this.progression.setLocale(loc);
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onManualSave: () => {
        this._saveCurrentProgress(true);
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onLoadSlot: (slot) => {
        this._loadSlotAndStart(slot, { stayInMenu: this.onTitleScreen });
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onDeleteSlot: (slot) => {
        this.progression.deleteSlot(slot);
        this.player.shards = this.progression.state.shards;
        this._syncActiveStatsToEntities();
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
        if (this.onTitleScreen) {
          this.titleScreen.refresh({
            slots: this.progression.getSaveSlotSummaries(),
            activeSlot: this.progression.saveSlot,
            codexStats: this.progression.getCodexProgress(),
          });
        }
      },
      onExportSlot: (slot) => this.progression.exportSlotJson(slot),
      onImportSlot: (rawJson) => {
        const res = this.progression.importSlotJson(this.progression.saveSlot, rawJson);
        if (res.ok) {
          this.player.shards = this.progression.state.shards;
          this._syncActiveStatsToEntities();
          this.pauseOptions.update(this._getPauseOptionsSnapshot());
        }
        return res;
      },
      onToggleTutorial: () => {
        const on = this.tutorial.toggle();
        if (on && !this.tutorial.completed && !this.onTitleScreen) this._speakCurrentTutorialStep();
      },
      onCycleBotMode: () => {
        if (this.onTitleScreen) {
          this._beginPlayFromTitle({ watchAiDemo: true });
        } else {
          this._cycleBotMode();
          this.pauseOptions.update(this._getPauseOptionsSnapshot());
        }
      },
      onWarpToBoss: () => {
        if (this.onTitleScreen) this._beginPlayFromTitle();
        this._warpToBossArena();
      },
      onWarpToZone2: () => {
        if (this.onTitleScreen) this._beginPlayFromTitle();
        this._warpToZone2();
      },
      onUnlockAllDrones: () => {
        this.progression.unlockAllDrones();
        this.droneSquad.setUnlockedDrones(this.progression.state.unlockedDrones);
        this.droneSquad.restoreAllFull(this.physics.position);
        this.hud.showToast('✦ ALL DRONES DEPLOYED', 'Bulwark, Striker & Siphon online', '#5eead4');
      },
      onEnterNexus: () => {
        if (this.onTitleScreen) this._beginPlayFromTitle();
        this.progression.unlockNexus();
        this.enterNexus();
      },
      onSandboxGrant: () => {
        this.hud.callbacks.onSandboxGrant?.();
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onSandboxHeal: () => {
        this.hud.callbacks.onSandboxHeal?.();
      },
      onToggleCodexRevealAll: () => {
        this.codexRevealAll = !this.codexRevealAll;
        this.codexModal.update({ revealAll: this.codexRevealAll });
        this.pauseOptions.update(this._getPauseOptionsSnapshot());
      },
      onTuningChange: (key, val) => {
        this._applyTuning(key, val);
      },
    });

    this.titleScreen = new TitleScreenOverlay({
      onFirstInteraction: () => {
        if (this.onTitleScreen && !this.audio._titleThemeActive) {
          const started = this.audio.startTitleTheme();
          if (started) this.titleScreen.setMusicActive(true);
        }
      },
      onContinue: (slot) => {
        this.audio.playUiClick(true);
        this._loadSlotAndStart(slot, { stayInMenu: false });
      },
      onNewGame: () => {
        this.audio.playUiClick(true);
        this.progression.resetProfile();
        this.player.shards = 0;
        this._syncActiveStatsToEntities();
        this._beginPlayFromTitle({ freshSpawn: true, startInLevel0: true });
      },
      onStartTutorial: () => {
        this.audio.playUiClick(true);
        this._beginPlayFromTitle({ freshSpawn: false, startInLevel0: true });
      },
      onLoadSlot: (slot) => {
        this.audio.playUiClick(true);
        this._loadSlotAndStart(slot, { stayInMenu: false });
      },
      onDeleteSlot: (slot) => {
        this.audio.playUiClick(false);
        this.progression.deleteSlot(slot);
        this.player.shards = this.progression.state.shards;
        this._syncActiveStatsToEntities();
        this.titleScreen.refresh({
          slots: this.progression.getSaveSlotSummaries(),
          activeSlot: this.progression.saveSlot,
          codexStats: this.progression.getCodexProgress(),
        });
      },
      onOpenCodex: () => {
        this.audio.playUiClick(false);
        this._openCodexModal();
      },
      onOpenOptions: () => {
        this.audio.playUiClick(false);
        this._openPauseOptions({ tab: 'audio', fromTitle: true });
      },
      onWatchAiDemo: () => {
        this.audio.playUiClick(true);
        this._beginPlayFromTitle({ watchAiDemo: true });
      },
      onToggleMusic: () => {
        if (this.audio._titleThemeActive) {
          this.audio.stopTitleTheme();
          this.titleScreen.setMusicActive(false);
        } else {
          const started = this.audio.startTitleTheme();
          this.titleScreen.setMusicActive(started);
        }
      },
      onCycleDifficulty: () => {
        const order = ['classic', 'explorer', 'hard'];
        const cur = this.progression.getOptions().difficulty || 'classic';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        const updated = this.progression.updateOptions({ difficulty: next });
        this._applyGameOptions(updated);
        this.titleScreen.refresh({ difficulty: next });
      },
      onExitToPortfolio: () => this.onExitToGames?.(),
    });

    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this._camPos = new THREE.Vector3(0, 1.2, 32);
    this._camLook = new THREE.Vector3(0, -1.2, 18);
    this._projVec = new THREE.Vector3();
    this._isActive = false;

    this._syncActiveStatsToEntities();
    this._applyGameOptions(this.progression.getOptions());
    this._syncProgressionWorldFlags();
    this.droneSquad.restoreAllFull(this.physics.position);
  }

  _syncProgressionWorldFlags() {
    this.droneSquad.setUnlockedDrones(this.progression.state.unlockedDrones || []);
    const z2Open = Boolean(this.progression.state.zone2Unlocked);
    this.physics.zone2Unlocked = z2Open;
    this.chasmEnv.setSealOpen(z2Open);
    this.chasmEnv.setCheckpointState({
      lit: this.progression.state.checkpointZone === 'chasm_rest',
      shortcutUnlocked: Boolean(this.progression.state.chasmShortcutUnlocked),
    });
  }

  _syncModalInputFlag() {
    this.input.uiModalOpen = Boolean(
      this.onTitleScreen ||
        this.paused ||
        this.pauseOptions?.isOpen ||
        this.codexModal?.isOpen ||
        this.worldMap?.isOpen ||
        this.loadoutDrawer?.isOpen ||
        this.skillLattice?.isOpen ||
        this.waypointModalOpen
    );
  }

  _applyGameOptions(opts = this.progression.getOptions()) {
    if (!opts) return;
    this.audio.setVolumes({
      master: opts.masterVolume,
      music: opts.musicVolume,
      sfx: opts.sfxVolume,
      voice: opts.voiceVolume,
    });
    if (opts.difficulty && ASSIST_PRESETS[opts.difficulty]) {
      this._applyAssistPreset(opts.difficulty, true);
    }
    if (opts.graphicsQuality) {
      this.onSetGraphicsQuality?.(opts.graphicsQuality);
      if (this.turbidity?.points) {
        this.turbidity.points.visible = opts.graphicsQuality !== 'performance';
      }
    }
    this.input.lookSensitivity = Number(opts.mouseSensitivity) || 1.0;
    this.input.invertY = Boolean(opts.invertY);
    this.tuning.lookSensitivity = this.input.lookSensitivity;
    this.hud.setControlsHintVisible(opts.showControlsHint !== false);
    this.worldMarkers.setEnabled(opts.showWorldMarkers !== false);
    this._reducedMotion = Boolean(opts.reducedMotion);

    if (Number.isFinite(Number(opts.fogDensity))) {
      this.tuning.fogDensity = Number(opts.fogDensity);
      if (this.scene?.fog) this.scene.fog.density = this.tuning.fogDensity;
    }
    if (Number.isFinite(Number(opts.fov)) && this.camera) {
      this.camera.fov = Math.max(50, Math.min(86, Number(opts.fov)));
      this.camera.updateProjectionMatrix();
    }
    if (Number.isFinite(Number(opts.bloomStrength))) {
      this.onSetBloomStrength?.(Number(opts.bloomStrength));
    }
  }

  _getPauseOptionsSnapshot() {
    return {
      options: this.progression.getOptions(),
      voiceMode: this.progression.state.voiceMode,
      locale: this.progression.state.locale,
      activeSlot: this.progression.saveSlot,
      saveSlots: this.progression.getSaveSlotSummaries(),
      botMode: this.bot.mode,
      codexRevealAll: this.codexRevealAll,
      inTutorial: this.activeRealm === 'tutorial',
      tuning: this.tuning,
      telemetry: visitorStream.getDemoTelemetrySnapshot(),
    };
  }

  _saveCurrentProgress(showFeedback = false) {
    const zone =
      this.activeRealm === 'nexus'
        ? 'nexus'
        : isInSanctuarySafeZone(this.physics.position.x, this.physics.position.y, this.physics.position.z)
        ? 'sanctuary'
        : this.physics.currentBiome;
    const res = this.progression.saveNow({
      lastZone: zone,
      lastBiome: this.physics.currentBiome,
      playtimeDeltaSec: this._playtimeAccumSec,
    });
    this._playtimeAccumSec = 0;
    if (showFeedback && res.ok) {
      this.audio.playUiClick(true);
      this.hud.showToast('✓ GAME SAVED', `Slot 0${res.slot} · ${zone.toUpperCase()}`, '#34d399');
    }
  }

  _showTitleScreen() {
    this.onTitleScreen = true;
    this.paused = false;
    this.bot.setMode('human');
    this.pauseOptions?.close();
    this.codexModal?.close();
    this.loadoutDrawer?.close();
    this.hud.hide();
    this.worldMarkers.hide();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.audio.setBossMusicPhase(0);
    this.audio.stopAmbience();
    const musicOn = this.audio.startTitleTheme();
    this.titleScreen.show({
      slots: this.progression.getSaveSlotSummaries(),
      activeSlot: this.progression.saveSlot,
      codexStats: this.progression.getCodexProgress(),
      musicActive: musicOn,
      difficulty: this.progression.getOptions().difficulty || 'classic',
    });
    this._syncModalInputFlag();
  }

  _openWorldMap() {
    if (this.pauseOptions?.isOpen) this.pauseOptions.close();
    if (this.codexModal?.isOpen) this.codexModal.close();
    if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.worldMap.open({
      discoveredZones: this.progression.state.discoveredZones,
      state: this.progression.state,
      playerPos: this.physics.position,
      corpsePos: this.combat.fractureDrop?.position || null,
      zone2Unlocked: this.progression.state.zone2Unlocked,
      chasmShortcutUnlocked: this.progression.state.chasmShortcutUnlocked,
    });
    this._syncModalInputFlag();
  }

  _warpToZone2() {
    this.progression.markZone2Unlocked();
    this.progression.discoverZone('chasm');
    this._syncProgressionWorldFlags();
    this.activeRealm = 'world';
    this.worldRoot.visible = true;
    this.nexusRealm.group.visible = false;
    this.physics.isNexusMode = false;
    this.physics.bossArenaLocked = false;
    this.physics.zone2BossLocked = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });
    this.boss.reset();
    this.apexBoss.reset();
    this.khorVexis.reset();
    this.combat.clearLockOn();
    const ent = ZONE2_LANDMARKS.chasmEntrance;
    this.physics.position.set(ent.x, ent.y, ent.z);
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.player.resetTrails(this.physics.position);
    this.droneSquad.restoreAllFull(this.physics.position);
    this.hud.flashBanner('THE FRACTURE CHASM (ZONE 2) · DESCEND TO THE ARBITRAL SANCTUM', 3000);
  }

  _beginPlayFromTitle({ freshSpawn = false, watchAiDemo = false, startInLevel0 = false } = {}) {
    this.onTitleScreen = false;
    this.paused = false;
    this.titleScreen.hide();
    this.audio.stopTitleTheme();
    this.audio.startAmbience();

    if (startInLevel0 && !watchAiDemo) {
      this.enterLevel0Tutorial();
      this.hud.show();
      this.worldMarkers.hide();
      this._syncModalInputFlag();
      visitorStream.recordDemoEvent('demo_start', { force: true });
      return;
    }

    this.audio.setRealmMode(this.activeRealm);

    if (freshSpawn || watchAiDemo) {
      this.activeRealm = 'world';
      this.worldRoot.visible = true;
      this.nexusRealm.group.visible = false;
      this.level0Realm.group.visible = false;
      this.physics.isNexusMode = false;
      this.physics.bossArenaLocked = false;
      this.environment.setBossArenaState({ locked: false, phase2: false });
      this.physics.position.set(
        SANCTUARY_SPAWN_POS.x,
        SANCTUARY_SPAWN_POS.y,
        watchAiDemo ? 13.5 : SANCTUARY_SPAWN_POS.z
      );
      this.physics.velocity.set(0, 0, 0);
      this.cameraYaw = 0;
      this.cameraPitch = 0.14;
      this.player.resetTrails(this.physics.position);
      this.player.restoreFull();
      this.droneSquad.restoreAllFull(this.physics.position);
      for (const e of this.standardEnemies) e.reset();
      for (const be of this.biomeEnemies) be.reset();
      this.boss.reset();
      this.apexBoss.reset();
      for (const z2e of this.zone2Enemies) z2e.reset();
      this.khorVexis.reset();
      this._syncProgressionWorldFlags();
    }

    this.hud.show();
    this.worldMarkers.show();
    this._syncModalInputFlag();

    if (watchAiDemo) {
      this.bot.setMode('bot');
      visitorStream.recordDemoEvent('demo_ai_spectate', { force: true });
      this.hud.flashBanner('AUTONOMOUS AI SHOWCASE ACTIVE · PRESS [B] TO TAKE CONTROL', 2800);
    } else {
      visitorStream.recordDemoEvent('demo_start', { force: true });
      this.hud.flashBanner('SANCTUARY TUNNEL (SAFE ZONE) · SWIM NORTH THROUGH THE ARCH', 2800);
    }
  }

  _loadSlotAndStart(slot, { stayInMenu = false } = {}) {
    this.progression.switchSaveSlot(slot);
    this.player.shards = this.progression.state.shards;
    this._syncActiveStatsToEntities();
    if (!stayInMenu) {
      this._beginPlayFromTitle({ freshSpawn: true });
      this.hud.showToast('✓ SAVE LOADED', `Slot 0${slot} active`, '#38bdf8');
    } else if (this.onTitleScreen) {
      this.titleScreen.refresh({
        slots: this.progression.getSaveSlotSummaries(),
        activeSlot: this.progression.saveSlot,
        codexStats: this.progression.getCodexProgress(),
      });
    }
  }

  _openPauseOptions({ tab = 'audio', fromTitle = false } = {}) {
    if (this.codexModal?.isOpen) this.codexModal.close();
    if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
    if (document.pointerLockElement) document.exitPointerLock?.();
    if (!fromTitle) this.paused = true;
    this.pauseOptions.open(this._getPauseOptionsSnapshot(), { tab, fromTitle });
    this._syncModalInputFlag();
    if (!fromTitle) {
      this._recordTutorialProgress('pause');
    }
  }

  _openCodexModal(initialEntryId = null) {
    if (this.pauseOptions?.isOpen) this.pauseOptions.close();
    if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.codexModal.open({
      codexState: this.progression.state.codex,
      revealAll: this.codexRevealAll,
      initialEntryId,
    });
    this._syncModalInputFlag();
    this._recordTutorialProgress('codex');
  }

  _recordCodexEncounter(entity) {
    const entryId = getCodexEntryIdForEntity(entity);
    if (!entryId) return;
    const res = this.progression.recordCodexEncounter(entryId);
    if (res.changed && res.entry) {
      this.audio.playCodexUnlock();
      this.hud.showToast('✦ CODEX DISCOVERED', `${res.entry.name} · Press [J] to inspect`, '#38bdf8');
      visitorStream.recordDemoEvent('demo_codex_unlock');
    }
  }

  _recordCodexDefeat(entity) {
    const entryId = getCodexEntryIdForEntity(entity);
    if (!entryId) return;
    const res = this.progression.recordCodexDefeat(entryId);
    if (res.changed && res.entry) {
      this.audio.playCodexUnlock();
      this.hud.showToast('★ CODEX MASTERED', `${res.entry.name} · Full 3D Dossier Decrypted`, '#fde047');
      visitorStream.recordDemoEvent('demo_codex_unlock');
    }
  }

  _scanCodexEncounters() {
    if (this.activeRealm !== 'world' || this.onTitleScreen) return;
    const pPos = this.physics.position;
    if (isInSanctuarySafeZone(pPos.x, pPos.y, pPos.z)) return;
    for (const target of this.allCombatTargets) {
      if (!target || !target.alive || !target.position) continue;
      const range = target.isBoss ? 36 : 23;
      if (target.engaged || target.position.distanceTo(pPos) <= range) {
        this._recordCodexEncounter(target);
      }
    }
  }

  _buildConduitFracturePortal() {
    this.conduitFractureGroup = new THREE.Group();
    this.conduitFractureGroup.position.copy(this._conduitFracturePos);
    this.conduitFractureGroup.visible = false;

    this.conduitOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.12, 12, 56),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.92,
        toneMapped: false,
      })
    );
    this.conduitFractureGroup.add(this.conduitOuterRing);

    this.conduitInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.06, 10, 44),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.82,
        toneMapped: false,
      })
    );
    this.conduitFractureGroup.add(this.conduitInnerRing);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        wireframe: true,
        toneMapped: false,
      })
    );
    this.conduitFractureGroup.add(core);
    this.conduitCore = core;

    this.worldRoot.add(this.conduitFractureGroup);
  }

  _spawnConduitFracture() {
    this._conduitFractureActive = true;
    this.conduitFractureGroup.visible = true;
  }

  _hideConduitFracture() {
    this._conduitFractureActive = false;
    this.conduitFractureGroup.visible = false;
  }

  _getActiveDerivedStats() {
    const useBaseLevel0 = this.bot.mode === 'tas' && this.bot.tasCategory === 'any';
    return this.progression.computeDerivedStats(useBaseLevel0);
  }

  _getActiveDepthModifiers() {
    const useDepth1 = this.bot.mode === 'tas' && this.bot.tasCategory === 'any';
    return getDepthModifiers(useDepth1 ? 1 : this.progression.state.currentDepth);
  }

  _getLoadoutSnapshot() {
    return {
      shards: this.player.shards,
      bossCores: this.progression.state.bossCores,
      unlockedDrones: this.progression.state.unlockedDrones || [],
      rpg: this.progression.state.rpg,
      saveSlots: this.progression.getSaveSlotSummaries(),
    };
  }

  _toggleLoadoutDrawer(initialTab = null) {
    if (this.loadoutDrawer.isOpen) {
      this.loadoutDrawer.close();
    } else {
      if (this.codexModal?.isOpen) this.codexModal.close();
      if (this.pauseOptions?.isOpen) this.pauseOptions.close();
      this.progression.setShards(this.player.shards);
      this.input.uiModalOpen = true;
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.loadoutDrawer.open(this._getLoadoutSnapshot(), initialTab);
      this._recordTutorialProgress('loadout');
    }
  }

  _teleportToBiomeLandmark(key) {
    if (this.activeRealm === 'nexus') {
      this.exitNexusToZone('shallows');
    }
    this.physics.bossArenaLocked = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });
    this.combat.clearLockOn();

    if (key === 'land') {
      const lm = ATOLL_LANDMARKS.sanctuaryBeacon;
      this.physics.position.set(lm.x, lm.y + 1.5, lm.z - 5.5);
      this.hud.flashBanner('DEPLOYED TO LAND BIOME · ATOLL SANCTUARY', 1900);
    } else if (key === 'air') {
      const lm = ATOLL_LANDMARKS.strongholdAir;
      this.physics.position.set(lm.x - 6, lm.y + 3.0, lm.z + 6);
      this.hud.flashBanner('DEPLOYED TO AIR BIOME · SKY SPIRE STRONGHOLD', 1900);
    } else if (key === 'apex') {
      const lm = ATOLL_LANDMARKS.apexArena;
      this.physics.position.set(lm.x, lm.y + 2.0, lm.z + 14);
      this.hud.flashBanner('DEPLOYED TO EAST CONVERGENCE · TRI-BIOME APEX', 2100);
    } else {
      const lm = ATOLL_LANDMARKS.strongholdFluid;
      this.physics.position.set(lm.x - 6, lm.y + 2.0, lm.z + 6);
      this.hud.flashBanner('DEPLOYED TO FLUID BIOME · ABYSSAL VENT', 1900);
    }
    this.physics.velocity.set(0, 0, 0);
    this.player.resetTrails(this.physics.position);
    this.droneSquad.restoreAllFull(this.physics.position);
  }

  _cycleDroneStance(explicitStance = null) {
    if (explicitStance) {
      this.droneSquad.setStance(explicitStance);
      this.audio.playDroneTelemetry(false);
      this.hud.flashBanner(`DRONE SQUAD STANCE: ${explicitStance.toUpperCase()}`, 1200);
      this._recordTutorialProgress('droneStance');
      return;
    }
    const next = this.droneSquad.cycleStance();
    this.audio.playDroneTelemetry(false);
    this.hud.flashBanner(`DRONE SQUAD STANCE: ${next.label} · ${next.desc}`, 1500);
    this._recordTutorialProgress('droneStance');
  }

  _triggerDroneCombo() {
    const res = this.droneSquad.triggerSquadCombo({
      player: this.player,
      playerPos: this.physics.position,
      targets:
        this.activeRealm === 'tutorial'
          ? [this.level0Realm.dummy]
          : this.activeRealm === 'nexus'
          ? [this.nexusRealm.dummy]
          : this.allCombatTargets,
      lockedTarget: this.combat.lockedTarget,
      audio: this.audio,
      onBanner: (msg) => this.hud.flashBanner(msg, 2000),
    });
    if (res) {
      this.input.rumble({ duration: 170, weak: 0.5, strong: 0.72 });
      this._recordTutorialProgress('droneBurst');
    }
  }

  _attemptRangedPulse() {
    const stats = this._getActiveDerivedStats();
    if (!this.player.consumeCharge(12)) return;
    const origin = this.physics.position.clone().add(new THREE.Vector3(0, 0.35, 0));
    let dir = new THREE.Vector3(-Math.sin(this.cameraYaw), -Math.sin(this.cameraPitch) * 0.45, -Math.cos(this.cameraYaw));
    const target = this.combat.lockedTarget?.alive ? this.combat.lockedTarget : null;
    if (target) {
      dir = target.position.clone().sub(origin).normalize();
    }
    const fired = this.combat.fireBiomeRangedPulse(origin, dir, this.physics.currentBiome, {
      damageMult: (stats.damageMult || 1.0) * (stats.rangedDamageMult || 1.0),
      target,
    });
    if (fired) {
      this.audio.playPiezoStrike(false);
      this.input.rumble({ duration: 55, weak: 0.2, strong: 0.15 });
      this._recordTutorialProgress('rangedPulse');
    }
  }

  _handleEnemyKilledRewards(enemy, shardsAwarded) {
    this.player.shards += shardsAwarded;
    this._recordCodexDefeat(enemy);
    this.combat.spawnShardMotes(enemy.position, shardsAwarded);
    const isAnyBaseTas = this.bot.mode === 'tas' && this.bot.tasCategory === 'any';
    if (!isAnyBaseTas) {
      this.progression.setShards(this.player.shards);

      // Early Souls-like Drone Milestone: defeating 2 Shallows foes unlocks BULWARK-01!
      if (!enemy.isZone2 && !enemy.isBoss) {
        this._shallowsKills += 1;
        if (this._shallowsKills >= 2 && this.progression.unlockDrone('bulwark')) {
          this.droneSquad.setUnlockedDrones(this.progression.state.unlockedDrones);
          this.droneSquad.restoreAllFull(this.physics.position);
          this.audio.playDroneTelemetry(false);
          this.hud.showToast('✦ DRONE UNLOCKED: BULWARK-01', 'Defense Aegis joined your squad!', '#34d399');
        }
      }

      const biome = enemy.biome || this.physics.currentBiome || 'fluid';
      const loot = rollBiomeLootDrop(biome, {
        isElite: Boolean(enemy.isElite),
        isStronghold: false,
      });
      this.progression.addBiomeLoot(loot);
      if (loot.item && !this._hasShownLootHint) {
        this._hasShownLootHint = true;
        this.hud.showToast(
          `✦ GEAR FOUND: ${loot.item.name}`,
          'Press [I] / [View] to equip & preview in 3D!',
          '#38bdf8'
        );
      }

      // Check if killing this enemy cleared a Biome Stronghold!
      if (enemy.strongholdKey) {
        const remaining = this.biomeEnemies.filter(
          (be) => be.strongholdKey === enemy.strongholdKey && be.alive
        );
        if (remaining.length === 0 && this.progression.markStrongholdCleared(enemy.strongholdKey)) {
          const shLoot = rollBiomeLootDrop(enemy.strongholdKey, { isStronghold: true });
          this.progression.addBiomeLoot(shLoot);
          this.atollEnv.setStrongholdStatus(this.progression.state.rpg.clearedStrongholds);
          this.audio.playAttune();
          const itemMsg = shLoot.item ? ` + ${shLoot.item.name}` : '';
          this.hud.flashBanner(
            `${enemy.strongholdKey.toUpperCase()} STRONGHOLD CLEARED · +${shLoot.essenceAmt} ESSENCE${itemMsg}!`,
            3200
          );
          return;
        }
      }
    }
    if (!enemy.isBoss) {
      this.hud.flashBanner(`${enemy.name} FRACTURED · +${shardsAwarded} SHARDS`, 1700);
    }
  }

  _syncActiveStatsToEntities() {
    const stats = this._getActiveDerivedStats();
    const depthMods = this._getActiveDepthModifiers();

    this.player.applyDerivedStats(stats, this.tuning.parryWindow);
    this.player.applyRigAttachments(stats.rigAttachments);
    this.physics.applyBiomeMods(stats.biomeMods);
    this.physics.dashSpeed = this.tuning.dashSpeed * (stats.dashSpeedMult || 1.0);
    this.portal.momentumDuration = stats.drosteDuration || 6.5;

    this.droneSquad.applyLoadoutStats({
      dronePowerMult: stats.dronePowerMult || 1.0,
      droneTiers: stats.droneTiers || { bulwark: 1, striker: 1, siphon: 1 },
    });
    this.atollEnv.setStrongholdStatus(this.progression.state.rpg?.clearedStrongholds || {});

    for (const e of this.standardEnemies) e.applyDepthModifiers(depthMods);
    for (const be of this.biomeEnemies) be.applyDepthModifiers(depthMods);
    this.boss.applyDepthModifiers(depthMods);
    this.apexBoss.applyDepthModifiers(depthMods);
  }

  _speakCurrentTutorialStep() {
    const step = this.tutorial.getCurrentStep();
    if (!step) return;
    const line = this.tutorial.getVoiceLineForStep(step, this.progression.state.locale);
    if (line) {
      this.voiceover.speakTutorial(line, { playAlienRelay: true });
    }
  }

  _recordTutorialProgress(type, payload = {}) {
    if (this.activeRealm !== 'tutorial' && !this.tutorial.enabled) return false;
    const advanced = this.tutorial.recordEvent(type, payload);
    if (!advanced) return false;
    this.audio.playShardPickup();
    if (this.tutorial.completed) {
      if (this.activeRealm === 'tutorial') {
        this.exitLevel0ToWorld({ skipped: false });
      } else {
        this._onTutorialCompleted(false);
      }
    } else {
      this._speakCurrentTutorialStep();
    }
    return true;
  }

  enterLevel0Tutorial() {
    if (this.bot.mode !== 'human') this._restoreHumanControl();
    this.tutorial.reset();
    this.activeRealm = 'tutorial';
    this.worldRoot.visible = false;
    this.nexusRealm.group.visible = false;
    this.level0Realm.group.visible = true;
    this.pauseOptions?.close();
    this.codexModal?.close();
    this.loadoutDrawer?.close();
    this.paused = false;
    this.combat.clearLockOn();

    this.scene.background.setHex(NEXUS_BG_HEX);
    this.scene.fog.color.setHex(NEXUS_BG_HEX);
    this.scene.fog.density = 0.012;

    this.physics.bossArenaLocked = false;
    this.physics.isNexusMode = true;
    this.physics.position.copy(this.level0Realm.spawnPos);
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this._camPos.set(
      this.physics.position.x,
      this.physics.position.y + Math.sin(this.cameraPitch) * 7.4 + 1.8,
      this.physics.position.z + Math.cos(this.cameraPitch) * 7.4
    );
    this._camLook.copy(this.physics.position).add(new THREE.Vector3(0, 0.7, 0));
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
    this.player.restoreFull();
    this.player.resetTrails(this.physics.position);
    this.droneSquad.setUnlockedDrones(['bulwark', 'striker', 'siphon']);
    this.droneSquad.restoreAllFull(this.physics.position);

    this.audio.setRealmMode('nexus');
    this.audio.playAttune();
    this.worldMarkers.hide();
    this.hud.show();
    this.hud.flashBanner('LEVEL 0 · CALIBRATION CHAMBER (15-STEP CONTROL SEQUENCE)', 2800);
    this._syncModalInputFlag();
    this._speakCurrentTutorialStep();
  }

  exitLevel0ToWorld({ skipped = false } = {}) {
    this.level0Realm.group.visible = false;
    this.nexusRealm.group.visible = false;
    this.worldRoot.visible = true;
    this.activeRealm = 'world';
    this.physics.isNexusMode = false;
    this.physics.bossArenaLocked = false;
    this.pauseOptions?.close();
    this.codexModal?.close();
    this.loadoutDrawer?.close();
    this.paused = false;

    this.scene.background.setHex(WORLD_BG_HEX);
    this.scene.fog.color.setHex(WORLD_BG_HEX);
    this.scene.fog.density = this.tuning.fogDensity;

    this.physics.position.set(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z);
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this._camPos.set(
      this.physics.position.x,
      this.physics.position.y + Math.sin(this.cameraPitch) * 7.4 + 1.8,
      this.physics.position.z + Math.cos(this.cameraPitch) * 7.4
    );
    this._camLook.copy(this.physics.position).add(new THREE.Vector3(0, 0.7, 0));
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
    this.player.restoreFull();
    this.player.resetTrails(this.physics.position);
    this._syncProgressionWorldFlags();
    this.droneSquad.restoreAllFull(this.physics.position);
    this.combat.clearLockOn();

    this.audio.setRealmMode('world');
    this.worldMarkers.show();
    this._syncModalInputFlag();
    if (!skipped) {
      achievements.recordSilicateLevel0Complete?.();
    }
    this._onTutorialCompleted(skipped);
  }

  _onTutorialCompleted(skipped = false) {
    const newlyUnlocked = this.progression.unlockNexus();
    this.audio.playAttune();
    this.xenolang.speak('monolith', 'nexusOpen', { priority: true });
    this.hud.flashBanner(
      skipped
        ? 'CRYSTALLINE NEXUS UNSEALED AT MONOLITH'
        : 'TUTORIAL COMPLETE · CRYSTALLINE NEXUS UNSEALED!',
      2600
    );
    if (newlyUnlocked || !skipped) {
      const line =
        NEXUS_VOICE_LINES.unlocked[this.progression.state.locale] || NEXUS_VOICE_LINES.unlocked.en;
      this.voiceover.speakTutorial(line, { playAlienRelay: false });
    }
  }

  enterNexus() {
    if (this.bot.mode !== 'human') this._restoreHumanControl();
    this.activeRealm = 'nexus';
    this.worldRoot.visible = false;
    this.level0Realm.group.visible = false;
    this.nexusRealm.group.visible = true;
    this._closeWaypointModal();
    this.skillLattice.close();
    this.combat.clearLockOn();

    this.scene.background.setHex(NEXUS_BG_HEX);
    this.scene.fog.color.setHex(NEXUS_BG_HEX);
    this.scene.fog.density = 0.011;

    this.physics.bossArenaLocked = false;
    this.physics.isNexusMode = true;
    this.physics.position.copy(this.nexusRealm.spawnPos);
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.22;

    this.progression.setShards(this.player.shards);
    this._syncActiveStatsToEntities();
    this.player.restoreFull();
    this.player.resetTrails(this.physics.position);
    this.skillLattice.refreshVisuals();

    this.audio.setRealmMode('nexus');
    this.audio.playAttune();
    this.hud.flashBanner('THE CRYSTALLINE NEXUS · SAFE SANCTUARY', 2400);

    if (!this._welcomedNexus) {
      this._welcomedNexus = true;
      const line =
        NEXUS_VOICE_LINES.welcomeNexus[this.progression.state.locale] ||
        NEXUS_VOICE_LINES.welcomeNexus.en;
      this.voiceover.speakTutorial(line, { playAlienRelay: true });
    }
  }

  exitNexusToZone(zoneId = 'shallows', { bossEcho = false } = {}) {
    this.skillLattice.close();
    this._closeWaypointModal();
    this.activeRealm = 'world';
    this.nexusRealm.group.visible = false;
    this.worldRoot.visible = true;
    this._hideConduitFracture();

    this.scene.background.setHex(WORLD_BG_HEX);
    this.scene.fog.color.setHex(WORLD_BG_HEX);
    this.scene.fog.density = this.tuning.fogDensity;

    this.audio.setRealmMode('world');
    this._syncActiveStatsToEntities();

    this.physics.bossArenaLocked = false;
    this.physics.isNexusMode = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });
    this.audio.setBossMusicPhase(0);
    for (const e of this.standardEnemies) e.reset();
    for (const be of this.biomeEnemies) be.reset();
    this.boss.reset();
    this.apexBoss.reset();
    this.droneSquad.restoreAllFull(this.physics.position);
    this.combat.clearLockOn();

    if (zoneId === 'chasm') {
      this._warpToZone2();
      this.player.restoreFull();
      return;
    } else if (bossEcho || zoneId === 'boss-echo') {
      this.physics.position.set(0, 0.5, -26.5);
      this.physics.velocity.set(0, 0, -5.0);
      this.cameraYaw = 0;
      this.hud.flashBanner(
        `BOSS ECHO · VEX-KHAR (${this._getActiveDepthModifiers().label})`,
        2200
      );
    } else if (zoneId === 'cathedral') {
      this.physics.position.set(0, 0.5, -22.5);
      this.physics.velocity.set(0, 0, 0);
      this.cameraYaw = 0;
      this.hud.flashBanner(`ABYSSAL CATHEDRAL GATE · ${this._getActiveDepthModifiers().label}`, 1800);
    } else if (zoneId === 'canyon') {
      this.physics.position.set(0, 1.2, -3.5);
      this.physics.velocity.set(0, 0, 0);
      this.cameraYaw = 0;
      this.hud.flashBanner(`THERMAL CANYON · ${this._getActiveDepthModifiers().label}`, 1800);
    } else {
      this.physics.position.set(0, -1.6, 13.5);
      this.physics.velocity.set(0, 0, 0);
      this.cameraYaw = 0;
      this.hud.flashBanner(`ATTUNEMENT SHALLOWS · ${this._getActiveDepthModifiers().label}`, 1800);
    }

    this.player.restoreFull();
    this.player.resetTrails(this.physics.position);
  }

  _openWaypointModal() {
    this.waypointModalOpen = true;
    this._syncModalInputFlag();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this._refreshWaypointModal();
  }

  _closeWaypointModal() {
    this.waypointModalOpen = false;
    this._syncModalInputFlag();
    this.hud.updateWaypointModal({ isOpen: false });
  }

  _refreshWaypointModal() {
    this.hud.updateWaypointModal({
      isOpen: this.waypointModalOpen,
      depthMods: getDepthModifiers(this.progression.state.currentDepth),
      deepestDepthCleared: this.progression.state.deepestDepthCleared,
      maxSelectableDepth: this.progression.getMaxSelectableDepth(),
      discoveredZones: this.progression.state.discoveredZones,
      zone2Unlocked: Boolean(this.progression.state.zone2Unlocked),
    });
  }

  _handleWaypointTravel(dest) {
    this.exitNexusToZone(dest, { bossEcho: dest === 'boss-echo' });
  }

  _projectToScreen(worldPos) {
    this._projVec.copy(worldPos).project(this.camera);
    if (this._projVec.z > 1) return null;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * this.viewportWidth,
      y: (-this._projVec.y * 0.5 + 0.5) * this.viewportHeight,
    };
  }

  _restoreHumanControl() {
    this.bot.setMode('human');
    this.bot.timeScale = 1.0;
    this.player.shards = this.progression.state.shards;
    this._syncActiveStatsToEntities();
    this.hud.flashBanner('MANUAL HUMAN CONTROL RESTORED', 1400);
  }

  _cycleBotMode() {
    if (this.activeRealm === 'nexus') {
      this.exitNexusToZone('shallows');
    }
    const mode = this.bot.cycleMode();
    if (mode === 'tas') {
      this._startFreshTasRun();
    } else if (mode === 'bot') {
      this._syncActiveStatsToEntities();
      this.hud.flashBanner('AUTONOMOUS DUELIST BOT ENGAGED', 1800);
    } else {
      this._restoreHumanControl();
    }
  }

  _startFreshTasRun() {
    if (this.activeRealm === 'nexus') {
      this.exitNexusToZone('shallows');
    }
    this.bot.setMode('tas');
    this._hideConduitFracture();
    this._syncActiveStatsToEntities();

    this.physics.bossArenaLocked = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });
    this.audio.setBossMusicPhase(0);
    this.physics.position.set(0, -1.6, 13.5);
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.player.restoreFull();
    this.player.resetTrails(this.physics.position);
    this.portal.loopDepth = 0;
    this.portal.momentumTimer = 0;
    this.portal.cooldown = 0;
    for (const e of this.standardEnemies) e.reset();
    this.boss.reset();
    this.combat.clearLockOn();
    const tag =
      this.bot.tasCategory === 'depth'
        ? `DEPTH+ BUILD RUN (${this._getActiveDepthModifiers().label}) · GO!`
        : 'TAS ANY% BASE (LV0) · GO!';
    this.hud.flashBanner(tag, 1600);
  }

  _warpToBossArena() {
    if (this.activeRealm === 'nexus') {
      this.exitNexusToZone('cathedral');
      return;
    }
    this._hideConduitFracture();
    this.physics.bossArenaLocked = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });
    this.audio.setBossMusicPhase(0);
    this.boss.reset();
    this.physics.position.set(0, 0.5, -22.5);
    this.physics.velocity.set(0, 0, -4.5);
    this.cameraYaw = 0;
    this.player.restoreFull();
    this.player.resetTrails(this.physics.position);
    this.combat.clearLockOn();
    this.hud.flashBanner('WARPED TO ABYSSAL CATHEDRAL ENTRANCE', 1600);
  }

  _applyTuning(key, val) {
    this.tuning[key] = val;
    if (key === 'linearDrag') this.physics.linearDrag = val;
    else if (key === 'dashSpeed') this._syncActiveStatsToEntities();
    else if (key === 'parryWindow') this._syncActiveStatsToEntities();
    else if (key === 'lookSensitivity') this.input.lookSensitivity = val;
    else if (key === 'fogDensity' && this.activeRealm === 'world') {
      this.scene.fog.density = val;
      if (this.environment.causticsMat?.uniforms?.uFogDensity) {
        this.environment.causticsMat.uniforms.uFogDensity.value = val;
      }
    }
  }

  _applyAssistPreset(presetId, silent = false) {
    const p = ASSIST_PRESETS[presetId] || ASSIST_PRESETS.classic;
    this.assistPreset = p.id;
    this.damageTakenScale = p.damageTakenScale;
    this.physics.iframeScale = p.iframeScale;
    this.tuning.telegraphScale = p.telegraphScale;
    this.tuning.parryWindow = p.parryWindow;
    this._syncActiveStatsToEntities();
    this.hud.setTuningValues(this.tuning);
    this.hud.setPresetState(p.id, p.desc);
    if (!silent) {
      this.audio.playFloraChime(1.3);
      this.hud.flashBanner(`PRESET: ${p.label}`, 1600);
    }
  }

  _resetTuning() {
    for (const [k, v] of Object.entries(DEFAULT_TUNING)) {
      this._applyTuning(k, v);
    }
    this._applyAssistPreset('classic');
    this.hud.setTuningValues(this.tuning);
    this.hud.flashBanner('FEEL TUNING RESET TO DEFAULTS', 1200);
  }

  _attemptDodge(moveInput) {
    const stats = this._getActiveDerivedStats();
    const costMult = this.assistPreset === 'explorer' ? 0.75 : 1.0;
    if (!this.player.consumeCharge(Math.round((stats.dashCost || 22) * costMult))) return;
    // Forgiving dodge-cancel out of attack recovery so evading feels instantaneous!
    this.player.cancelAttackForDodge();
    const fwd = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
    const right = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));
    const wish = new THREE.Vector3();
    wish.addScaledVector(fwd, moveInput.forward);
    wish.addScaledVector(right, moveInput.right);
    wish.y += moveInput.vertical * 0.65;

    if (this.physics.triggerDash(wish)) {
      this.audio.playDash();
      this.input.rumble({ duration: 85, weak: 0.35, strong: 0.15 });
      this._recordTutorialProgress('dodge');
    }
  }

  _attemptAttack(heavy) {
    const targets =
      this.activeRealm === 'tutorial'
        ? [this.level0Realm.dummy]
        : this.activeRealm === 'nexus'
        ? [this.nexusRealm.dummy]
        : this.allCombatTargets;
    let aimTarget = this.combat.lockedTarget?.alive ? this.combat.lockedTarget : null;

    // Gentle soft-aim 3D assist when not locked on if a hostile is right in front (< 6m)
    if (!aimTarget) {
      let bestDist = 6.2;
      for (const e of targets) {
        if (!e?.alive) continue;
        const d = this.physics.position.distanceTo(e.position);
        if (d < bestDist) {
          bestDist = d;
          aimTarget = e;
        }
      }
    }

    if (aimTarget?.alive) {
      const toT = aimTarget.position.clone().sub(this.physics.position);
      const dist = toT.length();
      this.physics.facingYaw = Math.atan2(-toT.x, -toT.z);
      // 3D magnetic lunge + vertical altitude alignment so swings connect cleanly in dense fluid!
      if (dist > aimTarget.hitRadius + 0.7 && dist < 8.0) {
        const pull = toT.clone().divideScalar(Math.max(0.001, dist));
        this.physics.velocity.addScaledVector(pull, 8.8);
      }
      const dy = aimTarget.position.y - this.physics.position.y;
      if (Math.abs(dy) > 0.25 && dist < 8.0) {
        this.physics.velocity.y += THREE.MathUtils.clamp(dy * 3.4, -7.0, 7.0);
      }
    }
    const hasDroste = this.portal.hasDrosteMomentum();
    const res = this.player.startAttack({
      heavy,
      isDashing: this.physics.dashTimer > 0.02,
      hasDrosteMomentum: hasDroste,
    });
    if (res) {
      if (res.kind === 'plunge') {
        this.portal.consumeDrosteMomentum();
        this.hud.flashBanner('DROSTE PLUNGE SLAM!', 1100);
      }
      this.audio.playComboStep(res.kind);
      if (heavy) {
        this._recordTutorialProgress('heavyAttack');
      } else {
        this._recordTutorialProgress('attack', { comboStep: res.comboStep });
      }
    }
  }

  _attemptParry() {
    if (this.player.startParry()) {
      this.audio.playFloraChime(1.65);
      this._recordTutorialProgress('parry');
    }
  }

  _attuneAtMonolith() {
    if (this.progression.state.nexusUnlocked) {
      this.enterNexus();
      return;
    }
    this.player.restoreFull();
    this.fauna.triggerAttunePulse();
    if (this.progression.unlockDrone('bulwark')) {
      this.droneSquad.setUnlockedDrones(this.progression.state.unlockedDrones);
      this.droneSquad.restoreAllFull(this.physics.position);
      this.audio.playDroneTelemetry(false);
      this.hud.showToast('✦ DRONE UNLOCKED: BULWARK-01', 'Defense Aegis joined your squad!', '#34d399');
    }
    this.physics.bossArenaLocked = false;
    this.physics.isNexusMode = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });
    this.audio.setBossMusicPhase(0);
    for (const e of this.standardEnemies) e.reset();
    for (const be of this.biomeEnemies) be.reset();
    this.boss.reset();
    this.apexBoss.reset();
    this.droneSquad.restoreAllFull(this.physics.position);
    this.combat.clearLockOn();
    this.audio.playAttune();
    this.xenolang.speak('monolith', 'attune', { priority: true });
    this.input.rumble({ duration: 150, weak: 0.3, strong: 0.25 });
    this.hud.flashBanner('RESONANCE ATTUNED · BASIN RESET', 1900);
  }

  _handleNexusInteract() {
    const station = this.nexusRealm.getNearestStation(this.physics.position);
    if (!station) return;

    if (station.id === 'lattice') {
      this.input.uiModalOpen = true;
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.skillLattice.open(this.camera, document.querySelector('canvas.webgl'));
    } else if (station.id === 'waypoint') {
      this._openWaypointModal();
    } else if (station.id === 'archivist') {
      const keys = ['greet', 'lore1', 'lore2'];
      const key = keys[this._archivistLineIdx % keys.length];
      this._archivistLineIdx += 1;
      this.xenolang.speak('archivist', key, { priority: true });
    }
  }

  _handlePlayerHit(damage, pushDir, attacker = null, meta = {}) {
    const stats = this._getActiveDerivedStats();
    const depthMods = this._getActiveDepthModifiers();

    // 1. Check Perfect Resonant Parry
    if (this.player.isParrying()) {
      this.player.parryTimer = 0;
      this.player.parryDome.visible = false;
      this.combat.handlePerfectParry(
        this.player,
        meta.isProjectile ? null : attacker,
        this.audio,
        this.input,
        { derivedStats: stats, portal: this.portal }
      );
      this.xenolang.speak('player', 'parry', { cooldownMs: 1800 });
      const pt = this._projectToScreen(this.physics.position);
      if (pt) {
        this.hud.spawnDamagePopup(
          pt.x,
          pt.y - 24,
          meta.isProjectile ? 'ORB REFLECTED!' : 'PERFECT PARRY!',
          '#fde047'
        );
      }
      this.hud.flashBanner(
        meta.isProjectile ? 'PIEZO-ORB REFLECTED!' : 'PERFECT PIEZO-DEFLECT · TARGET STAGGERED!',
        1400
      );
      return meta.isProjectile ? 'reflected' : 'parried';
    }

    if (this.physics.isInvulnerable()) return 'dodged';

    const kbScale = 1 - (stats.knockbackReduction || 0);
    this.physics.velocity.addScaledVector(pushDir, 10.5 * kbScale);
    this.combat.cameraShake = 0.55;
    this.combat.spawnFractureBurst(this.physics.position, 0xf43f5e, 14);
    this.audio.playLithicHit(true);
    this.input.rumble({ duration: 180, weak: 0.5, strong: 0.85 });

    const extraMit =
      stats.synergyHarmonicBastion && this.player.counterResonanceTimer > 0 ? 0.18 : 0;
    const isAnyBaseTas = this.bot.mode === 'tas' && this.bot.tasCategory === 'any';
    const presetDmgScale = isAnyBaseTas ? 1.0 : this.damageTakenScale || 1.0;
    const scaledDmgBase = Math.round(damage * (depthMods.damageScale || 1.0) * presetDmgScale);
    let scaledDmg = scaledDmgBase;

    // Bulwark Defense Drone intercepts part of incoming damage (and can be downed at 0 HP!)
    if (this.activeRealm === 'world' && this.bot.mode === 'human') {
      const intercept = this.droneSquad.interceptPlayerDamage(scaledDmgBase);
      scaledDmg = intercept.playerDamage;
      if (intercept.reflected) {
        this.combat.spawnFractureBurst(this.physics.position, 0x34d399, 14);
        attacker?.takeDamage?.(Math.round(intercept.absorbed * 0.8), pushDir.clone().negate(), { heavy: false });
      }
      if (intercept.droneDowned) {
        this.audio.playDroneTelemetry(true);
        this.hud.flashBanner('BULWARK-01 DOWNED! APPROACH BEACON & PRESS [R] TO REPAIR!', 2600);
      } else if (Math.random() < 0.22) {
        // Occasional splash onto flanking/support drones during chaotic AoE
        const splash = this.droneSquad.damageRandomActiveDrone(Math.round(scaledDmgBase * 0.45), this.physics.position);
        if (splash?.downed) {
          this.audio.playDroneTelemetry(true);
          this.hud.flashBanner(`${splash.drone.name} DOWNED! REPAIR AT BEACON [R]`, 2400);
        }
      }
    }

    const shattered = this.player.takeDamage(scaledDmg, { extraMitigation: extraMit });
    if (shattered && this._deathSequenceTimer <= 0) {
      const lostShards = this.player.shards;
      if (lostShards > 0) {
        this.combat.spawnCorpseDrop(this.physics.position, lostShards);
        this.player.shards = 0;
        if (!(this.bot.mode === 'tas' && this.bot.tasCategory === 'any')) {
          this.progression.setShards(0);
        }
      }
      this.physics.bossArenaLocked = false;
      this.physics.zone2BossLocked = false;
      this.environment.setBossArenaState({ locked: false, phase2: false });
      this.audio.setBossMusicPhase(0);
      this.audio.setMusicContext({ zone: 'zone1', inCombat: false, bossPhase: 0 });
      this.audio.playDeathChord();
      visitorStream.recordDemoEvent('demo_player_death', { force: true });

      // Iconic Souls-like Death Sequence: explosive crystal shatter + slow-mo camera orbit + "LATTICE SHATTERED"
      this._deathOrigin.copy(this.physics.position);
      this.player.group.visible = false;
      this.combat.spawnFractureBurst(this._deathOrigin, 0x5eead4, 28);
      this.combat.spawnFractureBurst(this._deathOrigin, 0xf43f5e, 18);
      this.combat.cameraShake = 0.85;

      const diedInZone2 = isInZone2(this.physics.position.z);
      const useChasmCp = diedInZone2 && this.progression.state.checkpointZone === 'chasm_rest';
      this._deathRespawnTarget = useChasmCp ? 'chasm_rest' : 'sanctuary';
      this._deathSequenceTimer = this.bot.mode === 'tas' ? 0.35 : 2.6;
      this.hud.showDeathScreen(
        lostShards,
        useChasmCp ? 'CHASM REST MONOLITH' : 'SANCTUARY TUNNEL'
      );
      if (this.bot.mode === 'tas') this.bot.resetTasRun();
    }
    return 'hit';
  }

  _finishDeathRespawn() {
    this.hud.hideDeathScreen();
    this.player.group.visible = true;
    if (this._deathRespawnTarget === 'chasm_rest') {
      const cp = ZONE2_LANDMARKS.chasmCheckpoint;
      this.physics.position.set(cp.x, cp.y + 0.5, cp.z + 3.5);
    } else {
      this.physics.position.set(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z);
    }
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.player.resetTrails(this.physics.position);
    this.player.restoreFull();
    this.droneSquad.restoreAllFull(this.physics.position);
    for (const e of this.standardEnemies) e.reset();
    for (const be of this.biomeEnemies) be.reset();
    for (const z2e of this.zone2Enemies) z2e.reset();
    this.boss.reset();
    this.apexBoss.reset();
    this.khorVexis.reset();
    this.combat.clearLockOn();
  }

  handleEscape() {
    if (this.worldMap?.isOpen) {
      this.worldMap.close();
      return true;
    }
    if (this.codexModal?.isOpen) {
      this.codexModal.close();
      return true;
    }
    if (this.pauseOptions?.isOpen) {
      this.pauseOptions.close();
      return true;
    }
    if (this.onTitleScreen) {
      return true;
    }
    if (this.loadoutDrawer?.isOpen) {
      this.loadoutDrawer.close();
      return true;
    }
    if (this.skillLattice.isOpen) {
      this.skillLattice.close();
      return true;
    }
    if (this.waypointModalOpen) {
      this._closeWaypointModal();
      return true;
    }
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
      return true;
    }
    if (this.hud.tunerOpen) {
      this.hud.toggleTuner(false);
      return true;
    }
    this._openPauseOptions({ tab: 'audio' });
    return true;
  }

  onEnter() {
    this._isActive = true;
    this.paused = false;
    this._applyGameOptions();
    this.input.attach(document.querySelector('canvas.webgl'));
    this.player.resetTrails(this.physics.position);
    this._showTitleScreen();
  }

  onExit() {
    this._isActive = false;
    this.paused = false;
    this.onTitleScreen = false;
    this.titleScreen?.hide();
    this.pauseOptions?.close();
    this.codexModal?.close();
    this.worldMap?.close();
    this.loadoutDrawer?.close();
    this.gamepadNav?.clearFocus();
    this.worldMarkers?.hide();
    this.skillLattice.close();
    this._closeWaypointModal();
    this.voiceover.cancel();
    this.input.detach();
    this.hud.hide();
    this.audio.stopTitleTheme();
    this.audio.stopAmbience();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
  }

  update(elapsedTime, deltaTime, renderer) {
    if (!this._isActive) return;
    const rawDt = Math.min(Math.max(Math.abs(deltaTime || 0.016), 0.004), 0.05);

    // ALWAYS poll human input FIRST so Xbox Gamepad works seamlessly on Title Screen & EVERY 2D modal!
    const humanInput = this.input.poll(rawDt);

    // Route Gamepad UI Focus Navigation to whichever 2D overlay is currently topmost
    const topmostUi = this.pauseOptions?.isOpen
      ? { el: this.pauseOptions.card, onBack: () => this.pauseOptions.close() }
      : this.codexModal?.isOpen
      ? { el: this.codexModal.card, onBack: () => this.codexModal.close() }
      : this.worldMap?.isOpen
      ? { el: this.worldMap.card, onBack: () => this.worldMap.close() }
      : this.loadoutDrawer?.isOpen
      ? { el: this.loadoutDrawer.card, onBack: () => this.loadoutDrawer.close() }
      : this.waypointModalOpen
      ? { el: this.hud.waypointModal, onBack: () => this._closeWaypointModal() }
      : this.hud?.tunerOpen
      ? { el: this.hud.tunerDrawer, onBack: () => this.hud.toggleTuner(false) }
      : this.onTitleScreen
      ? {
          el: this.titleScreen.root,
          onBack: () => {
            if (this.titleScreen.loadDrawerOpen) {
              this.titleScreen.loadDrawerOpen = false;
              this.titleScreen._render();
            }
          },
        }
      : null;

    if (topmostUi) {
      if (humanInput.actions.audioUnlock && this.onTitleScreen && !this.audio._titleThemeActive) {
        const started = this.audio.startTitleTheme();
        if (started) this.titleScreen.setMusicActive(true);
      }
      this.gamepadNav.update(rawDt, humanInput, topmostUi.el, {
        onBack: topmostUi.onBack,
        onClickSound: (confirm) => this.audio.playUiClick(confirm),
      });
    } else {
      this.gamepadNav.clearFocus();
    }

    // 0. Live 3D Attract-Mode Camera Loop while on Title Screen
    if (this.onTitleScreen) {
      this.environment.update(elapsedTime, rawDt);
      this.atollEnv.update(elapsedTime, rawDt);
      this.chasmEnv.update(elapsedTime, rawDt);
      this.turbidity.material.uniforms.uTime.value = elapsedTime;
      this.flora.update(rawDt, elapsedTime, this.physics.position, 0, null);
      this.fauna.update(rawDt, elapsedTime, this.physics.position);
      this.livingFauna.update(rawDt, elapsedTime, this.physics.position);
      this.player.update(rawDt, elapsedTime, this.physics, { hasDrosteMomentum: false });

      // Sweeping scenic orbit showcasing the sunlit Atoll, Fluid Surface & Sanctuary Arch
      const orbitA = elapsedTime * 0.14;
      const camX = Math.sin(orbitA) * 26.0;
      const camZ = 14.0 + Math.cos(orbitA) * 14.0;
      const camY = 6.5 + Math.sin(elapsedTime * 0.25) * 3.8;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(0, 2.2, -4.0);
      return;
    }

    // 0B. Iconic Slow-Mo Death Sequence ("LATTICE SHATTERED")
    if (this._deathSequenceTimer > 0) {
      this._deathSequenceTimer -= rawDt;
      this.combat.update(rawDt * 0.45, elapsedTime, this.camera);
      this.environment.update(elapsedTime, rawDt * 0.4);
      this.chasmEnv.update(elapsedTime, rawDt * 0.4);
      const prog = 1 - Math.max(0, this._deathSequenceTimer) / 2.6;
      const orbitAng = this.cameraYaw + prog * 0.9;
      const pullDist = 8.0 + prog * 6.5;
      this.camera.position.set(
        this._deathOrigin.x + Math.sin(orbitAng) * pullDist,
        this._deathOrigin.y + 2.4 + prog * 2.5,
        this._deathOrigin.z + Math.cos(orbitAng) * pullDist
      );
      this.camera.lookAt(this._deathOrigin);
      if (this._deathSequenceTimer <= 0) {
        this._finishDeathRespawn();
      }
      return;
    }

    this._playtimeAccumSec += rawDt;

    // 1. Global gameplay hotkeys
    if (humanInput.actions.audioUnlock) this.audio.startAmbience();
    if (humanInput.actions.toggleTuner) this.hud.toggleTuner();
    if (humanInput.actions.toggleTutorial) {
      const on = this.tutorial.toggle();
      if (on && !this.tutorial.completed) this._speakCurrentTutorialStep();
    }
    if (humanInput.actions.cycleBotMode && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      this._cycleBotMode();
      if (this.bot.mode !== 'human') {
        visitorStream.recordDemoEvent('demo_ai_spectate');
      }
    }
    const effectiveHumanInput =
      this.activeRealm === 'tutorial' ? this.tutorial.filterInput(humanInput) : humanInput;

    if (effectiveHumanInput.actions.togglePause) {
      if (this.pauseOptions.isOpen) {
        this.pauseOptions.close();
      } else {
        this._openPauseOptions({ tab: 'audio' });
      }
    }
    if (effectiveHumanInput.actions.toggleOptions) {
      if (this.pauseOptions.isOpen) this.pauseOptions.close();
      else this._openPauseOptions({ tab: 'audio' });
    }
    if (effectiveHumanInput.actions.toggleCodex && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      if (this.codexModal.isOpen) {
        this.codexModal.close();
      } else {
        this._openCodexModal();
      }
    }
    if (effectiveHumanInput.actions.toggleMap && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      if (this.worldMap.isOpen) this.worldMap.close();
      else this._openWorldMap();
    }
    if (effectiveHumanInput.actions.toggleLoadout && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      this._toggleLoadoutDrawer();
    }
    if (humanInput.actions.uiCancel) {
      if (this.worldMap.isOpen) this.worldMap.close();
      else if (this.codexModal.isOpen) this.codexModal.close();
      else if (this.pauseOptions.isOpen) this.pauseOptions.close();
      else if (this.loadoutDrawer.isOpen) this.loadoutDrawer.close();
    }

    if (
      this.paused ||
      this.pauseOptions.isOpen ||
      this.codexModal.isOpen ||
      this.worldMap.isOpen ||
      this.loadoutDrawer.isOpen
    ) {
      if (this.activeRealm === 'tutorial') {
        this._syncHud(effectiveHumanInput, null);
      }
      return;
    }

    // 2. If inside 3D Skill Lattice Inspector, run Inspector camera & graph-snap loop!
    if (this.activeRealm === 'nexus' && this.skillLattice.isOpen) {
      this.nexusRealm.update(rawDt, elapsedTime, this.physics.position);
      this.skillLattice.update(rawDt, elapsedTime, {
        camera: this.camera,
        frameInput: humanInput,
      });
      this._syncHud(humanInput, null);
      return;
    }

    // If Waypoint modal is open, animate Nexus calmly without moving player
    if (this.activeRealm === 'nexus' && this.waypointModalOpen) {
      this.nexusRealm.update(rawDt, elapsedTime, this.physics.position);
      this.skillLattice.update(rawDt, elapsedTime);
      this._syncHud(humanInput, null);
      return;
    }

    const simScale = this.bot.mode !== 'human' ? this.bot.timeScale : 1.0;
    const scaledDt = Math.min(0.065, rawDt * simScale);
    const derivedStats = this._getActiveDerivedStats();
    const depthMods = this._getActiveDepthModifiers();

    // 3. Select active controller
    const frameInput =
      this.bot.mode === 'human' || this.activeRealm === 'nexus' || this.activeRealm === 'tutorial'
        ? effectiveHumanInput
        : this.bot.computeFrameInput(scaledDt, {
            physics: this.physics,
            player: this.player,
            enemies: this.standardEnemies,
            boss: this.boss,
            portal: this.portal,
            combat: this.combat,
            cameraYaw: this.cameraYaw,
          });

    const activeTargets =
      this.activeRealm === 'tutorial'
        ? [this.level0Realm.dummy]
        : this.activeRealm === 'nexus'
        ? [this.nexusRealm.dummy]
        : this.allCombatTargets;

    if (frameInput.actions.lockOn) {
      const target = this.combat.toggleLockOn(this.physics.position, activeTargets);
      if (target) {
        this.audio.playFloraChime(1.45);
        this._recordTutorialProgress('lockon');
      }
    }
    if (frameInput.actions.dodge) this._attemptDodge(frameInput);
    if (frameInput.actions.parry) this._attemptParry();
    if (frameInput.actions.heal) {
      const healed = this.player.useFlask() || this.activeRealm === 'tutorial';
      if (healed) {
        this.audio.playShardPickup();
        this.combat.spawnFractureBurst(this.physics.position, 0x6ee7b7, 12);
        const pt = this._projectToScreen(this.physics.position);
        if (pt) {
          this.hud.spawnDamagePopup(pt.x, pt.y - 20, `+${this.player.flaskHeal} INTEGRITY`, '#6ee7b7');
        }
        this._recordTutorialProgress('heal');
      }
    }
    if (frameInput.actions.lightAttack) this._attemptAttack(false);
    if (frameInput.actions.rangedPulse) this._attemptRangedPulse();
    if (frameInput.actions.heavyAttack) {
      // Smart Tri-Biome RMB/RT: fires biome-adaptive ranged pulse if target is distant (> 6.5m) or airborne!
      const lockDist = this.combat.lockedTarget?.alive
        ? this.physics.position.distanceTo(this.combat.lockedTarget.position)
        : Infinity;
      if (
        this.bot.mode === 'human' &&
        !this.portal.hasDrosteMomentum() &&
        ((this.combat.lockedTarget?.alive && lockDist > 6.8) ||
          (this.physics.currentBiome === 'air' && lockDist > 6.0))
      ) {
        this._attemptRangedPulse();
      } else {
        this._attemptAttack(true);
      }
    }
    if (frameInput.actions.cycleDroneStance) this._cycleDroneStance();
    if (frameInput.actions.droneStance) this._cycleDroneStance(frameInput.actions.droneStance);
    if (frameInput.actions.droneCombo) this._triggerDroneCombo();

    if (frameInput.actions.interact) {
      const repairedDrone =
        this.activeRealm === 'world'
          ? this.droneSquad.tryFieldRepairNearest(this.physics.position)
          : null;
      const sancPos = ATOLL_LANDMARKS.sanctuaryBeacon;
      const nearSanctuary =
        this.activeRealm === 'world' &&
        Math.hypot(this.physics.position.x - sancPos.x, this.physics.position.z - sancPos.z) < 6.5 &&
        Math.abs(this.physics.position.y - sancPos.y) < 4.5;

      if (this.activeRealm === 'tutorial') {
        if (this.level0Realm.isNearBeacon(this.physics.position)) {
          this.audio.playAttune();
          this.player.restoreFull();
          this.combat.spawnFractureBurst(this.level0Realm.beaconPos, 0x34d399, 18);
          this.hud.flashBanner('CALIBRATION BEACON ATTUNED · NOW SWIM THROUGH THE CYAN DROSTE PORTAL!', 2000);
          this._recordTutorialProgress('interact');
        } else {
          this.hud.flashBanner('MOVE CLOSER TO THE EMERALD BEACON ON THE WEST SIDE TO ATTUNE', 1500);
        }
      } else if (repairedDrone) {
        this.combat.spawnFractureBurst(repairedDrone.position, repairedDrone.colorHex, 18);
        this.audio.playAttune();
        this.hud.flashBanner(`${repairedDrone.name} FIELD-REPAIRED & BACK ONLINE!`, 1800);
      } else if (nearSanctuary) {
        this.player.restoreFull();
        this.droneSquad.restoreAllFull(this.physics.position);
        this._toggleLoadoutDrawer('craft');
      } else if (this.activeRealm === 'nexus') {
        this._handleNexusInteract();
      } else if (
        this._conduitFractureActive &&
        this.physics.position.distanceTo(this._conduitFracturePos) < 4.5
      ) {
        this.enterNexus();
        return;
      } else if (this.activeRealm === 'world' && this.chasmEnv.isNearCheckpoint(this.physics.position)) {
        // Light & Rest at Zone 2 Chasm Rest Monolith (Bonfire Checkpoint + Siphon-03 + Droste Shortcut!)
        this.player.restoreFull();
        this.progression.discoverZone('chasm_rest');
        this.progression.setCheckpointZone('chasm_rest');
        this.progression.markChasmShortcutUnlocked();
        const unlockedSiphon = this.progression.unlockDrone('siphon');
        this._syncProgressionWorldFlags();
        this.droneSquad.restoreAllFull(this.physics.position);
        for (const z2e of this.zone2Enemies) z2e.reset();
        this.audio.playAttune();
        if (unlockedSiphon) {
          this.hud.showToast('✦ DRONE UNLOCKED: SIPHON-03', 'Restorative Support Drone deployed!', '#5eead4');
        }
        this.hud.flashBanner(
          'CHASM REST CHECKPOINT LIT · FLASKS RESTORED · DROSTE SHORTCUT UNSEALED!',
          3000
        );
      } else if (this.activeRealm === 'world' && this.chasmEnv.isNearShortcut(this.physics.position)) {
        // Traverse Droste Shortcut Conduit back to Sanctuary Tunnel!
        this.audio.playPortalLoop();
        this.physics.position.set(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z);
        this.physics.velocity.set(0, 0, 0);
        this.player.resetTrails(this.physics.position);
        this.droneSquad.restoreAllFull(this.physics.position);
        this.hud.flashBanner('DROSTE SHORTCUT TRAVERSED · RETURNED TO SANCTUARY TUNNEL', 2200);
      } else if (this.fauna.isPlayerNearMonolith(this.physics.position)) {
        this._attuneAtMonolith();
        if (this.activeRealm === 'nexus') return;
      }
    }

    this.cameraYaw -= frameInput.lookX;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + frameInput.lookY, -0.68, 0.96);

    if (this.activeRealm === 'tutorial') {
      const lookMag = Math.abs(frameInput.lookX) + Math.abs(frameInput.lookY);
      if (lookMag > 0.002) {
        this._recordTutorialProgress('look', { delta: lookMag });
      }
      const horizMag = Math.hypot(frameInput.forward, frameInput.right);
      if (horizMag > 0.1) {
        this._recordTutorialProgress('move', { horiz: horizMag * rawDt });
      }
      if (frameInput.vertical > 0.1) {
        this._recordTutorialProgress('ascend', { vert: frameInput.vertical * rawDt });
      }
      if (frameInput.vertical < -0.1) {
        this._recordTutorialProgress('descend', { vert: Math.abs(frameInput.vertical) * rawDt });
      }
    }

    // 4. Hitstop & Physics Step
    this.combat.update(scaledDt, elapsedTime, this.camera);
    const dt = this.combat.hitstopTimer > 0 ? scaledDt * 0.08 : scaledDt;

    if (this.activeRealm === 'tutorial') {
      this.physics.step(dt, {
        input: frameInput,
        cameraYaw: this.cameraYaw,
        colliders: this.level0Realm.colliders,
        updrafts: this.level0Realm.updrafts,
        elapsedTime,
      });
      const radialDist = Math.hypot(this.physics.position.x, this.physics.position.z);
      if (radialDist > 17.2) {
        const s = 17.2 / radialDist;
        this.physics.position.x *= s;
        this.physics.position.z *= s;
      }

      if (this.level0Realm.checkDrostePortal(this.physics.position)) {
        this.portal.grantDrosteMomentum(derivedStats.drosteDuration || 6.5);
        this.audio.playPortalLoop();
        this.hud.flashBanner('DROSTE STRANGE-LOOP MOMENTUM ACQUIRED!', 1800);
        this._recordTutorialProgress('drosteLoop');
      }

      this.portal.momentumTimer = Math.max(0, this.portal.momentumTimer - dt);
      this.player.update(dt, elapsedTime, this.physics, {
        hasDrosteMomentum: this.portal.hasDrosteMomentum(),
      });
      this.droneSquad.update(dt, elapsedTime, {
        playerPos: this.physics.position,
        playerYaw: this.physics.facingYaw,
        player: this.player,
        targets: [this.level0Realm.dummy],
        lockedTarget: this.combat.lockedTarget,
        inNexus: false,
        onHitEnemy: ({ enemy, damage }) => {
          const pt = this._projectToScreen(enemy.position);
          if (pt) {
            this.hud.spawnDamagePopup(pt.x, pt.y - 16, `DRONE · ${damage}`, '#38bdf8');
          }
        },
      });

      this.level0Realm.update(dt, elapsedTime, this.physics.position, {
        onTrainingPulse: (dummy) => {
          if (this.player.isParrying()) {
            this.player.parryTimer = 0;
            this.player.parryDome.visible = false;
            this.combat.handlePerfectParry(this.player, dummy, this.audio, this.input, {
              derivedStats,
              portal: this.portal,
            });
            const pt = this._projectToScreen(dummy.position);
            if (pt) this.hud.spawnDamagePopup(pt.x, pt.y - 24, 'PERFECT PARRY!', '#fde047');
            this._recordTutorialProgress('parry');
          } else if (!this.physics.isInvulnerable()) {
            this.audio.playFloraChime(0.8);
          }
        },
      });

      this.combat.evaluatePlayerStrike(
        this.player,
        this.physics,
        [this.level0Realm.dummy],
        this.audio,
        this.input,
        {
          derivedStats,
          onHitEnemy: ({ enemy, result, attackKind, damageDealt }) => {
            const pt = this._projectToScreen(enemy.position);
            if (pt) {
              this.hud.spawnDamagePopup(
                pt.x,
                pt.y - 18,
                `${result.critical ? 'CRIT ' : ''}${damageDealt} (${attackKind.toUpperCase()})`,
                result.critical ? '#fde047' : '#5eead4'
              );
            }
          },
        }
      );

      this._updateCamera(rawDt);
      this.audio.updateDepth(2.0);
      this.audio.setMusicContext({ zone: 'nexus', inCombat: false, bossPhase: 0 });
      this._syncHud(frameInput, null);
      return;
    }

    if (this.activeRealm === 'nexus') {
      // Safe Zone Physics & Sparring Loop
      this.physics.step(dt, {
        input: frameInput,
        cameraYaw: this.cameraYaw,
        colliders: this.nexusRealm.colliders,
        updrafts: this.nexusRealm.updrafts,
        elapsedTime,
      });
      // Keep player inside Nexus sanctuary cylinder (radius 20m)
      const radialDist = Math.hypot(this.physics.position.x, this.physics.position.z);
      if (radialDist > 19.5) {
        const s = 19.5 / radialDist;
        this.physics.position.x *= s;
        this.physics.position.z *= s;
      }

      // Overhead Mini Droste Ring grants safe Plunge Slam momentum!
      if (this.nexusRealm.checkMiniDrosteRing(this.physics.position)) {
        this.portal.grantDrosteMomentum(derivedStats.drosteDuration || 6.5);
        this.audio.playPortalLoop();
        this.hud.flashBanner('TRAINING DROSTE MOMENTUM · PLUNGE SLAM THE DUMMY!', 1600);
      }

      this.portal.momentumTimer = Math.max(0, this.portal.momentumTimer - dt);
      this.player.update(dt, elapsedTime, this.physics, {
        hasDrosteMomentum: this.portal.hasDrosteMomentum(),
      });

      this.nexusRealm.update(dt, elapsedTime, this.physics.position, {
        onTrainingPulse: (dummy) => {
          if (this.player.isParrying()) {
            this.player.parryTimer = 0;
            this.player.parryDome.visible = false;
            this.combat.handlePerfectParry(this.player, dummy, this.audio, this.input, {
              derivedStats,
              portal: this.portal,
            });
            const pt = this._projectToScreen(dummy.position);
            if (pt) this.hud.spawnDamagePopup(pt.x, pt.y - 24, 'PERFECT PARRY DRILL!', '#fde047');
            this.hud.flashBanner('PERFECT PIEZO-DEFLECT DRILL · DUMMY STAGGERED!', 1500);
          } else if (!this.physics.isInvulnerable()) {
            // Safe zero-damage pulse feedback
            this.audio.playFloraChime(0.8);
            const pt = this._projectToScreen(this.physics.position);
            if (pt) this.hud.spawnDamagePopup(pt.x, pt.y - 20, 'PULSE (0 DMG · PARRY IT!)', '#38bdf8');
          }
        },
      });
      this.skillLattice.update(dt, elapsedTime);

      this.combat.evaluatePlayerStrike(
        this.player,
        this.physics,
        [this.nexusRealm.dummy],
        this.audio,
        this.input,
        {
          derivedStats,
          onHitEnemy: ({ enemy, result, attackKind, damageDealt }) => {
            const pt = this._projectToScreen(enemy.position);
            if (pt) {
              this.hud.spawnDamagePopup(
                pt.x,
                pt.y - 18,
                `${result.critical ? 'CRIT ' : ''}${damageDealt} (${attackKind.toUpperCase()})`,
                result.critical ? '#fde047' : '#5eead4'
              );
            }
          },
        }
      );

      this._updateCamera(rawDt);
      this.audio.updateDepth(4.0);
      this.audio.setMusicContext({ zone: 'nexus', inCombat: false, bossPhase: 0 });
      this._syncHud(frameInput, null);
      return;
    }

    // --- WORLD REALM LOOP ---
    const inFold = this.portal.update(dt, elapsedTime, this.physics);
    if (!inFold) {
      this.physics.step(dt, {
        input: frameInput,
        cameraYaw: this.cameraYaw,
        colliders: this.allWorldColliders,
        updrafts: this.allUpdrafts,
        elapsedTime,
        onBiomeTransition: ({ from, to, position }) => {
          if (from === 'fluid' || to === 'fluid') {
            this.audio.playSurfaceBreach(to === 'fluid');
            this.combat.spawnFractureBurst(position, 0x5eead4, 16);
          }
          if (to === 'land' || to === 'air') {
            this.progression.discoverZone(to);
          }
          visitorStream.recordDemoEvent('demo_biome_change');
          const label =
            to === 'air'
              ? 'ENTERING AIR BIOME · STRATOSPHERE SPIRES'
              : to === 'land'
              ? 'ENTERING LAND BIOME · VOLCANIC SILICATE ATOLL'
              : 'SUBMERGED · UNDERFLUID BASIN';
          this.hud.flashBanner(label, 1400);
        },
        onDiveSlamImpact: ({ biome, position, intensity }) => {
          this.audio.playLithicHit(true);
          this.combat.cameraShake = Math.max(this.combat.cameraShake, 0.45 * intensity);
          this.combat.spawnFractureBurst(position, biome === 'land' ? 0xf97316 : 0x22d3ee, 22);
          // AoE Meteor Dive shockwave damages & staggers nearby foes!
          for (const e of this.allCombatTargets) {
            if (!e?.alive) continue;
            const d = e.position.distanceTo(position);
            if (d < 8.5) {
              const dir = e.position.clone().sub(position).normalize();
              e.takeDamage?.(Math.round(34 * intensity), dir, { heavy: true, plunge: true });
              e.enterStagger?.(1.8);
            }
          }
          this.hud.flashBanner(
            biome === 'land' ? 'METEOR SEISMIC SLAM!' : 'HYDRO-CAVITATION PLUNGE!',
            1300
          );
        },
      });
      this.portal.checkTraversal(this.physics.position, this.physics.velocity);
    }
    this.portal.checkEnemyTraversal(this.standardEnemies);

    // Track zone discovery automatically (Zone 1 & Interconnected Zone 2!)
    if (this.physics.position.z < 4) this.progression.discoverZone('canyon');
    if (this.physics.position.z < -24) this.progression.discoverZone('cathedral');
    if (this.physics.position.z < -64) this.progression.discoverZone('chasm');
    if (this.physics.position.z < -150) this.progression.discoverZone('chasm_rest');
    if (this.physics.position.z < -204) this.progression.discoverZone('arbitral_sanctum');

    // Animate & check golden Conduit Fracture portal after boss kill
    if (this._conduitFractureActive) {
      this.conduitOuterRing.rotation.z = elapsedTime * 0.7;
      this.conduitInnerRing.rotation.z = -elapsedTime * 1.1;
      this.conduitCore.rotation.y = elapsedTime * 1.4;
      if (
        this.bot.mode === 'human' &&
        this.physics.position.distanceTo(this._conduitFracturePos) < 2.2
      ) {
        this.enterNexus();
        return;
      }
    }

    if (this.portal.checkCachePickup(this.physics.position)) {
      const gained = Math.round(150 * (depthMods.shardScale || 1));
      this.player.shards += gained;
      if (!(this.bot.mode === 'tas' && this.bot.tasCategory === 'any')) {
        this.progression.setShards(this.player.shards);
      }
      this.player.restoreFull();
      this.combat.spawnFractureBurst(this.portal.cachePos, 0xfde047, 24);
      this.audio.playAttune();
      this.hud.flashBanner(`RESONANCE CACHE CLAIMED · +${gained} SHARDS!`, 2200);
    }

    const recoveredShards = this.combat.checkCorpseRecovery(this.physics.position);
    if (recoveredShards > 0) {
      this.player.shards += recoveredShards;
      if (!(this.bot.mode === 'tas' && this.bot.tasCategory === 'any')) {
        this.progression.setShards(this.player.shards);
      }
      this.audio.playShardPickup();
      this.hud.flashBanner(`FRACTURE-DROP RECOVERED · +${recoveredShards} SHARDS`, 2000);
    }

    this.player.update(dt, elapsedTime, this.physics, {
      hasDrosteMomentum: this.portal.hasDrosteMomentum(),
    });
    this.environment.update(elapsedTime, dt);
    this.atollEnv.update(elapsedTime, dt);
    this.chasmEnv.update(elapsedTime, dt);
    this.combat.updateShardMotes(dt, this.physics.position, () => {
      this.audio.playShardPickup();
    });
    this.turbidity.material.uniforms.uTime.value = elapsedTime;
    const lowPerf = this.progression.getOptions().graphicsQuality === 'performance';
    this.turbidity.points.visible = !lowPerf && this.physics.currentBiome === 'fluid';
    this.flora.update(
      dt,
      elapsedTime,
      this.physics.position,
      this.physics.velocity.length(),
      this.audio
    );
    this.fauna.update(dt, elapsedTime, this.physics.position);
    this.livingFauna.update(dt, elapsedTime, this.physics.position);

    // Smoothly grade sky, fog, and lighting to Zone 2 (Fracture Chasm) or active Zone 1 biome palette
    const inZ2 = isInZone2(this.physics.position.z);
    const pal = inZ2 ? ZONE2_PALETTE : BIOME_PALETTES[this.physics.currentBiome] || BIOME_PALETTES.fluid;
    const blend = Math.min(1, rawDt * 2.6);
    this.scene.background.lerp(pal.bg, blend);
    this.scene.fog.color.lerp(pal.fog, blend);
    const targetFog = this.physics.currentBiome === 'fluid' ? this.tuning.fogDensity : pal.fogDensity;
    this.scene.fog.density += (targetFog - this.scene.fog.density) * blend;
    this.worldAmbientLight.color.lerp(pal.ambient, blend);
    this.worldSunLight.color.lerp(pal.sun, blend);
    this.worldSunLight.intensity += (pal.sunIntensity - this.worldSunLight.intensity) * blend;

    const effTelegraphScale =
      this.tuning.telegraphScale *
      (depthMods.telegraphScale || 1.0) *
      (1 + (derivedStats.telegraphReadBonus || 0));

    for (const enemy of this.standardEnemies) {
      enemy.update(
        dt,
        elapsedTime,
        this.physics.position,
        this.audio,
        (dmg, dir, attacker, meta) => this._handlePlayerHit(dmg, dir, attacker, meta),
        { telegraphScale: effTelegraphScale, xenolang: this.xenolang }
      );
    }

    this.boss.update(
      dt,
      elapsedTime,
      this.physics.position,
      this.physics,
      this.audio,
      this.xenolang,
      (dmg, dir, attacker, meta) => this._handlePlayerHit(dmg, dir, attacker, meta),
      { telegraphScale: effTelegraphScale }
    );

    // Update Land, Air & Abyssal Vent Stronghold Guardians + 3-Phase Tri-Biome Apex Boss
    for (const be of this.biomeEnemies) {
      be.update(
        dt,
        elapsedTime,
        this.physics.position,
        this.audio,
        (dmg, dir, attacker, meta) => this._handlePlayerHit(dmg, dir, attacker, meta),
        { telegraphScale: effTelegraphScale }
      );
    }

    this.apexBoss.update(
      dt,
      elapsedTime,
      this.physics.position,
      (dmg, dir, attacker, meta) => this._handlePlayerHit(dmg, dir, attacker, meta),
      { telegraphScale: effTelegraphScale }
    );

    // Update Interconnected Zone 2 Enemies & 3-Phase Boss KHOR-VEXIS
    for (const z2e of this.zone2Enemies) {
      z2e.update(
        dt,
        elapsedTime,
        this.physics.position,
        this.audio,
        (dmg, dir, attacker, meta) => this._handlePlayerHit(dmg, dir, attacker, meta),
        { telegraphScale: effTelegraphScale }
      );
    }
    this.khorVexis.update(
      dt,
      elapsedTime,
      this.physics.position,
      this.audio,
      (dmg, dir, attacker, meta) => this._handlePlayerHit(dmg, dir, attacker, meta),
      { telegraphScale: effTelegraphScale }
    );

    // Adaptive Multi-Layer Soundtrack Context (Exploration <-> Combat <-> Per-Boss Theme!)
    const activeBossObj =
      this.khorVexis.alive && this.khorVexis.engaged
        ? this.khorVexis
        : this.apexBoss.alive && this.apexBoss.engaged
        ? this.apexBoss
        : this.boss.alive && this.boss.engaged
        ? this.boss
        : null;
    const nearHostileInCombat =
      !isInSanctuarySafeZone(this.physics.position.x, this.physics.position.y, this.physics.position.z) &&
      this.allCombatTargets.some(
        (t) =>
          t?.alive &&
          !t.isBoss &&
          t.position &&
          (t.state === 'TELEGRAPH' ||
            t.state === 'LUNGE' ||
            t.state === 'ATTACK' ||
            t.position.distanceTo(this.physics.position) < 16.5)
      );
    if (nearHostileInCombat) {
      this._combatMusicCooldown = 3.2;
    } else {
      this._combatMusicCooldown = Math.max(0, this._combatMusicCooldown - rawDt);
    }
    this.audio.setMusicContext({
      zone: inZ2 ? 'zone2' : 'zone1',
      inCombat: this._combatMusicCooldown > 0,
      bossId: activeBossObj?.id || null,
      bossPhase: activeBossObj ? activeBossObj.phase || 1 : 0,
    });

    // Update 3-Slot Helper Drone Squad & Biome-Adaptive Ranged Pulses
    this.droneSquad.update(dt, elapsedTime, {
      playerPos: this.physics.position,
      playerYaw: this.physics.facingYaw,
      player: this.player,
      targets: this.allCombatTargets,
      lockedTarget: this.combat.lockedTarget,
      inNexus: false,
      onHitEnemy: ({ enemy, result, damage }) => {
        const pt = this._projectToScreen(enemy.position);
        if (pt) this.hud.spawnDamagePopup(pt.x, pt.y - 12, `DRONE ${damage}`, '#5eead4');
        if (result?.killed) {
          const awarded = Math.round((enemy.shardReward || 50) * (derivedStats.shardBonusMult || 1.0));
          this._handleEnemyKilledRewards(enemy, awarded);
        }
      },
    });

    this.combat.updateRangedPulses(dt, this.allCombatTargets, this.audio, this.input, {
      derivedStats,
      onHitEnemy: ({ enemy, damageDealt }) => {
        const pt = this._projectToScreen(enemy.position);
        if (pt) this.hud.spawnDamagePopup(pt.x, pt.y - 16, `${damageDealt} PULSE`, '#c084fc');
      },
      onEnemyKilled: ({ enemy, shardsAwarded }) => this._handleEnemyKilledRewards(enemy, shardsAwarded),
    });

    this.combat.evaluatePlayerStrike(
      this.player,
      this.physics,
      this.allCombatTargets,
      this.audio,
      this.input,
      {
        derivedStats,
        onHitEnemy: ({ enemy, result, attackKind, counterTriggered }) => {
          const pt = this._projectToScreen(enemy.position);
          if (pt) {
            const label = result.armorShattered
              ? 'ARMOR SHATTERED!'
              : counterTriggered
              ? 'HARMONIC COUNTER!'
              : result.critical
              ? `CRIT · ${attackKind.toUpperCase()}!`
              : attackKind === 'plunge'
              ? 'PLUNGE SLAM!'
              : 'FRACTURE';
            this.hud.spawnDamagePopup(
              pt.x,
              pt.y - 18,
              label,
              counterTriggered
                ? '#e879f9'
                : result.critical || result.armorShattered
                ? '#fde047'
                : '#67e8f9'
            );
          }

          if (result.armorShattered) {
            this.xenolang.speak('sentinel', 'armorBreak', { priority: true });
            this.hud.flashBanner(`${enemy.name} ARMOR SHATTERED!`, 1800);
          }
          if (
            this.tutorial.recordEvent('hit', {
              lockedOn: Boolean(this.combat.lockedTarget),
            })
          ) {
            this.audio.playShardPickup();
            this._speakCurrentTutorialStep();
          }
        },
        onEnemyKilled: ({ enemy, shardsAwarded }) => {
          // CombatSystem already added shardsAwarded to this.player.shards; undo double-add and route through unified rewards
          this.player.shards = Math.max(0, this.player.shards - shardsAwarded);
          this._handleEnemyKilledRewards(enemy, shardsAwarded);
        },
      }
    );

    // Test player strikes against Sanctuary Tunnel Practice Crystals (risk-free combat sandbox!)
    if (
      this.player.attackTimer > 0 &&
      !this.player.attackDidHit &&
      isInSanctuarySafeZone(this.physics.position.x, this.physics.position.y, this.physics.position.z)
    ) {
      const fwd = new THREE.Vector3(-Math.sin(this.physics.facingYaw), 0, -Math.cos(this.physics.facingYaw));
      const strikePos = this.physics.position.clone().addScaledVector(fwd, 1.85);
      const isHeavy = this.player.attackKind === 'heavy' || this.player.attackKind === 'plunge';
      const crystalHits = this.environment.testPracticeCrystalHit(strikePos, isHeavy ? 2.8 : 2.1, {
        heavy: isHeavy,
      });
      if (crystalHits.length > 0) {
        this.player.attackDidHit = true;
        for (const pc of crystalHits) {
          this.audio.playPracticeChime(pc.pitch);
          this.combat.spawnFractureBurst(pc.position, isHeavy ? 0xfde047 : 0x5eead4, 14);
          const pt = this._projectToScreen(pc.position);
          if (pt) {
            this.hud.spawnDamagePopup(
              pt.x,
              pt.y - 18,
              isHeavy ? 'PRACTICE HEAVY · 52' : 'PRACTICE SLASH · 28',
              isHeavy ? '#fde047' : '#5eead4'
            );
          }
        }
      }
    }

    // Progressive Codex proximity encounter scan (every 0.35s)
    this._encounterCheckAccum += rawDt;
    if (this._encounterCheckAccum >= 0.35) {
      this._encounterCheckAccum = 0;
      this._scanCodexEncounters();
    }

    this._updateCamera(rawDt);

    if (renderer) {
      this.portal.renderLivePortals(renderer, this.scene, this.camera);
    }

    // Update projected world-space faction markers (Only Unlocked Allies vs Hostiles vs Bosses)
    this.worldMarkers.update({
      camera: this.camera,
      playerPos: this.physics.position,
      drones: this.droneSquad.getUnlockedDrones(),
      targets: this.allCombatTargets,
      lockedTarget: this.combat.lockedTarget,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    });

    this.audio.updateDepth(this.physics.position.y, this.physics.currentBiome);
    this._syncHud(frameInput, {
      playerPos: this.physics.position,
      cameraYaw: this.cameraYaw,
      enemies: [...this.standardEnemies, ...this.biomeEnemies],
      boss: this.apexBoss.alive && this.apexBoss.engaged ? this.apexBoss : this.boss,
      monolithPos: this.fauna.monolithPos,
      portal: this.portal,
      updrafts: this.allUpdrafts,
      corpsePos: this.combat.fractureDrop?.position || null,
    });
  }

  _detectIncomingParryCue(dt) {
    this._parryCueCooldown = Math.max(0, this._parryCueCooldown - dt);
    if (this.bot.mode !== 'human' || this.skillLattice.isOpen || this.waypointModalOpen) {
      return null;
    }

    const pPos = this.physics.position;
    let cueTargetPos = null;
    let parryable = true;

    if (this.activeRealm === 'nexus' || this.activeRealm === 'tutorial') {
      const d = this.activeRealm === 'tutorial' ? this.level0Realm.dummy : this.nexusRealm.dummy;
      if (
        (d.state === 'TELEGRAPH' && d.stateTimer < 0.35) ||
        (d.state === 'PULSE' && d.position.distanceTo(pPos) < 9.0)
      ) {
        cueTargetPos = d.position;
        parryable = true;
      }
    } else {
      // Boss attacks
      if (this.boss.alive && this.boss.engaged) {
        if (Array.isArray(this.boss.orbs)) {
          for (const o of this.boss.orbs) {
            if (!o.reflected && o.mesh.position.distanceTo(pPos) < 6.2) {
              cueTargetPos = o.mesh.position;
              parryable = true;
              break;
            }
          }
        }
        if (!cueTargetPos && this.boss.state === 'TELEGRAPH' && this.boss.stateTimer < 0.38) {
          cueTargetPos = this.boss.position;
          parryable = true;
        }
        if (!cueTargetPos && this.boss.state === 'SHOCKWAVE' && this.boss.position.distanceTo(pPos) < 16) {
          cueTargetPos = this.boss.position;
          parryable = true;
        }
        if (!cueTargetPos && this.boss.state === 'VORTEX' && this.boss.position.distanceTo(pPos) < 14) {
          cueTargetPos = this.boss.position;
          parryable = false;
        }
      }

      // Standard enemies
      if (!cueTargetPos) {
        for (const e of this.standardEnemies) {
          if (!e.alive) continue;
          const dist = e.position.distanceTo(pPos);
          if (e.name === 'Shard Stalker' && dist < 8.5 && ((e.state === 'TELEGRAPH' && e.stateTimer < 0.34) || e.state === 'LUNGE')) {
            cueTargetPos = e.position;
            parryable = true;
            break;
          }
          if (e.name === 'Basalt Sentinel' && dist < 12.5 && ((e.state === 'TELEGRAPH' && e.stateTimer < 0.38) || e.state === 'SHOCKWAVE')) {
            cueTargetPos = e.position;
            parryable = true;
            break;
          }
          if (e.name === 'Prism Weaver' && Array.isArray(e.projectiles)) {
            for (const proj of e.projectiles) {
              if (!proj.reflected && proj.mesh.position.distanceTo(pPos) < 5.6) {
                cueTargetPos = proj.mesh.position;
                parryable = true;
                break;
              }
            }
            if (cueTargetPos) break;
          }
          if (e.name === 'Magma Geode' && dist < 7.5 && e.state === 'TELEGRAPH' && e.stateTimer < 0.42) {
            cueTargetPos = e.position;
            parryable = false;
            break;
          }
        }
      }
    }

    if (!cueTargetPos) return null;
    if (this._parryCueCooldown <= 0) {
      this._parryCueCooldown = 0.72;
      this.audio.playParryCue();
    }
    const proj = this._projectToScreen(cueTargetPos);
    if (!proj) return null;
    return { x: proj.x, y: proj.y, parryable };
  }

  _updateCamera(rawDt) {
    if (this.combat.lockedTarget?.alive) {
      const toTarget = this.combat.lockedTarget.position.clone().sub(this.physics.position);
      const desiredYaw = Math.atan2(-toTarget.x, -toTarget.z);
      let diff = desiredYaw - this.cameraYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.cameraYaw += diff * Math.min(1, rawDt * 6.5);

      // Gentle 3D vertical altitude alignment while locked on & not explicitly ascending/descending
      const dy = this.combat.lockedTarget.position.y - this.physics.position.y;
      const dist = toTarget.length();
      if (dist < 14 && Math.abs(dy) > 0.35 && this.bot.mode === 'human') {
        this.physics.velocity.y += THREE.MathUtils.clamp(dy * 1.85, -4.5, 4.5) * rawDt;
      }
    }

    const camDist = this.activeRealm === 'world' && this.boss.engaged ? 9.2 : 7.4;
    const idealPos = new THREE.Vector3(
      this.physics.position.x + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * camDist,
      this.physics.position.y + Math.sin(this.cameraPitch) * camDist + 1.8,
      this.physics.position.z + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * camDist
    );
    idealPos.y = Math.max(this.physics.floorY + 0.5, idealPos.y);

    this._camPos.lerp(idealPos, Math.min(1, rawDt * 9.0));
    const idealLook = this.combat.lockedTarget?.alive
      ? this.physics.position.clone().lerp(this.combat.lockedTarget.position, 0.44)
      : this.physics.position.clone().add(new THREE.Vector3(0, 0.7, 0));
    this._camLook.lerp(idealLook, Math.min(1, rawDt * 10.0));

    this.camera.position.copy(this._camPos);
    if (!this._reducedMotion && this.combat.cameraShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.combat.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.combat.cameraShake;
    }
    this.camera.lookAt(this._camLook);
  }

  _syncHud(frameInput, radarData) {
    const derived = this._getActiveDerivedStats();
    const depthMods = this._getActiveDepthModifiers();

    let zoneName = 'THE CRYSTALLINE NEXUS';
    let contextPrompt = '';

    if (this.activeRealm === 'tutorial') {
      zoneName = 'LEVEL 0 · CALIBRATION CHAMBER';
      if (this.level0Realm.isNearBeacon(this.physics.position)) {
        contextPrompt = '{KEY} ATTUNE CALIBRATION BEACON';
      }
    } else if (this.activeRealm === 'nexus') {
      const station = this.nexusRealm.getNearestStation(this.physics.position);
      if (station && !this.skillLattice.isOpen && !this.waypointModalOpen) {
        contextPrompt = `{KEY} ${station.label}`;
      }
    } else {
      zoneName = getAtollZoneLabel(
        this.physics.position.x,
        this.physics.position.y,
        this.physics.position.z,
        this.physics.currentBiome
      );
      const downedDrone = this.droneSquad.getNearestDownedDrone(this.physics.position, 4.4);
      const sancPos = ATOLL_LANDMARKS.sanctuaryBeacon;
      const nearSanctuary =
        Math.hypot(this.physics.position.x - sancPos.x, this.physics.position.z - sancPos.z) < 6.5 &&
        Math.abs(this.physics.position.y - sancPos.y) < 4.5;

      if (downedDrone) {
        contextPrompt = `{KEY} FIELD-REPAIR ${downedDrone.name}`;
      } else if (this.chasmEnv.isNearCheckpoint(this.physics.position)) {
        contextPrompt = `{KEY} LIGHT CHASM REST MONOLITH · RESTORE FLASKS & SET CHECKPOINT`;
      } else if (this.chasmEnv.isNearShortcut(this.physics.position)) {
        contextPrompt = `{KEY} TRAVERSE DROSTE SHORTCUT → SANCTUARY TUNNEL`;
      } else if (nearSanctuary) {
        contextPrompt = `{KEY} ATOLL SANCTUARY FORGE · CRAFT, EVOLVE & HEAL SQUAD`;
      } else if (
        this._conduitFractureActive &&
        this.physics.position.distanceTo(this._conduitFracturePos) < 4.5
      ) {
        contextPrompt = '{KEY} ENTER CONDUIT FRACTURE → CRYSTALLINE NEXUS';
      }
    }

    const parryCue = this._detectIncomingParryCue(0.016);
    this.hud.updateParryFlash(parryCue, frameInput?.activeDevice || 'kbm');
    const activeBoss =
      this.activeRealm === 'world'
        ? this.khorVexis.alive && this.khorVexis.engaged
          ? this.khorVexis
          : this.apexBoss.alive && this.apexBoss.engaged
          ? this.apexBoss
          : this.boss.alive && this.boss.engaged
          ? this.boss
          : null
        : null;

    this.hud.sync({
      integrityPct: (this.player.integrity / Math.max(1, this.player.maxIntegrity)) * 100,
      chargePct: (this.player.charge / Math.max(1, this.player.maxCharge)) * 100,
      flasks: this.player.flasks,
      maxFlasks: this.player.maxFlasks,
      depthY: this.physics.position.y,
      biome:
        this.activeRealm === 'nexus' || this.activeRealm === 'tutorial'
          ? 'fluid'
          : this.physics.currentBiome,
      droneSnap: this.droneSquad.getHudSnapshot(),
      zoneName,
      loopDepth: this.portal.loopDepth,
      shards: this.player.shards,
      bossCores: this.progression.state.bossCores,
      xenoglossRank: derived.xenoglossRank,
      depthLabel: depthMods.label,
      deepestDepthCleared: this.progression.state.deepestDepthCleared,
      nexusUnlocked: this.progression.state.nexusUnlocked,
      activeRealm: this.activeRealm,
      voiceMode: this.progression.state.voiceMode,
      locale: this.progression.state.locale,
      counterResonanceSec: this.player.counterResonanceTimer,
      drosteMomentumSec: this.portal.momentumTimer,
      lockedTarget: this.combat.lockedTarget,
      boss: activeBoss,
      nearMonolith:
        this.activeRealm === 'world' && this.fauna.isPlayerNearMonolith(this.physics.position),
      hasCorpseDrop: this.activeRealm === 'world' && Boolean(this.combat.fractureDrop),
      contextPrompt,
      activeDevice: frameInput.activeDevice,
      gamepadConnected: frameInput.gamepadConnected,
      pointerLocked: frameInput.pointerLocked,
      tutorialSnap:
        this.activeRealm === 'tutorial' || this.activeRealm === 'world'
          ? this.tutorial.getSnapshot(frameInput.activeDevice)
          : null,
      botSnap: this.bot.getHudSnapshot(),
      paused: this.paused,
      radarData,
    });
  }

  dispose() {
    this.onExit();
    this.level0Realm?.dispose();
    this.skillLattice.dispose();
    this.voiceover.dispose();
    this.portal.dispose();
    this.audio.dispose();
    this.hud.dispose();
    this.loadoutDrawer?.dispose();
    this.titleScreen?.dispose();
    this.pauseOptions?.dispose();
    this.codexModal?.dispose();
    this.worldMap?.dispose();
    this.worldMarkers?.dispose();
  }
}
