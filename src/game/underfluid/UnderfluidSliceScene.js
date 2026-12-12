/**
 * UnderfluidSliceScene (v4) — 3-Zone Underfluid Basin + Isolated 3D Crystalline Nexus Safe Zone,
 * Interactive 3D Audiovisual 5-Spoke Skill Lattice + Synergy Hyperedges,
 * 4-Stage XENOGLOSS Decoding + Archivist NPC, Sequential Translator Relay Voiceover,
 * Endless Depth Scaling (Depth I -> II -> III...) & Dual Any%/Depth+ TAS Speedruns
 */

import * as THREE from 'three';
import {
  createAbyssalSkyboxMaterial,
  createTurbidityParticles,
} from './shaders/underfluidShaders.js';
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
  getZoneFloorY,
  isInSanctuarySafeZone,
  isInZone2,
} from './systems/AtollWorldMath.js';
import { computeCodexStats, getCodexEntryIdForEntity } from './data/codexCatalog.js';
import {
  LEVEL1_ENCOUNTER_SPAWNS,
  LEVEL1_LANDMARKS,
  LEVEL2_TOPOLOGY,
  TITLE_CAMERA_SHOTS,
} from './data/levelTopology.js';
import {
  LEVEL1_DUNGEON_GRAPH,
  LEVEL2_DUNGEON_GRAPH,
  clampPointToDungeon,
  findNearestChamber,
  isGateRequirementMet,
} from './data/dungeonGraph.js';
import { getWorldMapRegions } from './data/worldMapManifest.js';
import { GamepadUiNavigator } from './systems/GamepadUiNavigator.js';
import { FractureChasmEnvironment, ZONE2_PALETTE } from './systems/FractureChasmEnvironment.js';
import { KhorVexisBoss, createZone2Enemies } from './entities/Zone2Entities.js';
import { visitorStream } from '../../services/visitorStream.js';
import { HelperDroneSquad } from './systems/HelperDroneSquad.js';
import {
  SOCKET_CORE_MAP,
  createItemInstance,
  rollBiomeLootDrop,
  rollEnemyLootDrop,
} from './systems/RpgEvolutionSystem.js';
import { OPTIONAL_DIRECTIVES, evaluateObjectives } from './data/objectivesCatalog.js';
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
import { ObjectivesModal } from './ui/ObjectivesModal.js';
import { LootDiscoveryModal } from './ui/LootDiscoveryModal.js';
import {
  buildTelemetryExportReport,
  computeLootTableExpectedRareRate,
  telemetryReportToCsv,
} from './systems/telemetryExport.js';
import { WorldMarkersOverlay } from './ui/WorldMarkersOverlay.js';
import { CreditsOverlay } from './ui/CreditsOverlay.js';

const DEFAULT_TUNING = Object.freeze({
  linearDrag: 2.45,
  dashSpeed: 24.5,
  telegraphScale: 1.0,
  parryWindow: 0.36,
  fogDensity: 0.014,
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
    this.act3Enabled = false; // Act III (Volcanic Atoll Land & Sky Spires + Aether-Khar) gated out of Levels 1–2 Vertical Slice
    this.codexRevealAll = false;
    this._reducedMotion = false;
    this._playtimeAccumSec = 0;
    this._posSaveAccum = 0;
    this._encounterCheckAccum = 0;
    this._lastPracticeHitId = 0;
    this._deathSequenceTimer = 0;
    this._deathOrigin = new THREE.Vector3();
    this._bossCutscene = null;
    this._creditsDelayTimer = 0;
    this._titleReelTime = 0;
    this._titleShotIdx = -1;
    this._trailerActive = false;
    this._trailerTime = 0;
    this._trailerShotIdx = -1;
    this._trailerRecorder = null;
    this._trailerChunks = [];
    this._showAiTelemetry = false;
    this._sessionStats = {
      damageLog: [], // { t, dmg }
      parryAttempts: 0,
      parries: 0,
      dodges: 0,
      kills: 0,
      bossKills: 0,
    };
    this._shallowsKills = 0;
    this._hasShownLootHint = false;
    this._combatMusicCooldown = 0;
    this._pendingLevel0Deploy = false;
    this._lastHubTab = 'map';

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(WORLD_BG_HEX);
    this.scene.fog = new THREE.FogExp2(WORLD_BG_HEX, DEFAULT_TUNING.fogDensity);

    // Zone-reactive procedural Abyssal Skybox Dome (follows camera seamlessly across Level 1, Level 2 & Nexus)
    this.skyboxMat = createAbyssalSkyboxMaterial();
    this.skyboxMesh = new THREE.Mesh(new THREE.SphereGeometry(195, 32, 20), this.skyboxMat);
    this.skyboxMesh.frustumCulled = false;
    this.skyboxMesh.renderOrder = -100;
    this.scene.add(this.skyboxMesh);
    this._skyClock = 0;

    this.camera = new THREE.PerspectiveCamera(
      64,
      this.viewportWidth / this.viewportHeight,
      0.1,
      260
    );

    this.tuning = { ...DEFAULT_TUNING };
    this.assistPreset = 'classic';
    this.damageTakenScale = 1.0;
    this._parryCueCooldown = 0;
    this.paused = false;
    this.activeRealm = 'world'; // 'tutorial' | 'world' | 'nexus'
    this.waypointModalOpen = false;
    this._conduitFractureActive = false;
    const cf = LEVEL1_LANDMARKS.conduitFracturePos;
    this._conduitFracturePos = new THREE.Vector3(cf.x, cf.y, cf.z);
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
    this.physics.allowSurfaceBreach = this.act3Enabled;
    this.environment = new LevelEnvironment();
    this.worldRoot.add(this.environment.group);

    // Seamless Land + Air Atoll Biomes & Fluid Surface Membrane + Interconnected Zone 2 (Fracture Chasm)
    this.atollEnv = new TriBiomeAtollEnvironment();
    this.atollEnv.setAct3Visible(this.act3Enabled);
    this.worldRoot.add(this.atollEnv.group);

    this.chasmEnv = new FractureChasmEnvironment();
    this.worldRoot.add(this.chasmEnv.group);
    this.allUpdrafts = [
      ...this.environment.updrafts,
      ...(this.act3Enabled ? this.atollEnv.updrafts : []),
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
    this.livingFauna.group.visible = this.act3Enabled;
    this.worldRoot.add(this.livingFauna.group);

    this.standardEnemies = LEVEL1_ENCOUNTER_SPAWNS.map((sp) => {
      const homePos = new THREE.Vector3(sp.pos[0], sp.pos[1], sp.pos[2]);
      if (sp.type === 'weaver') {
        return new PrismWeaver({ id: sp.id, homePos, worldScene: this.worldRoot });
      }
      if (sp.type === 'geode') {
        return new MagmaGeode({ id: sp.id, homePos });
      }
      if (sp.type === 'sentinel') {
        return new BasaltSentinel({ id: sp.id, homePos });
      }
      return new ShardStalker({ id: sp.id, homePos });
    });
    for (const e of this.standardEnemies) {
      this.worldRoot.add(e.group);
    }

    // 2-Phase Boss in the Abyssal Cathedral (z = -290)
    const vh = LEVEL1_LANDMARKS.vexKharHome;
    this.boss = new BossLeviathan({
      worldScene: this.worldRoot,
      homePos: new THREE.Vector3(vh.x, vh.y, vh.z),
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
        this.physics.vexKharVeilSolid = false;
        this.environment.setBossVeilActive(false);
        this.environment.setBossArenaState({ locked: false, phase2: false });
        this.audio.setBossMusicPhase(0);
        this.audio.playBossDefeatedChord();
        this.xenolang.speak('boss', 'defeated', { priority: true });
        visitorStream.recordDemoEvent('demo_boss_defeat', { force: true });
        this._recordCodexDefeat(this.boss);
        setTimeout(() => this.xenolang.speak('player', 'victory', { priority: true }), 1400);

        this._sessionStats.bossKills += 1;
        this.physics.zone2Unlocked = true;
        this.chasmEnv.setSealOpen(true);

        const isAnyBaseTas = this.bot.mode === 'tas' && this.bot.tasCategory === 'any';
        if (!isAnyBaseTas) {
          const depth = this.progression.state.currentDepth;
          const reward = this.progression.recordBossDefeat(depth);
          this.progression.markZone2Unlocked();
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
          this.hud.flashBanner('VEX-KHAR FRACTURED · ADVANCING INTO LEVEL 2 FRACTURE CHASM!', 2800);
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
        this._sessionStats.bossKills += 1;
        this.physics.zone2BossLocked = false;
        this.physics.khorVexisVeilSolid = false;
        this.chasmEnv.setBossVeilActive(false);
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
        if (this.bot.mode === 'human') {
          // Let Khor-Vexis's 2.5s implosion death finish before rolling celebratory Victory Credits!
          this._creditsDelayTimer = 3.2;
        }
      },
    });
    this.worldRoot.add(this.khorVexis.group);

    this.allCombatTargets = this.act3Enabled
      ? [
          ...this.standardEnemies,
          this.boss,
          ...this.biomeEnemies,
          this.apexBoss,
          ...this.zone2Enemies,
          this.khorVexis,
        ]
      : [
          ...this.standardEnemies,
          this.boss,
          ...this.zone2Enemies,
          this.khorVexis,
        ];
    if (!this.act3Enabled) {
      for (const be of this.biomeEnemies) {
        be.alive = false;
        be.group.visible = false;
      }
      this.apexBoss.alive = false;
      this.apexBoss.engaged = false;
      this.apexBoss.group.visible = false;
    }

    // Golden Conduit Fracture Portal (spawns in Abyssal Cathedral after Vex-Khar defeat)
    this._buildConduitFracturePortal();

    // Live-Camera Reusable 3D Droste Strange-Loop Portal
    const dIn = LEVEL1_LANDMARKS.drosteEntry;
    const dOut = LEVEL1_LANDMARKS.drosteExit;
    this.portal = new DrosteFluidPortal({
      entryPos: new THREE.Vector3(dIn.x, dIn.y, dIn.z),
      exitPos: new THREE.Vector3(dOut.x, dOut.y, dOut.z),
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
        this._recordTutorialProgress('drosteLoop');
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

    this.combat = new CombatSystem(this.scene, { dropContainer: this.worldRoot });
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
      onOpenObjectives: () => this._openObjectivesModal(),
      onOpenHub: () => this._toggleExpeditionHub(),
      onOpenOptions: () => this._openPauseOptions({ tab: 'audio' }),
      onCycleDroneStance: () => this._cycleDroneStance(),
      onTriggerDroneCombo: () => this._triggerDroneCombo(),
      onExitTrailer: () => this._stopTrailerMode(),
      onRecordTrailer: () => this._startTrailerMode({ autoRecord: true }),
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
      onSwitchHub: (dest) => this._switchExpeditionHub(dest),
    });

    // Live 3D Title Screen, Unified Pause/Options Modal, Progressive 3D Codex, 3D World Map, Gamepad UI & World Markers
    this.worldMarkers = new WorldMarkersOverlay();
    this.gamepadNav = new GamepadUiNavigator();
    this.creditsOverlay = new CreditsOverlay({
      onNewGamePlus: (nextDepth) => this._startEndlessDepthNgPlus(nextDepth),
      onReturnTitle: () => {
        this.audio.stopCreditsTheme();
        this._showTitleScreen();
      },
      onKeepExploring: () => {
        this.audio.stopCreditsTheme();
        this.audio.startAmbience();
        this.hud.show();
        this.worldMarkers.show();
        this._syncModalInputFlag();
      },
    });

    this.worldMap = new WorldMapModal({
      onClose: () => {
        this._syncModalInputFlag();
      },
      onFastTravel: (regionId) => {
        this._fastTravelToMapRegion(regionId);
      },
      onSwitchHub: (dest) => this._switchExpeditionHub(dest),
    });

    this.objectivesModal = new ObjectivesModal({
      onClose: () => {
        this._syncModalInputFlag();
      },
      onSwitchHub: (dest) => this._switchExpeditionHub(dest),
      onClaimReward: (objectiveId) => this._claimObjectiveDirective(objectiveId),
      onToggleHudPin: (enabled) => {
        this.progression.updateOptions({ showObjectivePin: Boolean(enabled) });
        this._applyGameOptions();
        if (this.objectivesModal?.isOpen) {
          this.objectivesModal.update(this._getObjectivesSnapshot());
        }
      },
    });

    this.lootDiscoveryModal = new LootDiscoveryModal({
      onResume: () => {
        this._syncModalInputFlag();
      },
      onOpenInLoadout: ({ tab, highlightUid, highlightCoreId } = {}) => {
        this._lastHubTab = 'loadout';
        if (this.worldMap?.isOpen) this.worldMap.close();
        if (this.objectivesModal?.isOpen) this.objectivesModal.close();
        if (this.codexModal?.isOpen) this.codexModal.close();
        if (this.pauseOptions?.isOpen) this.pauseOptions.close();
        this.progression.setShards(this.player.shards);
        if (document.pointerLockElement) document.exitPointerLock?.();
        this.loadoutDrawer.open(this._getLoadoutSnapshot(), tab || 'gear', {
          highlightUid,
          highlightCoreId,
        });
        this._syncModalInputFlag();
      },
    });

    this.codexModal = new CodexModal({
      onClose: () => {
        this._syncModalInputFlag();
      },
      onToggleRevealAll: () => {
        this.codexRevealAll = !this.codexRevealAll;
        this.codexModal.update({ revealAll: this.codexRevealAll });
        if (this.pauseOptions?.isOpen) {
          this.pauseOptions.update(this._getPauseOptionsSnapshot());
        }
      },
      onSwitchHub: (dest) => this._switchExpeditionHub(dest),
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
        if (
          (patch.masterVolume > 0 ||
            patch.musicVolume > 0 ||
            patch.sfxVolume > 0 ||
            patch.voiceVolume > 0) &&
          this.audio.isGlobalMuted()
        ) {
          this.audio.unmuteForGame();
        }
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
      onExportTelemetry: (fmt) => this._downloadTelemetryReport(fmt),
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
        if (this.onTitleScreen && !this.audio._titleThemeActive && !this.audio.isGlobalMuted()) {
          const started = this.audio.startTitleTheme();
          if (started) this.titleScreen.setMusicActive(true, false);
        }
      },
      onContinue: (slot) => {
        this.audio.playUiClick(true);
        this._loadSlotAndStart(slot, { stayInMenu: false });
      },
      onNewGame: () => {
        this.audio.playUiClick(true);
        this._pendingLevel0Deploy = false;
        this._creditsDelayTimer = 0;
        this.creditsOverlay?.close();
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
      onWatchTrailer: () => {
        this.audio.playUiClick(true);
        this._startTrailerMode({ autoRecord: false });
      },
      onToggleMusic: () => {
        if (this.audio._titleThemeActive) {
          this.audio.stopTitleTheme();
          this.titleScreen.setMusicActive(false, this.audio.isGlobalMuted());
        } else {
          this.audio.unmuteForGame();
          const started = this.audio.startTitleTheme();
          this.titleScreen.setMusicActive(started, this.audio.isGlobalMuted());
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
      entryLit:
        this.progression.state.checkpointZone === 'chasm_entry' ||
        this.progression.state.checkpointZone === 'chasm_rest' ||
        Boolean(this.progression.state.discoveredZones?.includes('chasm')),
      shortcutUnlocked: Boolean(this.progression.state.chasmShortcutUnlocked),
    });
    this.environment.setMidCheckpointState({
      lit:
        this.progression.state.checkpointZone === 'mid_trench' ||
        Boolean(this.progression.state.midTrenchShortcutUnlocked),
      shortcutUnlocked: Boolean(this.progression.state.midTrenchShortcutUnlocked),
    });
    this.environment.syncClaimedCaches(this.progression.state.claimedCaches);
    this.chasmEnv.syncClaimedCaches(this.progression.state.claimedCaches);
    this.environment.syncClaimedRelics(this.progression.state.claimedRelics);
    this.chasmEnv.syncClaimedRelics(this.progression.state.claimedRelics);
    const caveSyncPayload = {
      unlockedGates: this.progression.state.unlockedGates || [],
      collectedKeys: this.progression.state.collectedKeys || [],
      activatedPylons: this.progression.state.activatedPylons || [],
      brokenSecrets: this.progression.state.brokenSecrets || [],
    };
    this.environment.caveNetwork?.syncState(caveSyncPayload);
    this.chasmEnv.caveNetwork?.syncState(caveSyncPayload);
    this.fauna.setMonolithLit(
      Boolean(
        this.progression.state.nexusUnlocked ||
          this.progression.state.unlockedDrones?.includes('bulwark')
      )
    );
    this._syncBossVeilStates();
  }

  _syncBossVeilStates() {
    const isAiRun = this.bot.mode !== 'human';
    if (isAiRun) {
      // Autonomous AI Demo & TAS traverse seamlessly without waiting on interact prompts
      this.physics.vexKharVeilSolid = false;
      this.physics.khorVexisVeilSolid = false;
      this.environment.setBossVeilActive(false);
      this.chasmEnv.setBossVeilActive(false);
      if (this.boss.alive && this.boss.veilLocked) {
        this.boss.veilLocked = false;
        this.boss.setVisible(true);
      }
      if (this.khorVexis.alive && this.khorVexis.veilLocked) {
        this.khorVexis.veilLocked = false;
        this.khorVexis.group.visible = true;
      }
      return;
    }

    const vexVeilUp = this.boss.alive && !this.boss.engaged;
    this.environment.setBossVeilActive(vexVeilUp);
    this.physics.vexKharVeilSolid = vexVeilUp && this.boss.veilLocked;

    const khorVeilUp = this.khorVexis.alive && !this.khorVexis.engaged;
    this.chasmEnv.setBossVeilActive(khorVeilUp);
    this.physics.khorVexisVeilSolid = khorVeilUp && this.khorVexis.veilLocked;
  }

  _syncModalInputFlag() {
    this.input.uiModalOpen = Boolean(
      this.onTitleScreen ||
        this.paused ||
        this.pauseOptions?.isOpen ||
        this.codexModal?.isOpen ||
        this.worldMap?.isOpen ||
        this.objectivesModal?.isOpen ||
        this.lootDiscoveryModal?.isOpen ||
        this.loadoutDrawer?.isOpen ||
        this.creditsOverlay?.isOpen ||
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
    this._showObjectivePin = Boolean(opts.showObjectivePin);
    this._showAiTelemetry = Boolean(opts.showAiTelemetry);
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
    const codexStats = computeCodexStats(this.progression.state.codex, {
      includeAct3: this.act3Enabled,
    });
    const ls = this.progression.state.lootStats || {
      totalRolls: 0,
      rareDrops: 0,
      pityTriggers: 0,
      worldPickups: 0,
    };
    const ev1 = computeLootTableExpectedRareRate(1);
    const ev2 = computeLootTableExpectedRareRate(2);
    const streamSnap = visitorStream.getDemoTelemetrySnapshot?.() || {};
    const brokerEvents = Array.isArray(streamSnap.events) ? streamSnap.events.length : 0;
    const combatEvents =
      this._sessionStats.parries +
      this._sessionStats.dodges +
      this._sessionStats.kills +
      this._sessionStats.bossKills;
    return {
      options: this.progression.getOptions(),
      voiceMode: this.progression.state.voiceMode,
      locale: this.progression.state.locale,
      activeSlot: this.progression.saveSlot,
      saveSlots: this.progression.getSaveSlotSummaries(),
      botMode: this.bot.mode,
      codexRevealAll: this.codexRevealAll,
      codexTotal: codexStats.total,
      inTutorial: this.activeRealm === 'tutorial',
      activeDevice: this.input?.activeDevice || 'kbm',
      tuning: this.tuning,
      telemetry: streamSnap,
      telemetrySummary: {
        actualRarePct:
          ls.totalRolls > 0 ? Math.round((ls.rareDrops / ls.totalRolls) * 1000) / 10 : 0,
        expectedZ1Pct: ev1.pityAdjustedRarePct,
        expectedZ2Pct: ev2.pityAdjustedRarePct,
        pityTriggers: ls.pityTriggers || 0,
        worldPickups: ls.worldPickups || 0,
        kafkaEvents: brokerEvents + combatEvents,
      },
    };
  }

  _downloadTelemetryReport(format = 'json') {
    const tel = this._getTelemetrySnapshot({ forceInclude: true });
    const derived = this._getActiveDerivedStats();
    const codexStats = computeCodexStats(this.progression.state.codex, {
      includeAct3: this.act3Enabled,
    });
    const objectivesSummary = evaluateObjectives(this.progression.state, {
      codexMastered: codexStats.mastered,
      xenoglossRank: derived.xenoglossRank || 0,
    });
    const report = buildTelemetryExportReport({
      sessionStats: this._sessionStats,
      progressionState: this.progression.state,
      botSnap: this.bot.getHudSnapshot(),
      codexStats,
      objectivesSummary,
      kafkaEvents: tel.kafkaEvents,
      rollingDps: tel.rollingDps,
      parryRate: tel.parryRate,
    });

    const isCsv = format === 'csv';
    const content = isCsv ? telemetryReportToCsv(report) : JSON.stringify(report, null, 2);
    const mime = isCsv ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `silicate-underfluid-telemetry-${stamp}.${isCsv ? 'csv' : 'json'}`;
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      // ignore in headless/non-DOM envs
    }
    return report;
  }

  _captureSafeSavePosition() {
    if (this.activeRealm === 'tutorial') return null;
    if (this.activeRealm === 'nexus') {
      return {
        x: this.physics.position.x,
        y: this.physics.position.y,
        z: this.physics.position.z,
        realm: 'nexus',
        yaw: this.cameraYaw,
      };
    }
    const pos = this.physics.position.clone();
    // If quitting mid-boss fight, step cleanly outside the veil threshold so Continue never soft-locks!
    if (this.physics.bossArenaLocked && this.boss.alive) {
      pos.set(0, 0.5, LEVEL1_LANDMARKS.vexKharVeilZ + 6.5);
    } else if (this.physics.zone2BossLocked && this.khorVexis.alive) {
      pos.set(0, -21.0, LEVEL2_TOPOLOGY.khorVexisVeilZ + 7.5);
    }
    return { x: pos.x, y: pos.y, z: pos.z, realm: 'world', yaw: this.cameraYaw };
  }

  _saveCurrentProgress(showFeedback = false) {
    const zone =
      this.activeRealm === 'nexus'
        ? 'nexus'
        : isInSanctuarySafeZone(this.physics.position.x, this.physics.position.y, this.physics.position.z)
        ? 'sanctuary'
        : this.physics.currentBiome;
    const safePos = this._captureSafeSavePosition();
    if (safePos && this.bot.mode === 'human') {
      this.progression.setLastPos(safePos, { realm: safePos.realm, yaw: safePos.yaw });
    }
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

  _openCreditsSequence() {
    this._creditsDelayTimer = 0;
    this._cancelBossCutscene();
    if (this.bot.mode !== 'human') return;
    this._saveCurrentProgress(false);
    this.paused = false;
    this.hud.hide();
    this.worldMarkers.hide();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.audio.stopAmbience();
    this.audio.startCreditsTheme();
    const codex = computeCodexStats(this.progression.state.codex, { includeAct3: this.act3Enabled });
    this.creditsOverlay.open({
      currentDepth: this.progression.state.currentDepth || 1,
      playtimeSec: (this.progression.state.playtimeSec || 0) + this._playtimeAccumSec,
      shards: this.player.shards,
      bossCores: this.progression.state.bossCores,
      codexDiscovered: codex.discovered,
      codexTotal: codex.total,
      kills: this._sessionStats.kills,
      parries: this._sessionStats.parries,
      activeDevice: this.input?.activeDevice || 'kbm',
    });
    this._syncModalInputFlag();
  }

  _startEndlessDepthNgPlus(nextDepth) {
    this.audio.stopCreditsTheme();
    this.progression.setCurrentDepth(nextDepth);
    this.progression.setCheckpointZone('sanctuary');
    this.progression.setLastPos(SANCTUARY_SPAWN_POS, { realm: 'world', yaw: 0 });
    this.progression.clearFractureDrop();
    this._syncActiveStatsToEntities();

    this.activeRealm = 'world';
    this.worldRoot.visible = true;
    this.nexusRealm.group.visible = false;
    this.level0Realm.group.visible = false;
    this.physics.isNexusMode = false;
    this.physics.bossArenaLocked = false;
    this.physics.zone2BossLocked = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });

    this.physics.position.set(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z);
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.player.group.visible = true;
    this.player.resetTrails(this.physics.position);
    this.player.restoreFull();
    this.droneSquad.restoreAllFull(this.physics.position);
    this._resetRegularEnemies();
    this.boss.reset({ veilLocked: true });
    this.khorVexis.reset({ veilLocked: true });
    this._syncBossDefeatedStates();
    this._syncProgressionWorldFlags();
    this.combat.clearLockOn();

    this.audio.startAmbience();
    this.audio.setRealmMode('world');
    this.hud.show();
    this.worldMarkers.show();
    this._syncModalInputFlag();
    this.hud.flashBanner(
      `ENDLESS DEPTH ${nextDepth} (NG+) · SOVEREIGNS REBORN · ENEMIES & SHARDS SCALED!`,
      3800
    );
  }

  _showTitleScreen() {
    // Persist exact player location before leaving active gameplay so Continue returns right here!
    if (!this.onTitleScreen && !this._trailerActive && this.bot.mode === 'human') {
      this._saveCurrentProgress(false);
    }
    this._cancelBossCutscene();
    this._creditsDelayTimer = 0;
    this.creditsOverlay?.close();
    this.audio.stopCreditsTheme();
    if (this._trailerActive) this._stopTrailerMode({ returnToTitle: false });
    this.onTitleScreen = true;
    this._titleReelTime = 0;
    this._titleShotIdx = -1;
    this.paused = false;
    this.bot.setMode('human');
    this.pauseOptions?.close();
    this.codexModal?.close();
    this.loadoutDrawer?.close();
    this.worldMap?.close();
    this.activeRealm = 'world';
    this.worldRoot.visible = true;
    this.nexusRealm.group.visible = false;
    this.level0Realm.group.visible = false;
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
      globalMuted: this.audio.isGlobalMuted(),
      difficulty: this.progression.getOptions().difficulty || 'classic',
      gamepadConnected: this.input.gamepadConnected,
    });
    this._syncModalInputFlag();
  }

  _openWorldMap() {
    this._lastHubTab = 'map';
    if (this.pauseOptions?.isOpen) this.pauseOptions.close();
    if (this.objectivesModal?.isOpen) this.objectivesModal.close();
    if (this.codexModal?.isOpen) this.codexModal.close();
    if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.worldMap.open({
      discoveredZones: this.progression.state.discoveredZones,
      state: this.progression.state,
      activeRealm: this.activeRealm,
      activeDevice: this.input?.activeDevice || 'kbm',
      includeAct3: this.act3Enabled,
      bossLocked: Boolean(this.physics.bossArenaLocked || this.physics.zone2BossLocked),
      bosses: [this.boss, this.khorVexis],
      playerPos: this.physics.position,
      corpsePos: this.combat.fractureDrop?.position || null,
      zone2Unlocked: this.progression.state.zone2Unlocked,
      chasmShortcutUnlocked: this.progression.state.chasmShortcutUnlocked,
    });
    this._syncModalInputFlag();
  }

  _getObjectivesSnapshot() {
    const derived = this._getActiveDerivedStats();
    const codexStats = computeCodexStats(this.progression.state.codex, {
      includeAct3: this.act3Enabled,
    });
    return {
      state: this.progression.state,
      codexStats,
      xenoglossRank: derived.xenoglossRank || 0,
      showObjectivePin: Boolean(this._showObjectivePin),
      activeDevice: this.input?.activeDevice || 'kbm',
    };
  }

  _openObjectivesModal() {
    this._lastHubTab = 'objectives';
    if (this.pauseOptions?.isOpen) this.pauseOptions.close();
    if (this.worldMap?.isOpen) this.worldMap.close();
    if (this.codexModal?.isOpen) this.codexModal.close();
    if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.objectivesModal.open(this._getObjectivesSnapshot());
    this._syncModalInputFlag();
  }

  _claimObjectiveDirective(objectiveId) {
    const dir = OPTIONAL_DIRECTIVES.find((d) => d.id === objectiveId);
    if (!dir) return;
    const ok = this.progression.claimObjectiveReward(objectiveId, {
      shards: dir.rewardShards || 0,
      socketCoreId: dir.rewardCoreId || null,
    });
    if (!ok) return;
    this.player.shards = this.progression.state.shards;
    this.audio.playAttune();
    this.hud.pushLootToast({
      rarity: 'relic',
      title: `DIRECTIVE COMPLETE: ${dir.title}`,
      detail: dir.rewardLabel,
      accent: '#fde047',
    });
    if (this.objectivesModal?.isOpen) {
      this.objectivesModal.update(this._getObjectivesSnapshot());
    }
  }

  _toggleExpeditionHub() {
    if (
      this.worldMap?.isOpen ||
      this.objectivesModal?.isOpen ||
      this.codexModal?.isOpen ||
      this.loadoutDrawer?.isOpen
    ) {
      if (this.worldMap?.isOpen) this.worldMap.close();
      if (this.objectivesModal?.isOpen) this.objectivesModal.close();
      if (this.codexModal?.isOpen) this.codexModal.close();
      if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
      return;
    }
    this._switchExpeditionHub(this._lastHubTab || 'map');
  }

  _switchExpeditionHub(dest) {
    if (dest === 'nexus') {
      if (this.worldMap?.isOpen) this.worldMap.close();
      if (this.objectivesModal?.isOpen) this.objectivesModal.close();
      if (this.codexModal?.isOpen) this.codexModal.close();
      if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
      if (this.progression.state.nexusUnlocked && this.activeRealm !== 'nexus') {
        this.enterNexus();
      }
      return;
    }
    if (dest === 'map') {
      this._openWorldMap();
    } else if (dest === 'objectives') {
      this._openObjectivesModal();
    } else if (dest === 'codex') {
      this._openCodexModal();
    } else if (dest === 'loadout') {
      this._lastHubTab = 'loadout';
      if (this.worldMap?.isOpen) this.worldMap.close();
      if (this.objectivesModal?.isOpen) this.objectivesModal.close();
      if (this.codexModal?.isOpen) this.codexModal.close();
      if (!this.loadoutDrawer?.isOpen) this._toggleLoadoutDrawer();
    }
  }

  _fastTravelToMapRegion(regionId) {
    if (this.physics.bossArenaLocked || this.physics.zone2BossLocked) {
      this.hud.flashBanner('FAST TRAVEL LOCKED DURING ACTIVE BOSS ENCOUNTER', 1800);
      return;
    }
    if (this.activeRealm === 'tutorial') {
      this.hud.flashBanner('COMPLETE OR SKIP LEVEL 0 BEFORE FAST TRAVELING', 1800);
      return;
    }
    if (regionId === 'nexus') {
      if (!this.progression.state.nexusUnlocked) return;
      this.enterNexus();
      return;
    }

    const regions = getWorldMapRegions({ includeAct3: this.act3Enabled, includeNexus: false });
    const target = regions.find((r) => r.id === regionId);
    if (!target || !target.fastTravelPos) return;

    const discovered = new Set(this.progression.state.discoveredZones || ['sanctuary', 'shallows']);
    if (!target.alwaysDiscovered && !discovered.has(target.id)) {
      this.hud.flashBanner('SECTOR UNCHARTED · DISCOVER IT FIRST TO FAST TRAVEL', 1800);
      return;
    }

    // Leave Nexus cleanly without respawning regular enemies or defeated bosses
    if (this.activeRealm === 'nexus') {
      this.skillLattice.close();
      this._closeWaypointModal();
      this.activeRealm = 'world';
      this.nexusRealm.group.visible = false;
      this.worldRoot.visible = true;
      this.scene.background.setHex(WORLD_BG_HEX);
      this.scene.fog.color.setHex(WORLD_BG_HEX);
      this.scene.fog.density = this.tuning.fogDensity;
      this.audio.setRealmMode('world');
      this.physics.isNexusMode = false;
      this._syncActiveStatsToEntities();
      this._syncBossDefeatedStates();
    }

    this.physics.bossArenaLocked = false;
    this.physics.zone2BossLocked = false;
    this.environment.setBossArenaState({ locked: false, phase2: false });
    this.audio.setBossMusicPhase(0);
    this.combat.clearLockOn();

    const [tx, ty, tz] = target.fastTravelPos;
    this.physics.position.set(tx, ty, tz);
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.player.resetTrails(this.physics.position);
    this.droneSquad.restoreAllFull(this.physics.position);
    this.audio.playPortalLoop();
    this.hud.flashBanner(`FAST TRAVELED TO ${target.name}`, 2000);
  }

  _resetRegularEnemies() {
    for (const e of this.standardEnemies) e.reset();
    for (const z2e of this.zone2Enemies) z2e.reset();
    if (this.act3Enabled) {
      for (const be of this.biomeEnemies) be.reset();
    } else {
      for (const be of this.biomeEnemies) {
        be.alive = false;
        be.group.visible = false;
      }
    }
  }

  /**
   * Enforces Souls-classic hybrid boss persistence:
   * Defeated bosses stay permanently dead across Nexus visits, fast travel, checkpoint rests,
   * deaths, and reloads — unless explicitly re-challenged via Nexus Boss Echo or a new Depth.
   */
  _syncBossDefeatedStates({ forceVexKhar = false, forceKhorVexis = false } = {}) {
    const isAiRun = this.bot.mode !== 'human';
    const vexDead = !forceVexKhar && !isAiRun && Boolean(this.progression.state.vexKharDefeated);
    const khorDead = !forceKhorVexis && !isAiRun && Boolean(this.progression.state.khorVexisDefeated);

    if (vexDead) {
      this.boss.alive = false;
      this.boss.engaged = false;
      this.boss.veilLocked = false;
      this.boss.setVisible(false);
      this.physics.bossArenaLocked = false;
      this.environment.setBossVeilActive(false);
      this.environment.setBossArenaState({ locked: false, phase2: false });
      this.chasmEnv.setSealOpen(true);
    } else if (forceVexKhar || !this.boss.alive) {
      this.boss.reset({ veilLocked: !(forceVexKhar || isAiRun) });
    }

    if (khorDead) {
      this.khorVexis.alive = false;
      this.khorVexis.engaged = false;
      this.khorVexis.veilLocked = false;
      this.khorVexis.group.visible = false;
      this.physics.zone2BossLocked = false;
      this.chasmEnv.setBossVeilActive(false);
    } else if (forceKhorVexis || !this.khorVexis.alive) {
      this.khorVexis.reset({ veilLocked: !(forceKhorVexis || isAiRun) });
    }

    if (!this.act3Enabled) {
      this.apexBoss.alive = false;
      this.apexBoss.engaged = false;
      this.apexBoss.group.visible = false;
      for (const be of this.biomeEnemies) {
        be.alive = false;
        be.group.visible = false;
      }
    } else if (this.progression.state.rpg?.apexDefeated && !isAiRun) {
      this.apexBoss.alive = false;
      this.apexBoss.engaged = false;
      this.apexBoss.group.visible = false;
    }

    this._syncBossVeilStates();
  }

  _restorePersistedFractureDrop() {
    this.combat.clearCorpseDrop();
    this.combat.clearLootOrbs();
    const drop = this.progression.state.fractureDrop;
    if (drop && drop.shards > 0) {
      this.combat.spawnCorpseDrop(new THREE.Vector3(drop.x, drop.y, drop.z), drop.shards);
    }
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
    this._syncBossDefeatedStates();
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

  _recordDamageTelemetry(amount) {
    const dmg = Math.max(0, Number(amount) || 0);
    if (!dmg) return;
    const now = performance.now() * 0.001;
    this._sessionStats.damageLog.push({ t: now, dmg });
    // Keep last 12 seconds bounded
    while (this._sessionStats.damageLog.length > 0 && now - this._sessionStats.damageLog[0].t > 12) {
      this._sessionStats.damageLog.shift();
    }
  }

  _getTelemetrySnapshot({ forceInclude = false } = {}) {
    const enabled = Boolean(this._showAiTelemetry || this.bot.mode !== 'human');
    if (!enabled && !forceInclude) return { enabled: false };
    const now = performance.now() * 0.001;
    const recent = this._sessionStats.damageLog.filter((d) => now - d.t <= 10);
    const totalDmg = recent.reduce((acc, d) => acc + d.dmg, 0);
    const rollingDps = Math.round(totalDmg / 10);
    const attempts = Math.max(1, this._sessionStats.parryAttempts);
    const parryRate =
      this._sessionStats.parryAttempts > 0
        ? Math.min(100, Math.round((this._sessionStats.parries / attempts) * 100))
        : 0;
    const streamSnap = visitorStream.getDemoTelemetrySnapshot?.() || {};
    const brokerEvents = Array.isArray(streamSnap.events) ? streamSnap.events.length : 0;
    const combatEvents =
      this._sessionStats.parries +
      this._sessionStats.dodges +
      this._sessionStats.kills +
      this._sessionStats.bossKills;
    const ls = this.progression.state.lootStats || { totalRolls: 0, rareDrops: 0, pityTriggers: 0 };
    const inZ2 = isInZone2(this.physics?.position?.z || 0);
    const ev = computeLootTableExpectedRareRate(inZ2 ? 2 : 1);
    const actualRarePct =
      ls.totalRolls > 0 ? Math.round((ls.rareDrops / ls.totalRolls) * 100) : 0;
    return {
      enabled,
      rollingDps,
      parries: this._sessionStats.parries,
      parryRate,
      dodges: this._sessionStats.dodges,
      kills: this._sessionStats.kills,
      bossKills: Math.min(2, this._sessionStats.bossKills),
      kafkaEvents: brokerEvents + combatEvents,
      actualRarePct,
      expectedRarePct: Math.round(ev.pityAdjustedRarePct),
      pityCount: this.progression.state.lootPityCount || 0,
      pityTriggers: ls.pityTriggers || 0,
    };
  }

  _startTrailerMode({ autoRecord = false } = {}) {
    this._cancelBossCutscene();
    this.onTitleScreen = false;
    this._trailerActive = true;
    this._trailerTime = 0;
    this._trailerShotIdx = -1;
    this.paused = false;
    this.titleScreen.hide();
    this.worldMarkers.hide();
    if (document.pointerLockElement) document.exitPointerLock?.();

    this.audio.unmuteForGame();
    this.audio.stopAmbience();
    this.audio.startTitleTheme();

    const first = TITLE_CAMERA_SHOTS[0];
    this.hud.showTrailerOverlay({
      chapter: `TRAILER · 01/${TITLE_CAMERA_SHOTS.length} · ${first.label}`,
      headline: first.headline,
      sub: first.sub,
      recording: Boolean(autoRecord),
    });
    if (autoRecord) {
      this._startTrailerRecording();
    }
    this._syncModalInputFlag();
  }

  _startTrailerRecording() {
    this._stopTrailerRecording(false);
    const canvas = document.querySelector('canvas.webgl');
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      this.hud.showToast('EXPORT UNAVAILABLE', 'Browser does not support MediaRecorder canvas capture.', '#fb7185');
      return false;
    }
    try {
      const videoStream = canvas.captureStream(60);
      const audioStream = this.audio.getCaptureStream();
      const tracks = [
        ...videoStream.getVideoTracks(),
        ...(audioStream ? audioStream.getAudioTracks() : []),
      ];
      const combined = new MediaStream(tracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      this._trailerChunks = [];
      const rec = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 6_000_000 });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this._trailerChunks.push(ev.data);
      };
      rec.onstop = () => {
        if (!this._trailerChunks.length) return;
        const blob = new Blob(this._trailerChunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        if (typeof window !== 'undefined' && window.__underfluidTrailer) {
          window.__underfluidTrailer.lastBlobUrl = url;
          window.__underfluidTrailer.recordingDone = true;
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = 'silicate-underfluid-trailer.webm';
        a.click();
        this.hud.showToast('✓ TRAILER EXPORTED', 'Saved silicate-underfluid-trailer.webm', '#34d399');
      };
      rec.start(500);
      this._trailerRecorder = rec;
      return true;
    } catch {
      return false;
    }
  }

  _stopTrailerRecording(finalize = true) {
    if (!this._trailerRecorder) return;
    const rec = this._trailerRecorder;
    this._trailerRecorder = null;
    if (!finalize) this._trailerChunks = [];
    if (rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
    }
  }

  _stopTrailerMode({ returnToTitle = true } = {}) {
    if (!this._trailerActive) return;
    this._stopTrailerRecording(true);
    this._trailerActive = false;
    this._trailerTime = 0;
    this._trailerShotIdx = -1;
    this.hud.hideTrailerOverlay();
    this.player.group.visible = true;
    this.worldRoot.visible = true;
    this.nexusRealm.group.visible = false;
    this._syncBossDefeatedStates();
    if (returnToTitle) {
      this._showTitleScreen();
    }
  }

  _updateScenicCameraReel(rawDt, elapsedTime, { isTrailer = false } = {}) {
    const shots = TITLE_CAMERA_SHOTS;
    const totalDuration = shots.reduce((s, sh) => s + sh.durationSec, 0);
    if (isTrailer) {
      this._trailerTime += rawDt;
      if (this._trailerTime >= totalDuration) {
        this._stopTrailerMode({ returnToTitle: true });
        return;
      }
    } else {
      this._titleReelTime = (this._titleReelTime + rawDt) % totalDuration;
    }

    const clock = isTrailer ? this._trailerTime : this._titleReelTime;
    let accum = 0;
    let shotIdx = 0;
    let localT = 0;
    for (let i = 0; i < shots.length; i += 1) {
      if (clock < accum + shots[i].durationSec || i === shots.length - 1) {
        shotIdx = i;
        localT = Math.min(1, Math.max(0, (clock - accum) / shots[i].durationSec));
        break;
      }
      accum += shots[i].durationSec;
    }
    const shot = shots[shotIdx];
    const prevIdx = isTrailer ? this._trailerShotIdx : this._titleShotIdx;

    // On shot switch: switch active realm visibility, fog/lighting palette, and showcase bosses cleanly
    if (shotIdx !== prevIdx) {
      if (isTrailer) this._trailerShotIdx = shotIdx;
      else this._titleShotIdx = shotIdx;

      const isNexusShot = shot.realm === 'nexus';
      this.worldRoot.visible = !isNexusShot;
      this.nexusRealm.group.visible = isNexusShot;
      this.level0Realm.group.visible = false;
      this.player.group.visible = false;

      if (shot.palette === 'zone2') {
        this.scene.background.copy(ZONE2_PALETTE.bg);
        this.scene.fog.color.copy(ZONE2_PALETTE.fog);
        this.scene.fog.density = ZONE2_PALETTE.fogDensity;
        this.worldAmbientLight.color.copy(ZONE2_PALETTE.ambient);
        this.worldSunLight.color.copy(ZONE2_PALETTE.sun);
        this.worldSunLight.intensity = ZONE2_PALETTE.sunIntensity;
      } else if (shot.palette === 'nexus') {
        this.scene.background.setHex(NEXUS_BG_HEX);
        this.scene.fog.color.setHex(NEXUS_BG_HEX);
        this.scene.fog.density = 0.011;
      } else {
        const fp = BIOME_PALETTES.fluid;
        this.scene.background.copy(fp.bg);
        this.scene.fog.color.copy(fp.fog);
        this.scene.fog.density = 0.013;
        this.worldAmbientLight.color.copy(fp.ambient);
        this.worldSunLight.color.copy(fp.sun);
        this.worldSunLight.intensity = fp.sunIntensity;
      }

      // Showcase live bosses dramatically in Trailer Mode even if already defeated in current save!
      if (isTrailer && shot.revealBoss === 'vex-khar') {
        this.environment.setBossVeilActive(false);
        this.boss.deathAnim?.reset();
        this.boss.group.scale.setScalar(1);
        this.boss.group.position.copy(this.boss.homePos);
        this.boss.setVisible(true);
        this.combat.spawnFractureBurst(this.boss.homePos, 0xf43f5e, 28);
        this.audio.playShockwave();
      } else if (isTrailer && shot.revealBoss === 'khor-vexis') {
        this.chasmEnv.setBossVeilActive(false);
        this.khorVexis.deathAnim?.reset();
        this.khorVexis.group.scale.setScalar(1);
        this.khorVexis.group.position.copy(this.khorVexis.homePos);
        this.khorVexis.group.visible = true;
        this.combat.spawnFractureBurst(this.khorVexis.homePos, 0xfbbf24, 28);
        this.audio.playShockwave();
      }

      if (!isTrailer) {
        this.titleScreen.setVistaLabel(
          `CAM 0${shotIdx + 1}/0${shots.length} · ${shot.label}`
        );
      }
    }

    // Animate whichever realm is on camera
    if (shot.realm === 'nexus') {
      this.nexusRealm.update(rawDt, elapsedTime, this.nexusRealm.spawnPos);
      this.skillLattice.update(rawDt, elapsedTime);
    } else {
      this.environment.update(elapsedTime, rawDt);
      this.atollEnv.update(elapsedTime, rawDt);
      this.chasmEnv.update(elapsedTime, rawDt);
      this.environment.caveNetwork?.update(rawDt, elapsedTime, this.camera.position, { showAll: true });
      this.chasmEnv.caveNetwork?.update(rawDt, elapsedTime, this.camera.position, { showAll: true });
      this.combat.update(rawDt, elapsedTime, this.camera);
      this.turbidity.material.uniforms.uTime.value = elapsedTime;
      this.flora.update(rawDt, elapsedTime, this.camera.position, 0, null);
      this.fauna.update(rawDt, elapsedTime, this.camera.position);
      if (isTrailer && shot.revealBoss === 'vex-khar') {
        this.boss._updateVisuals?.(rawDt, elapsedTime, 0.35);
      } else if (isTrailer && shot.revealBoss === 'khor-vexis') {
        this.khorVexis.core.rotation.y += rawDt * 1.4;
      }
    }

    // Smooth cosine-eased dolly interpolation (guaranteed non-clipping along corridor axes!)
    const ease = 0.5 - 0.5 * Math.cos(localT * Math.PI);
    const cx = shot.from[0] + (shot.to[0] - shot.from[0]) * ease;
    const cy = shot.from[1] + (shot.to[1] - shot.from[1]) * ease + Math.sin(elapsedTime * 0.7) * 0.22;
    const cz = shot.from[2] + (shot.to[2] - shot.from[2]) * ease;
    const lx = shot.lookFrom[0] + (shot.lookTo[0] - shot.lookFrom[0]) * ease;
    const ly = shot.lookFrom[1] + (shot.lookTo[1] - shot.lookFrom[1]) * ease;
    const lz = shot.lookFrom[2] + (shot.lookTo[2] - shot.lookFrom[2]) * ease;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(lx, ly, lz);
    this._updateSkybox(rawDt, elapsedTime, {
      overrideZone: shot.palette === 'zone2' ? 1.0 : 0.0,
      overrideNexus: shot.palette === 'nexus' ? 1.0 : 0.0,
      snap: true,
    });
    if (shot.realm !== 'nexus') {
      this.turbidity.points.position.set(cx, cy * 0.5, cz);
    }

    if (isTrailer) {
      const cardVisible = localT < 0.88;
      this.hud.updateTrailerOverlay({
        chapter: `TRAILER · 0${shotIdx + 1}/0${shots.length} · ${shot.label}`,
        headline: shot.headline,
        sub: shot.sub,
        progress: clock / totalDuration,
        cardVisible,
        recording: Boolean(this._trailerRecorder),
      });
    }
  }

  _beginPlayFromTitle({
    freshSpawn = false,
    continueSaved = false,
    watchAiDemo = false,
    startInLevel0 = false,
  } = {}) {
    if (this._trailerActive) this._stopTrailerMode({ returnToTitle: false });
    this._creditsDelayTimer = 0;
    this.creditsOverlay?.close();
    this.audio.stopCreditsTheme();
    this.player.group.visible = true;
    this.onTitleScreen = false;
    this.paused = false;
    this.titleScreen.hide();
    this.audio.stopTitleTheme();
    this.audio.startAmbience();

    if (startInLevel0 && !watchAiDemo) {
      this._pendingLevel0Deploy = false;
      this.enterLevel0Tutorial();
      this.hud.show();
      this.worldMarkers.hide();
      this._syncModalInputFlag();
      visitorStream.recordDemoEvent('demo_start', { force: true });
      return;
    }

    this.audio.setRealmMode(this.activeRealm);

    let resumedBanner = 'SANCTUARY TUNNEL (SAFE ZONE) · SWIM NORTH THROUGH THE ARCH';

    if (freshSpawn || continueSaved || watchAiDemo) {
      this.activeRealm = 'world';
      this.worldRoot.visible = true;
      this.nexusRealm.group.visible = false;
      this.level0Realm.group.visible = false;
      this.physics.isNexusMode = false;
      this.physics.bossArenaLocked = false;
      this.physics.zone2BossLocked = false;
      this.environment.setBossArenaState({ locked: false, phase2: false });

      if (continueSaved && !watchAiDemo) {
        const lp = this.progression.state.lastPos;
        if (lp && lp.realm === 'nexus' && this.progression.state.nexusUnlocked) {
          this._resetRegularEnemies();
          this._syncBossDefeatedStates();
          this._restorePersistedFractureDrop();
          this._syncProgressionWorldFlags();
          this.enterNexus();
          this.hud.show();
          this.worldMarkers.show();
          this._syncModalInputFlag();
          return;
        }
        if (lp && Number.isFinite(lp.x) && Number.isFinite(lp.y) && Number.isFinite(lp.z)) {
          this.physics.position.set(lp.x, lp.y, lp.z);
          this.cameraYaw = Number.isFinite(lp.yaw) ? lp.yaw : 0;
          const lbl = getAtollZoneLabel(lp.x, lp.y, lp.z, 'fluid');
          resumedBanner = `EXPEDITION RESUMED · ${lbl}`;
        } else {
          // Older saves without lastPos fall back cleanly to their saved checkpoint!
          const cpId = this.progression.state.checkpointZone;
          if (cpId === 'chasm_rest') {
            const cp = ZONE2_LANDMARKS.chasmCheckpoint;
            this.physics.position.set(cp.x, cp.y + 0.5, cp.z + 3.5);
            resumedBanner = 'EXPEDITION RESUMED · CHASM REST MONOLITH';
          } else if (cpId === 'chasm_entry') {
            const ecp = LEVEL2_TOPOLOGY.chasmEntrance;
            this.physics.position.set(ecp.x, ecp.y, ecp.z);
            resumedBanner = 'EXPEDITION RESUMED · FRACTURE CHASM ENTRY';
          } else if (cpId === 'mid_trench') {
            const mcp = LEVEL1_LANDMARKS.midTrenchCheckpoint;
            this.physics.position.set(mcp.x, mcp.y + 0.8, mcp.z + 3.5);
            resumedBanner = 'EXPEDITION RESUMED · MID-TRENCH MONOLITH';
          } else {
            this.physics.position.set(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z);
          }
          this.cameraYaw = 0;
        }
      } else {
        this.physics.position.set(
          SANCTUARY_SPAWN_POS.x,
          SANCTUARY_SPAWN_POS.y,
          watchAiDemo ? 13.5 : SANCTUARY_SPAWN_POS.z
        );
        this.cameraYaw = 0;
      }

      this.physics.velocity.set(0, 0, 0);
      this.cameraPitch = 0.14;
      this._camPos.set(
        this.physics.position.x + Math.sin(this.cameraYaw) * 7.4,
        this.physics.position.y + 2.2,
        this.physics.position.z + Math.cos(this.cameraYaw) * 7.4
      );
      this._camLook.copy(this.physics.position).add(new THREE.Vector3(0, 0.7, 0));
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);

      this.player.resetTrails(this.physics.position);
      this.player.restoreFull();
      this.droneSquad.restoreAllFull(this.physics.position);
      this._resetRegularEnemies();
      if (watchAiDemo) {
        this.boss.reset({ veilLocked: false });
        this.khorVexis.reset({ veilLocked: false });
      } else {
        this._syncBossDefeatedStates();
      }
      this._restorePersistedFractureDrop();
      this._syncProgressionWorldFlags();
    }

    this.hud.show();
    this.worldMarkers.show();
    this._syncModalInputFlag();

    if (watchAiDemo) {
      this.bot.setMode('bot');
      this._syncBossVeilStates();
      visitorStream.recordDemoEvent('demo_ai_spectate', { force: true });
      this.hud.flashBanner('AUTONOMOUS AI SHOWCASE ACTIVE · PRESS [B] TO TAKE CONTROL', 2800);
    } else {
      visitorStream.recordDemoEvent('demo_start', { force: true });
      this.hud.flashBanner(resumedBanner, 2800);
    }
  }

  _loadSlotAndStart(slot, { stayInMenu = false } = {}) {
    this.progression.switchSaveSlot(slot);
    this.player.shards = this.progression.state.shards;
    this._syncActiveStatsToEntities();
    if (!stayInMenu) {
      const hasProgress = Boolean(
        this.progression.state.lastPos ||
          this.progression.state.savedAt ||
          this.progression.state.shards > 0 ||
          this.progression.state.bossCores > 0
      );
      this._beginPlayFromTitle({ freshSpawn: true, continueSaved: hasProgress });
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
    if (!fromTitle) {
      this.paused = true;
      if (this.bot.mode === 'human') {
        const sp = this._captureSafeSavePosition();
        if (sp) this.progression.setLastPos(sp, { realm: sp.realm, yaw: sp.yaw });
      }
    }
    this.pauseOptions.open(this._getPauseOptionsSnapshot(), { tab, fromTitle });
    this._syncModalInputFlag();
    if (!fromTitle) {
      this._recordTutorialProgress('pause');
    }
  }

  _openCodexModal(initialEntryId = null) {
    this._lastHubTab = 'codex';
    if (this.pauseOptions?.isOpen) this.pauseOptions.close();
    if (this.objectivesModal?.isOpen) this.objectivesModal.close();
    if (this.loadoutDrawer?.isOpen) this.loadoutDrawer.close();
    if (this.worldMap?.isOpen) this.worldMap.close();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.codexModal.open({
      codexState: this.progression.state.codex,
      revealAll: this.codexRevealAll,
      initialEntryId,
      includeAct3: this.act3Enabled,
      activeDevice: this.input?.activeDevice || 'kbm',
      nexusUnlocked: Boolean(this.progression.state.nexusUnlocked),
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
      const hint =
        this.input?.activeDevice === 'gamepad'
          ? 'Open Hub [View] -> Codex to inspect'
          : 'Press [J] to inspect';
      this.hud.showToast('✦ CODEX DISCOVERED', `${res.entry.name} · ${hint}`, '#38bdf8');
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
      if (!target || !target.alive || !target.position || target.veilLocked) continue;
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
      activeDevice: this.input?.activeDevice || 'kbm',
      nexusUnlocked: Boolean(this.progression.state.nexusUnlocked),
      act3Enabled: this.act3Enabled,
    };
  }

  _toggleLoadoutDrawer(initialTab = null) {
    if (this.loadoutDrawer.isOpen) {
      this.loadoutDrawer.close();
    } else {
      this._lastHubTab = 'loadout';
      if (this.codexModal?.isOpen) this.codexModal.close();
      if (this.objectivesModal?.isOpen) this.objectivesModal.close();
      if (this.worldMap?.isOpen) this.worldMap.close();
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
    this._sessionStats.kills += 1;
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

      // Roll Hybrid Deterministic Milestone + Weighted Probabilistic + Pity-Protected Loot Orb!
      const dropZone = enemy.isZone2 || isInZone2(enemy.position?.z || 0) ? 2 : 1;
      const drop = rollEnemyLootDrop({
        enemyId: enemy.id || '',
        speciesId: enemy.speciesId || enemy.archetype || '',
        zone: dropZone,
        isBoss: Boolean(enemy.isBoss),
        isElite: Boolean(enemy.isElite),
        claimedMilestones: this.progression.state.claimedMilestones || [],
        pityCount: this.progression.state.lootPityCount || 0,
      });
      if (drop.milestoneKey) {
        this.progression.claimDropMilestone(drop.milestoneKey);
      }
      this.progression.recordLootRoll({
        nextPityCount: drop.nextPityCount,
        isRareOrBetter: drop.isRareOrBetter,
        wasPityTriggered: drop.wasPityTriggered,
      });
      // Physically spawn magnetized 3D Loot Orb with vertical rarity beam!
      this.combat.spawnLootOrb(enemy.position, drop);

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
    const line = this.tutorial.getVoiceLineForStep(
      step,
      this.progression.state.locale,
      this.input?.activeDevice || 'kbm'
    );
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
        const anyModalOpen = Boolean(
          this.pauseOptions?.isOpen ||
            this.loadoutDrawer?.isOpen ||
            this.codexModal?.isOpen ||
            this.worldMap?.isOpen
        );
        if (anyModalOpen) {
          // Don't yank the player out of Pause/Loadout the instant they open it!
          // Deploy cleanly to Level 1 as soon as they close the modal.
          this._pendingLevel0Deploy = true;
          this.hud.showToast(
            '✓ CALIBRATION COMPLETE',
            'Close this menu when ready to deploy to Level 1!',
            '#34d399'
          );
        } else {
          this.exitLevel0ToWorld({ skipped: false });
        }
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
    this._pendingLevel0Deploy = false;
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
    // Souls-classic hybrid: visiting Nexus does NOT respawn cleared regular enemies or defeated bosses.
    // Only explicit Boss Echo rematches force-respawn Vex-Khar!
    this._syncBossDefeatedStates({ forceVexKhar: Boolean(bossEcho || zoneId === 'boss-echo') });
    this.droneSquad.restoreAllFull(this.physics.position);
    this.combat.clearLockOn();

    if (zoneId === 'chasm') {
      this._warpToZone2();
      this.player.restoreFull();
      return;
    } else if (bossEcho || zoneId === 'boss-echo') {
      const ve = LEVEL1_LANDMARKS.vexKharEntryPos;
      this.physics.position.set(ve.x, ve.y, ve.z);
      this.physics.velocity.set(0, 0, -5.0);
      this.cameraYaw = 0;
      this.hud.flashBanner(
        `BOSS ECHO · VEX-KHAR (${this._getActiveDepthModifiers().label})`,
        2200
      );
    } else if (zoneId === 'cathedral') {
      this.physics.position.set(0, 0.5, LEVEL1_LANDMARKS.vexKharVeilZ + 6.5);
      this.physics.velocity.set(0, 0, 0);
      this.cameraYaw = 0;
      this.hud.flashBanner(`ABYSSAL CATHEDRAL GATE · ${this._getActiveDepthModifiers().label}`, 1800);
    } else if (zoneId === 'canyon') {
      const mcp = LEVEL1_LANDMARKS.midTrenchCheckpoint;
      this.physics.position.set(mcp.x, mcp.y + 0.8, mcp.z + 3.5);
      this.physics.velocity.set(0, 0, 0);
      this.cameraYaw = 0;
      this.hud.flashBanner(`MID-TRENCH & THERMAL CANYON · ${this._getActiveDepthModifiers().label}`, 1800);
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
    this._syncBossVeilStates();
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
      this._syncBossVeilStates();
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
    for (const z2e of this.zone2Enemies) z2e.reset();
    this.boss.reset({ veilLocked: false });
    this.khorVexis.reset({ veilLocked: false });
    this.physics.zone2Unlocked = false;
    this.chasmEnv.setSealOpen(false);
    this._syncBossVeilStates();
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
    this.boss.reset({ veilLocked: this.bot.mode === 'human' });
    this._syncBossVeilStates();
    this.physics.position.set(0, 0.5, LEVEL1_LANDMARKS.vexKharVeilZ + 6.5);
    this.physics.velocity.set(0, 0, 0);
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
      this._sessionStats.parryAttempts += 1;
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
    // Explicit Checkpoint Monolith attunement refills flasks & resets regular enemies,
    // while preserving defeated boss status.
    this._resetRegularEnemies();
    this._syncBossDefeatedStates();
    this.droneSquad.restoreAllFull(this.physics.position);
    this.fauna.setMonolithLit(true);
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
      this._sessionStats.parries += 1;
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

    if (this.physics.isInvulnerable()) {
      this._sessionStats.dodges += 1;
      return 'dodged';
    }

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
          this.progression.setFractureDrop(
            this.physics.position,
            lostShards,
            isInZone2(this.physics.position.z) ? 'chasm' : 'shallows'
          );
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
      const cp = this.progression.state.checkpointZone;
      const useChasmRest = diedInZone2 && cp === 'chasm_rest';
      const useChasmEntry = diedInZone2 && !useChasmRest && (cp === 'chasm_entry' || this.progression.state.zone2Unlocked);
      const useMidTrenchCp = !diedInZone2 && cp === 'mid_trench';
      this._deathRespawnTarget = useChasmRest
        ? 'chasm_rest'
        : useChasmEntry
        ? 'chasm_entry'
        : useMidTrenchCp
        ? 'mid_trench'
        : 'sanctuary';
      this._deathSequenceTimer = this.bot.mode === 'tas' ? 0.35 : 2.6;
      this.hud.showDeathScreen(
        lostShards,
        useChasmRest
          ? 'CHASM REST MONOLITH'
          : useChasmEntry
          ? 'CHASM ENTRY MONOLITH'
          : useMidTrenchCp
          ? 'MID-TRENCH MONOLITH'
          : 'SANCTUARY TUNNEL'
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
    } else if (this._deathRespawnTarget === 'chasm_entry') {
      const ecp = LEVEL2_TOPOLOGY.chasmEntrance;
      this.physics.position.set(ecp.x, ecp.y, ecp.z);
    } else if (this._deathRespawnTarget === 'mid_trench') {
      const mcp = LEVEL1_LANDMARKS.midTrenchCheckpoint;
      this.physics.position.set(mcp.x, mcp.y + 0.8, mcp.z + 3.5);
    } else {
      this.physics.position.set(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z);
    }
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.player.resetTrails(this.physics.position);
    this.player.restoreFull();
    this.droneSquad.restoreAllFull(this.physics.position);
    // Death respawns regular enemies & resets undefeated bosses, while defeated bosses stay dead!
    this._resetRegularEnemies();
    if (!this.progression.state.vexKharDefeated) this.boss.reset();
    if (!this.progression.state.khorVexisDefeated) this.khorVexis.reset();
    this._syncBossDefeatedStates();
    this.combat.clearLockOn();
  }

  _startBossIntroCutscene(bossId) {
    if (this._bossCutscene) return;
    const isKhor = bossId === 'khor-vexis';
    const boss = isKhor ? this.khorVexis : this.boss;
    if (!boss?.alive) return;

    this.combat.clearLockOn();
    this.physics.velocity.set(0, 0, 0);
    this.cameraYaw = 0;
    this.cameraPitch = 0.12;

    if (isKhor) {
      const ke = LEVEL2_TOPOLOGY.khorVexisEntryPos;
      this.physics.position.set(ke.x, ke.y, ke.z);
      this.physics.khorVexisVeilSolid = false;
      this.physics.zone2BossLocked = true;
      this.chasmEnv.setBossVeilActive(true);
      this.progression.discoverZone('arbitral_sanctum');
    } else {
      const ve = LEVEL1_LANDMARKS.vexKharEntryPos;
      this.physics.position.set(ve.x, ve.y, ve.z);
      this.physics.vexKharVeilSolid = false;
      this.physics.bossArenaLocked = true;
      this.environment.setBossArenaState({ locked: true, phase2: false });
      this.progression.discoverZone('cathedral');
    }

    this.player.resetTrails(this.physics.position);
    this.droneSquad.restoreAllFull(this.physics.position);
    this.audio.playPortalLoop();
    this.audio.setCutsceneDucking(true);
    this.worldMarkers.hide();

    this.hud.showBossCutscene({
      title: isKhor ? 'KHOR-VEXIS' : 'VEX-KHAR',
      subtitle: isKhor
        ? 'THE ABYSSAL ARBITER · SOVEREIGN OF THE FRACTURE CHASM'
        : 'THE PIEZO-CONDUIT · WARDEN OF THE ABYSSAL CATHEDRAL',
      accent: isKhor ? '#fbbf24' : '#f43f5e',
      activeDevice: this.input?.activeDevice || 'kbm',
    });

    this._bossCutscene = {
      bossId,
      boss,
      isKhor,
      timer: 0,
      duration: 3.5,
      revealed: false,
      startPos: this.physics.position.clone().add(new THREE.Vector3(4.5, 2.2, 6.2)),
      targetPos: boss.homePos.clone(),
    };
  }

  _finishBossIntroCutscene() {
    const cut = this._bossCutscene;
    if (!cut) return;
    this._bossCutscene = null;
    this.hud.hideBossCutscene();
    this.audio.setCutsceneDucking(false);
    if (!this.onTitleScreen && this.activeRealm === 'world') {
      this.worldMarkers.show();
    }
    if (!cut.revealed) {
      cut.boss.revealForCutscene();
    }
    if (cut.isKhor) {
      cut.boss.awaken();
    } else {
      cut.boss.awaken(this.xenolang);
    }
    // Reset follow camera smoothly behind player
    this._camPos.set(
      this.physics.position.x,
      this.physics.position.y + 2.8,
      this.physics.position.z + 9.2
    );
    this._camLook.copy(cut.boss.homePos);
  }

  _cancelBossCutscene() {
    if (!this._bossCutscene) return;
    this._bossCutscene = null;
    this.hud.hideBossCutscene();
    this.audio.setCutsceneDucking(false);
  }

  _updateBossIntroCutscene(rawDt, elapsedTime, humanInput) {
    const cut = this._bossCutscene;
    if (!cut) return;
    cut.timer += rawDt;

    // Keep arena visuals, flora, and particle bursts alive during the cinematic
    this.combat.update(rawDt, elapsedTime, this.camera);
    this.environment.update(elapsedTime, rawDt);
    this.chasmEnv.update(elapsedTime, rawDt);
    this.environment.caveNetwork?.update(rawDt, elapsedTime, this.physics.position);
    this.chasmEnv.caveNetwork?.update(rawDt, elapsedTime, this.physics.position);
    this.turbidity.material.uniforms.uTime.value = elapsedTime;
    this.player.update(rawDt, elapsedTime, this.physics, { hasDrosteMomentum: false });

    // Allow clean skip after 0.35s via Space / A / Confirm
    if (cut.timer > 0.35 && (humanInput.actions.jump || humanInput.actions.uiConfirm)) {
      this._finishBossIntroCutscene();
      return;
    }

    // Reveal beat at 1.05s: boss materializes out of crystalline resonance with shockwave & title card!
    if (!cut.revealed && cut.timer >= 1.05) {
      cut.revealed = true;
      cut.boss.revealForCutscene();
      this.combat.spawnFractureBurst(
        cut.boss.homePos,
        cut.isKhor ? 0xfbbf24 : 0xf43f5e,
        32
      );
      this.combat.cameraShake = 0.65;
      this.audio.playShockwave();
      if (!cut.isKhor) {
        this.xenolang.speak('boss', 'awaken', { priority: true });
      }
      this.hud.setBossCutsceneTitleVisible(true);
    }

    // Smooth cinematic orbital camera sweep toward boss perch
    const t = Math.min(1, cut.timer / cut.duration);
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const sweepAngle = -0.35 + ease * 0.72;
    const orbitDist = cut.isKhor ? 17.5 - ease * 3.5 : 18.5 - ease * 4.0;
    const camX = cut.targetPos.x + Math.sin(sweepAngle) * orbitDist;
    const camZ = cut.targetPos.z + Math.cos(sweepAngle) * orbitDist;
    const camY = cut.targetPos.y - 1.2 + ease * 3.6;

    this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, rawDt * 4.2));
    if (!this._reducedMotion && this.combat.cameraShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.combat.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.combat.cameraShake;
    }
    const lookTarget = cut.targetPos.clone().add(new THREE.Vector3(0, 1.4, 0));
    this.camera.lookAt(lookTarget);

    if (cut.timer >= cut.duration) {
      this._finishBossIntroCutscene();
    }
  }

  handleEscape() {
    if (this.creditsOverlay?.isOpen) {
      if (this.creditsOverlay.phase === 'scrolling') {
        this.creditsOverlay.skipToChoices();
      } else {
        this.creditsOverlay.close();
        this.audio.stopCreditsTheme();
        this.audio.startAmbience();
        this.hud.show();
        this.worldMarkers.show();
        this._syncModalInputFlag();
      }
      return true;
    }
    if (this._trailerActive) {
      this._stopTrailerMode({ returnToTitle: true });
      return true;
    }
    if (this._bossCutscene) {
      this._finishBossIntroCutscene();
      return true;
    }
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
    if (typeof window !== 'undefined') {
      window.__underfluidTrailer = {
        start: (opts = {}) => this._startTrailerMode(opts),
        stop: () => this._stopTrailerMode({ returnToTitle: true }),
        startRecording: () => this._startTrailerMode({ autoRecord: true }),
        getStatus: () => ({
          active: this._trailerActive,
          recording: Boolean(this._trailerRecorder),
          time: this._trailerTime,
          shotIdx: this._trailerShotIdx,
        }),
        lastBlobUrl: null,
        recordingDone: false,
      };
    }
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (params?.get('trailer') === 'record') {
      this._startTrailerMode({ autoRecord: true });
    } else if (params?.get('trailer') === 'play') {
      this._startTrailerMode({ autoRecord: false });
    } else {
      this._showTitleScreen();
    }
  }

  onExit() {
    if (!this.onTitleScreen && !this._trailerActive && this.bot.mode === 'human') {
      this._saveCurrentProgress(false);
    }
    this._cancelBossCutscene();
    this._creditsDelayTimer = 0;
    this.creditsOverlay?.close();
    this.audio.stopCreditsTheme();
    if (this._trailerActive) this._stopTrailerMode({ returnToTitle: false });
    if (typeof window !== 'undefined' && window.__underfluidTrailer) {
      delete window.__underfluidTrailer;
    }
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
    const topmostUi = this.creditsOverlay?.isOpen
      ? {
          el: this.creditsOverlay.card,
          onBack: () => {
            if (this.creditsOverlay.phase === 'scrolling') {
              this.creditsOverlay.skipToChoices();
            } else {
              this.creditsOverlay.close();
              this.audio.stopCreditsTheme();
              this.audio.startAmbience();
              this.hud.show();
              this.worldMarkers.show();
              this._syncModalInputFlag();
            }
          },
        }
      : this.lootDiscoveryModal?.isOpen
      ? { el: this.lootDiscoveryModal.card, onBack: () => this.lootDiscoveryModal.resume() }
      : this.pauseOptions?.isOpen
      ? { el: this.pauseOptions.card, onBack: () => this.pauseOptions.close() }
      : this.codexModal?.isOpen
      ? { el: this.codexModal.card, onBack: () => this.codexModal.close() }
      : this.objectivesModal?.isOpen
      ? { el: this.objectivesModal.card, onBack: () => this.objectivesModal.close() }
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

    const wasModalOpen = Boolean(topmostUi || this.skillLattice.isOpen);

    if (topmostUi) {
      if (humanInput.actions.audioUnlock && this.onTitleScreen && !this.audio._titleThemeActive) {
        this.audio.unmuteForGame();
        const started = this.audio.startTitleTheme();
        if (started) this.titleScreen.setMusicActive(true, false);
      }
      this.gamepadNav.update(rawDt, humanInput, topmostUi.el, {
        onBack: topmostUi.onBack,
        onClickSound: (confirm) => this.audio.playUiClick(confirm),
        disableLeftStick: Boolean(this.worldMap?.isOpen),
      });
    } else {
      this.gamepadNav.clearFocus();
    }

    // 0A. Celebratory Victory Credits Scenic Backdrop (after defeating Khor-Vexis)
    if (this.creditsOverlay?.isOpen) {
      if (
        this.creditsOverlay.phase === 'scrolling' &&
        (humanInput.actions.jump || humanInput.actions.uiConfirm)
      ) {
        this.creditsOverlay.skipToChoices();
      }
      this._updateScenicCameraReel(rawDt * 0.75, elapsedTime, { isTrailer: false });
      return;
    }

    // Delayed trigger into Credits after Khor-Vexis's 2.5s implosion finishes
    if (this._creditsDelayTimer > 0) {
      this._creditsDelayTimer -= rawDt;
      if (this._creditsDelayTimer <= 0) {
        this._openCreditsSequence();
        return;
      }
    }

    // 0A. Live In-Engine Cinematic Trailer Mode (PRES-02)
    if (this._trailerActive) {
      if (
        this._trailerTime > 0.5 &&
        (humanInput.actions.jump || humanInput.actions.uiConfirm || humanInput.actions.uiCancel)
      ) {
        this._stopTrailerMode({ returnToTitle: true });
        return;
      }
      this._updateScenicCameraReel(rawDt, elapsedTime, { isTrailer: true });
      return;
    }

    // 0. Live Multi-Scene Non-Clipping Attract-Mode Camera Reel on Title Screen (PRES-01)
    if (this.onTitleScreen) {
      this.titleScreen.setGamepadConnected(humanInput.gamepadConnected);
      this._updateScenicCameraReel(rawDt, elapsedTime, { isTrailer: false });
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

    // 0C. Cinematic Skippable Boss Intro Cutscene (triggered by traversing a Resonance Veil)
    if (this._bossCutscene) {
      this._updateBossIntroCutscene(rawDt, elapsedTime, humanInput);
      return;
    }

    this._playtimeAccumSec += rawDt;
    if (
      this.bot.mode === 'human' &&
      (this.activeRealm === 'world' || this.activeRealm === 'nexus') &&
      !this.physics.bossArenaLocked &&
      !this.physics.zone2BossLocked
    ) {
      this._posSaveAccum += rawDt;
      if (this._posSaveAccum >= 8.0) {
        this._posSaveAccum = 0;
        this.progression.setLastPos(this.physics.position, {
          realm: this.activeRealm,
          yaw: this.cameraYaw,
        });
      }
    }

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
    if (effectiveHumanInput.actions.toggleHub && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      if (this.activeRealm === 'tutorial') {
        this._toggleLoadoutDrawer();
      } else {
        this._toggleExpeditionHub();
      }
    }
    if (effectiveHumanInput.actions.toggleNexus && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      if (this.activeRealm === 'nexus') {
        this.exitNexusToZone('shallows');
      } else if (this.progression.state.nexusUnlocked && this.activeRealm === 'world') {
        if (this.physics.bossArenaLocked || this.physics.zone2BossLocked) {
          this.hud.flashBanner('NEXUS WARP LOCKED DURING ACTIVE BOSS ENCOUNTER', 1800);
        } else {
          this.enterNexus();
        }
      }
    }
    if (effectiveHumanInput.actions.toggleCodex && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      if (this.codexModal.isOpen) {
        this.codexModal.close();
      } else {
        this._openCodexModal();
      }
    }
    if (
      effectiveHumanInput.actions.toggleObjectives &&
      !this.skillLattice.isOpen &&
      !this.waypointModalOpen
    ) {
      if (this.objectivesModal.isOpen) this.objectivesModal.close();
      else this._openObjectivesModal();
    }
    if (effectiveHumanInput.actions.toggleMap && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      if (this.worldMap.isOpen) this.worldMap.close();
      else this._openWorldMap();
    }
    if (effectiveHumanInput.actions.toggleLoadout && !this.skillLattice.isOpen && !this.waypointModalOpen) {
      this._toggleLoadoutDrawer();
    }
    if (humanInput.actions.uiCancel) {
      if (this.lootDiscoveryModal?.isOpen) this.lootDiscoveryModal.resume();
      else if (this.worldMap.isOpen) this.worldMap.close();
      else if (this.objectivesModal.isOpen) this.objectivesModal.close();
      else if (this.codexModal.isOpen) this.codexModal.close();
      else if (this.pauseOptions.isOpen) this.pauseOptions.close();
      else if (this.loadoutDrawer.isOpen) this.loadoutDrawer.close();
    }

    // Full 3D viewport camera controls (Orbit + Pan + Zoom + Reset) while 3D Map or Codex is open!
    if (this.worldMap.isOpen) {
      this.worldMap.applyGamepadCamera(rawDt, {
        lookX: humanInput.lookX,
        lookY: humanInput.lookY,
        panX: humanInput.activeDevice === 'gamepad' ? humanInput.right : 0,
        panZ: humanInput.activeDevice === 'gamepad' ? humanInput.forward : 0,
        lt: humanInput.lt || 0,
        rt: humanInput.rt || 0,
        reset: Boolean(humanInput.actions.lockOn),
      });
    }
    if (this.codexModal.isOpen && Math.abs(humanInput.lookX) > 0.001) {
      this.codexModal.rotateBy(humanInput.lookX * 1.6);
    }

    if (
      this.paused ||
      this.lootDiscoveryModal?.isOpen ||
      this.pauseOptions.isOpen ||
      this.codexModal.isOpen ||
      this.objectivesModal.isOpen ||
      this.worldMap.isOpen ||
      this.loadoutDrawer.isOpen
    ) {
      if (this.activeRealm === 'tutorial') {
        this._syncHud(effectiveHumanInput, null);
      }
      return;
    }

    // If a modal closed on this exact frame (e.g., pressing B or Esc), consume the frame so
    // closing a menu never triggers an accidental dodge/jump/attack in gameplay!
    if (wasModalOpen) {
      if (this._pendingLevel0Deploy && this.activeRealm === 'tutorial') {
        this._pendingLevel0Deploy = false;
        this.exitLevel0ToWorld({ skipped: false });
      }
      return;
    }

    if (this._pendingLevel0Deploy && this.activeRealm === 'tutorial') {
      this._pendingLevel0Deploy = false;
      this.exitLevel0ToWorld({ skipped: false });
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
            zone2Enemies: this.zone2Enemies,
            boss: this.boss,
            khorVexis: this.khorVexis,
            portal: this.portal,
            combat: this.combat,
            cameraYaw: this.cameraYaw,
            dungeonState: {
              collectedKeys: this.progression.state.collectedKeys || [],
              activatedPylons: this.progression.state.activatedPylons || [],
              unlockedGates: this.progression.state.unlockedGates || [],
              brokenSecrets: this.progression.state.brokenSecrets || [],
            },
            elapsedTime: this._skyClock || 0,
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
      } else if (this.activeRealm === 'world' && this.environment.isNearMidCheckpoint(this.physics.position)) {
        // Light & Rest at Level 1 Mid-Trench Checkpoint Monolith + Unlock Loop-Back Droste Shortcut!
        this.player.restoreFull();
        this.progression.discoverZone('canyon');
        this.progression.setCheckpointZone('mid_trench');
        this.progression.markMidTrenchShortcutUnlocked();
        this._syncProgressionWorldFlags();
        this.droneSquad.restoreAllFull(this.physics.position);
        for (const e of this.standardEnemies) e.reset();
        this.audio.playAttune();
        this.hud.flashBanner(
          'MID-TRENCH MONOLITH LIT · FLASKS RESTORED · DROSTE SHORTCUT UNSEALED!',
          2900
        );
      } else if (this.activeRealm === 'world' && this.environment.isNearMidShortcut(this.physics.position)) {
        this.audio.playPortalLoop();
        this.physics.position.set(SANCTUARY_SPAWN_POS.x, SANCTUARY_SPAWN_POS.y, SANCTUARY_SPAWN_POS.z);
        this.physics.velocity.set(0, 0, 0);
        this.player.resetTrails(this.physics.position);
        this.droneSquad.restoreAllFull(this.physics.position);
        this.hud.flashBanner('MID-TRENCH DROSTE SHORTCUT · RETURNED TO SANCTUARY TUNNEL', 2200);
      } else if (this.activeRealm === 'world' && this.chasmEnv.isNearEntryCheckpoint(this.physics.position)) {
        // Light & Rest at Level 2 Entrance Checkpoint Monolith!
        this.player.restoreFull();
        this.progression.discoverZone('chasm');
        this.progression.setCheckpointZone('chasm_entry');
        this._syncProgressionWorldFlags();
        this.droneSquad.restoreAllFull(this.physics.position);
        for (const z2e of this.zone2Enemies) z2e.reset();
        this.audio.playAttune();
        this.hud.flashBanner(
          'CHASM ENTRY MONOLITH LIT · LEVEL 2 CHECKPOINT SET & FLASKS RESTORED!',
          2600
        );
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
      } else if (
        this.activeRealm === 'world' &&
        this.chasmEnv.caveNetwork?.findNearInactivePylon(this.physics.position)
      ) {
        const pylon = this.chasmEnv.caveNetwork.findNearInactivePylon(this.physics.position);
        this.progression.activateDungeonPylon(pylon.id);
        this._syncProgressionWorldFlags();
        this.combat.spawnFractureBurst(
          new THREE.Vector3(pylon.pos[0], pylon.pos[1] + 1.4, pylon.pos[2]),
          pylon.colorHex || 0x5eead4,
          36
        );
        this.audio.playAttune();
        this.audio.playShockwave();
        this.input.rumble({ duration: 240, weak: 0.6, strong: 0.85 });

        // Check if all required pylons for the target gate are now activated -> auto-unseal!
        const targetGate = (LEVEL2_DUNGEON_GRAPH.gates || []).find((g) => g.id === pylon.gateId);
        const allActivated =
          targetGate &&
          isGateRequirementMet(targetGate, {
            activatedPylons: this.progression.state.activatedPylons || [],
          });
        if (allActivated && !(this.progression.state.unlockedGates || []).includes(targetGate.id)) {
          this.progression.unlockDungeonGate(targetGate.id);
          this._syncProgressionWorldFlags();
          this.combat.spawnFractureBurst(
            new THREE.Vector3(targetGate.pos[0], targetGate.pos[1], targetGate.pos[2]),
            targetGate.colorHex || 0xc084fc,
            42
          );
          this.hud.flashBanner(`✦ BOTH PYLONS ACTIVE · ${targetGate.name} SHATTERED!`, 3200);
          this.hud.showToast(
            `⚡ GATE UNSEALED: ${targetGate.name}`,
            'Both Twin-Fault Resonance Pylons aligned — descent to Abyssal Basin is open!',
            '#5eead4'
          );
        } else {
          const activeCnt = (targetGate?.requiredPylons || []).filter((pid) =>
            (this.progression.state.activatedPylons || []).includes(pid)
          ).length;
          const reqCnt = targetGate?.requiredPylons?.length || 2;
          this.hud.flashBanner(`${pylon.name} ACTIVATED (${activeCnt}/${reqCnt})`, 2600);
          this.hud.showToast(
            `✦ ${pylon.name} ONLINE (${activeCnt}/${reqCnt})`,
            pylon.desc,
            '#38bdf8'
          );
        }
      } else if (
        this.activeRealm === 'world' &&
        (this.environment.caveNetwork?.findNearLockedGate(this.physics.position) ||
          this.chasmEnv.caveNetwork?.findNearLockedGate(this.physics.position))
      ) {
        const gate =
          this.environment.caveNetwork?.findNearLockedGate(this.physics.position) ||
          this.chasmEnv.caveNetwork?.findNearLockedGate(this.physics.position);
        const canUnlock = isGateRequirementMet(gate, {
          collectedKeys: this.progression.state.collectedKeys || [],
          activatedPylons: this.progression.state.activatedPylons || [],
        });
        if (canUnlock) {
          this.progression.unlockDungeonGate(gate.id);
          this._syncProgressionWorldFlags();
          this.combat.spawnFractureBurst(
            new THREE.Vector3(gate.pos[0], gate.pos[1], gate.pos[2]),
            gate.colorHex || 0xfde047,
            34
          );
          this.audio.playAttune();
          this.audio.playShockwave();
          this.input.rumble({ duration: 240, weak: 0.65, strong: 0.85 });
          this.hud.flashBanner(`${gate.name} UNSEALED · PASSAGE OPEN!`, 2600);
          this.hud.showToast(
            `✦ GATE UNLOCKED: ${gate.name}`,
            gate.keyName
              ? `Used ${gate.keyName} — passage ahead is open!`
              : 'All resonance seals aligned — passage ahead is open!',
            '#fde047'
          );
        } else {
          this.audio.playUiClick(false);
          this.hud.flashBanner(
            gate.keyName
              ? `LOCKED: REQUIRES ${gate.keyName}`
              : 'LOCKED: ACTIVATE BOTH RESONANCE PYLONS',
            2400
          );
          this.hud.showToast(`🔒 ${gate.name} LOCKED`, gate.hint, '#fbbf24');
        }
      } else if (
        this.activeRealm === 'world' &&
        this.boss.alive &&
        this.boss.veilLocked &&
        this.environment.isNearBossVeil(this.physics.position)
      ) {
        this._startBossIntroCutscene('vex-khar');
        return;
      } else if (
        this.activeRealm === 'world' &&
        this.khorVexis.alive &&
        this.khorVexis.veilLocked &&
        this.chasmEnv.isNearBossVeil(this.physics.position)
      ) {
        this._startBossIntroCutscene('khor-vexis');
        return;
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
        dungeonState: {
          level1Graph: LEVEL1_DUNGEON_GRAPH,
          level2Graph: LEVEL2_DUNGEON_GRAPH,
          unlockedGates: this.progression.state.unlockedGates || [],
          brokenSecrets: this.progression.state.brokenSecrets || [],
        },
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

    // Track zone discovery automatically across the expanded 777m Level 1 & Level 2 slice!
    if (this.physics.position.z < -130) this.progression.discoverZone('canyon');
    if (this.physics.position.z < LEVEL1_LANDMARKS.vexKharVeilZ + 1.0) {
      this.progression.discoverZone('cathedral');
    }
    if (this.physics.position.z < LEVEL2_TOPOLOGY.gateZ - 2.0) {
      this.progression.discoverZone('chasm');
      // Auto-advance respawn checkpoint to Level 2 Entrance when playing straight through past Vex-Khar!
      if (
        this.bot.mode === 'human' &&
        (this.progression.state.checkpointZone === 'sanctuary' ||
          this.progression.state.checkpointZone === 'mid_trench')
      ) {
        this.progression.setCheckpointZone('chasm_entry');
        this._syncProgressionWorldFlags();
        this.hud.showToast(
          '✦ LEVEL 2 CHECKPOINT SET',
          'Respawn updated to Fracture Chasm Entry',
          '#34d399'
        );
      }
    }
    if (this.physics.position.z < LEVEL2_TOPOLOGY.chasmCheckpoint.z + 18.0) {
      this.progression.discoverZone('chasm_rest');
    }
    if (this.physics.position.z < LEVEL2_TOPOLOGY.khorVexisVeilZ + 1.5) {
      this.progression.discoverZone('arbitral_sanctum');
    }

    // Hidden Resonance Caches rewarding curiosity across Level 1 & Level 2
    const foundCache =
      this.environment.checkHiddenCachePickup(this.physics.position) ||
      this.chasmEnv.checkHiddenCachePickup(this.physics.position);
    if (foundCache) {
      const gained = Math.round(foundCache.shards * (depthMods.shardScale || 1));
      this.player.shards += gained;
      if (!(this.bot.mode === 'tas' && this.bot.tasCategory === 'any')) {
        this.progression.setShards(this.player.shards);
        this.progression.claimCache(foundCache.id);
      }
      this.player.restoreFull();
      this.combat.spawnFractureBurst(foundCache.position, 0xfde047, 26);
      this.audio.playAttune();
      this.hud.showToast(
        `✦ SECRET DISCOVERED: ${foundCache.name}`,
        `+${gained} Resonance Shards & Full Mend`,
        '#fde047'
      );
      this.hud.flashBanner(`${foundCache.name} CLAIMED · +${gained} SHARDS!`, 2400);
    }

    // Hand-Placed World Relic Pickups (off-axis Gear, Socket Core & Catalyst discoveries!)
    const foundRelic =
      this.environment.checkWorldRelicPickup(this.physics.position) ||
      this.chasmEnv.checkWorldRelicPickup(this.physics.position);
    if (foundRelic) {
      const gainedShards = Math.round((foundRelic.shards || 0) * (depthMods.shardScale || 1));
      const relicItem = foundRelic.itemId ? createItemInstance(foundRelic.itemId) : null;
      this.player.shards += gainedShards;
      if (!(this.bot.mode === 'tas' && this.bot.tasCategory === 'any')) {
        this.progression.setShards(this.player.shards);
        this.progression.claimWorldRelic(foundRelic.id);
        this.progression.addBiomeLoot({
          essenceKey: foundRelic.essenceKey || null,
          essenceAmt: foundRelic.essenceAmt || 0,
          catalystKey: foundRelic.catalystKey || null,
          catalystAmt: foundRelic.catalystAmt || 0,
          socketCoreId: foundRelic.socketCoreId || null,
          item: relicItem,
        });
      }
      this.combat.spawnFractureBurst(foundRelic.position, foundRelic.rarityHex || 0x38bdf8, 30);
      this.audio.playAttune();
      const parts = [];
      if (relicItem) parts.push(relicItem.name);
      if (foundRelic.socketCoreId && SOCKET_CORE_MAP[foundRelic.socketCoreId]) {
        parts.push(SOCKET_CORE_MAP[foundRelic.socketCoreId].name);
      }
      if (foundRelic.catalystKey && foundRelic.catalystAmt) {
        parts.push(`+${foundRelic.catalystAmt} ${foundRelic.catalystKey.replace('_', ' ').toUpperCase()}`);
      }
      if (gainedShards > 0) parts.push(`+${gainedShards} Shards`);
      this.hud.pushLootToast({
        rarity: foundRelic.rarity || 'relic',
        title: `RELIC DISCOVERED: ${foundRelic.name}`,
        detail: parts.join(' · '),
        accent: foundRelic.rarityColor || '#c084fc',
      });
      if (this.bot.mode === 'human' && !this._trailerActive) {
        if (document.pointerLockElement) document.exitPointerLock?.();
        this.lootDiscoveryModal.enqueue(
          {
            sourceLabel: 'WORLD RELIC DISCOVERY',
            rarity: foundRelic.rarity || 'relic',
            rarityColor: foundRelic.rarityColor || '#c084fc',
            title: foundRelic.name,
            item: relicItem,
            socketCoreId: foundRelic.socketCoreId || null,
            catalystKey: foundRelic.catalystKey || null,
            catalystAmt: foundRelic.catalystAmt || 0,
            essenceKey: foundRelic.essenceKey || null,
            essenceAmt: foundRelic.essenceAmt || 0,
            shards: gainedShards,
          },
          this.input?.activeDevice || 'kbm'
        );
        this._syncModalInputFlag();
      }
    }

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
        this.progression.clearFractureDrop();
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

    // Phase 8A + 8B: Update Level 1 & Level 2 Cave Networks (rhythmic traps, key relics, pylons & secret walls!)
    const handleTrapHit = ({ damage, knockback, label }) => {
      const effDmg = Math.round(damage * this.damageTakenScale);
      this.player.takeDamage(effDmg, knockback, this.physics);
      this.combat.spawnFractureBurst(this.physics.position, 0xf97316, 16);
      this.audio.playLithicHit(true);
      this.input.rumble({ duration: 150, weak: 0.5, strong: 0.72 });
      const pt = this._projectToScreen(this.physics.position);
      if (pt) this.hud.spawnDamagePopup(pt.x, pt.y - 24, `${label} -${effDmg}`, '#fb923c');
      if (this.player.integrity <= 0) {
        this._triggerPlayerDeath();
      }
    };

    for (const net of [this.environment.caveNetwork, this.chasmEnv.caveNetwork]) {
      if (!net) continue;
      net.update(dt, elapsedTime, this.physics.position, {
        isPlayerInvulnerable: this.physics.isInvulnerable(),
        onTrapHit: handleTrapHit,
      });

      const foundKey = net.checkKeyPickup(this.physics.position);
      if (foundKey) {
        this.progression.collectDungeonKey(foundKey.id);
        this._syncProgressionWorldFlags();
        this.combat.spawnFractureBurst(
          new THREE.Vector3(foundKey.pos[0], foundKey.pos[1], foundKey.pos[2]),
          foundKey.colorHex || 0xfde047,
          30
        );
        this.audio.playAttune();
        this.hud.flashBanner(`KEY ITEM ACQUIRED: ${foundKey.name}!`, 2800);
        this.hud.showToast(`🔑 KEY RELIC: ${foundKey.name}`, foundKey.desc, '#fde047');
      }
    }
    this.combat.updateShardMotes(dt, this.physics.position, () => {
      this.audio.playShardPickup();
    });
    this.combat.updateLootOrbs(dt, elapsedTime, this.physics.position, (drop) => {
      this.progression.addBiomeLoot({
        essenceKey: drop.essenceKey,
        essenceAmt: drop.essenceAmt,
        catalystKey: drop.catalystKey,
        catalystAmt: drop.catalystAmt,
        socketCoreId: drop.socketCoreId,
        item: drop.item,
      });
      this.audio.playShardPickup();
      if (drop.isRareOrBetter || drop.item || drop.socketCoreId) {
        this.audio.playAttune();
      }
      this.hud.pushLootToast({
        rarity: drop.rarityLabel || drop.rarity || 'common',
        title: drop.title || 'RESONANCE DROP',
        detail: drop.detail || '',
        accent: drop.rarityColor || '#5eead4',
      });
      // For ANY Rare+ discovery (Gear Item, Socket Core, Rare Catalyst, or Boss/Miniboss Milestone),
      // present the unmistakable Loot Discovery Spotlight with 1-click "Open in Loadout" or "Resume"!
      const isSignificant = Boolean(
        drop.isRareOrBetter || drop.item || drop.socketCoreId || drop.deterministic
      );
      if (isSignificant && this.bot.mode === 'human' && !this._trailerActive) {
        if (document.pointerLockElement) document.exitPointerLock?.();
        this.lootDiscoveryModal.enqueue(
          {
            sourceLabel: drop.deterministic ? 'SOVEREIGN MILESTONE DROP' : 'COMBAT LOOT DISCOVERY',
            rarity: drop.rarity || 'rare',
            rarityColor: drop.rarityColor || '#38bdf8',
            title: drop.title,
            item: drop.item || null,
            socketCoreId: drop.socketCoreId || null,
            catalystKey: drop.catalystKey || null,
            catalystAmt: drop.catalystAmt || 0,
            essenceKey: drop.essenceKey || null,
            essenceAmt: drop.essenceAmt || 0,
          },
          this.input?.activeDevice || 'kbm'
        );
        this._syncModalInputFlag();
      }
    });
    this.turbidity.material.uniforms.uTime.value = elapsedTime;
    this.turbidity.points.position.set(
      this.physics.position.x,
      this.physics.position.y * 0.5,
      this.physics.position.z
    );
    const lowPerf = this.progression.getOptions().graphicsQuality === 'performance';
    this.turbidity.points.visible = !lowPerf && this.physics.currentBiome === 'fluid';
    this.flora.update(
      dt,
      elapsedTime,
      this.physics.position,
      this.physics.velocity.length(),
      this.audio
    );
    this.fauna.update(dt, elapsedTime, this.physics.position, {
      playerSpeed: this.physics.velocity.length(),
      dashing: this.physics.dashTimer > 0,
      attacking: this.player.attackTimer > 0,
    });
    if (this.act3Enabled) {
      this.livingFauna.update(dt, elapsedTime, this.physics.position);
    }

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

    // Update Land, Air & Abyssal Vent Stronghold Guardians + 3-Phase Tri-Biome Apex Boss (Act III only)
    if (this.act3Enabled) {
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
    }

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
        this._recordDamageTelemetry(damage);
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
        this._recordDamageTelemetry(damageDealt);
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
        onHitEnemy: ({ enemy, result, attackKind, counterTriggered, damageDealt }) => {
          this._recordDamageTelemetry(damageDealt || 28);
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

    // Test player strikes against Cracked Secret Crystal/Obsidian Walls in Level 1 & Level 2!
    if (this.player.attackTimer > 0 && !this.player.attackDidHit) {
      const isHeavy = this.player.attackKind === 'heavy' || this.player.attackKind === 'plunge';
      const activeNet =
        this.physics.position.z < LEVEL2_TOPOLOGY.gateZ
          ? this.chasmEnv.caveNetwork
          : this.environment.caveNetwork;
      const swRes = activeNet?.damageSecretWall(this.physics.position, 20, {
        heavy: isHeavy,
        plunge: this.player.attackKind === 'plunge',
      });
      if (swRes?.hit) {
        this.player.attackDidHit = true;
        this.audio.playLithicHit(isHeavy || swRes.broken);
        this.combat.spawnFractureBurst(swRes.position, 0xc084fc, swRes.broken ? 34 : 12);
        this.input.rumble({ duration: swRes.broken ? 220 : 90, weak: 0.5, strong: swRes.broken ? 0.85 : 0.4 });
        if (swRes.broken) {
          this.progression.breakSecretWall(swRes.wall.id);
          this.audio.playAttune();
          this.audio.playShockwave();
          this.hud.flashBanner(`SECRET WALL SHATTERED · ${swRes.wall.rewardHint}`, 3200);
          this.hud.showToast('✦ SECRET PASSAGE REVEALED', swRes.wall.rewardHint, '#c084fc');
        } else {
          const pt = this._projectToScreen(swRes.position);
          if (pt) this.hud.spawnDamagePopup(pt.x, pt.y - 18, 'CRACKING! (HEAVY TO SHATTER)', '#c084fc');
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

    // Update projected world-space faction markers (Only Unlocked Allies vs Hostiles vs Bosses + Lost Shards + Checkpoints)
    this.worldMarkers.update({
      camera: this.camera,
      playerPos: this.physics.position,
      drones: this.droneSquad.getUnlockedDrones(),
      targets: this.allCombatTargets,
      checkpoints: [
        {
          id: 'sanctuary-monolith',
          name: 'SANCTUARY MONOLITH',
          position: this.fauna.monolithPos,
          lit: Boolean(this.fauna.monolithLit),
        },
        {
          id: 'mid-trench',
          name: 'MID-TRENCH MONOLITH',
          position: LEVEL1_LANDMARKS.midTrenchCheckpoint,
          lit: Boolean(this.environment.midCheckpointLit),
        },
        {
          id: 'chasm-entry',
          name: 'CHASM ENTRY MONOLITH',
          position: LEVEL2_TOPOLOGY.chasmEntryCheckpoint,
          lit: Boolean(this.chasmEnv.entryCheckpointLit),
        },
        {
          id: 'chasm-rest',
          name: 'CHASM REST MONOLITH',
          position: ZONE2_LANDMARKS.chasmCheckpoint,
          lit: Boolean(this.chasmEnv.checkpointLit),
        },
      ],
      lockedTarget: this.combat.lockedTarget,
      corpseDrop: this.combat.fractureDrop,
      activeDevice: frameInput.activeDevice,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    });

    this.audio.updateDepth(this.physics.position.y, this.physics.currentBiome);
    const activeRadarEnemies = inZ2
      ? this.zone2Enemies
      : [...this.standardEnemies, ...(this.act3Enabled ? this.biomeEnemies : [])];
    const activeRadarBoss = inZ2
      ? this.khorVexis
      : this.act3Enabled && this.apexBoss.alive && this.apexBoss.engaged
      ? this.apexBoss
      : this.boss;
    this._syncHud(frameInput, {
      playerPos: this.physics.position,
      cameraYaw: this.cameraYaw,
      enemies: activeRadarEnemies,
      boss: activeRadarBoss,
      monolithPos: this.fauna.monolithPos,
      checkpoints: [
        { x: this.fauna.monolithPos.x, z: this.fauna.monolithPos.z, lit: Boolean(this.progression.state.nexusUnlocked) },
        {
          x: LEVEL1_LANDMARKS.midTrenchCheckpoint.x,
          z: LEVEL1_LANDMARKS.midTrenchCheckpoint.z,
          lit: Boolean(this.environment.midCheckpointLit),
        },
        {
          x: LEVEL2_TOPOLOGY.chasmEntryCheckpoint.x,
          z: LEVEL2_TOPOLOGY.chasmEntryCheckpoint.z,
          lit: Boolean(this.chasmEnv.entryCheckpointLit),
        },
        {
          x: ZONE2_LANDMARKS.chasmCheckpoint.x,
          z: ZONE2_LANDMARKS.chasmCheckpoint.z,
          lit: Boolean(this.chasmEnv.checkpointLit),
        },
      ],
      portal: inZ2 ? null : this.portal,
      updrafts: inZ2 ? this.chasmEnv.updrafts : this.allUpdrafts,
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
    // Use dynamic seabed floor Y across Level 1 & Level 2 (incl. sunken vaults) + smooth cave wall clamping!
    let camFloor = this.activeRealm === 'world' ? getZoneFloorY(idealPos.z) : this.physics.floorY;
    const camCaveGraph =
      this.activeRealm === 'world' && !this.bossArenaLocked && !this.physics.zone2BossLocked
        ? this.physics.position.z > LEVEL2_TOPOLOGY.gateZ + 1.5 && this.physics.position.z < 14.5
          ? LEVEL1_DUNGEON_GRAPH
          : this.physics.position.z < LEVEL2_TOPOLOGY.gateZ - 1.5
          ? LEVEL2_DUNGEON_GRAPH
          : null
        : null;
    if (camCaveGraph) {
      const ch = findNearestChamber(this.physics.position.x, this.physics.position.y, this.physics.position.z, camCaveGraph);
      if (ch && typeof ch.floorY === 'number') {
        camFloor = Math.min(camFloor, ch.floorY + 0.35);
      }
      const camClamped = clampPointToDungeon(idealPos, camCaveGraph, {
        margin: 0.65,
        maxSkylightY: camCaveGraph.zone === 2 ? 4.2 : 13.0,
        unlockedGates: this.progression.state.unlockedGates || [],
        brokenSecrets: this.progression.state.brokenSecrets || [],
      });
      if (!camClamped.inside) {
        idealPos.set(camClamped.x, camClamped.y, camClamped.z);
      }
    }
    idealPos.y = Math.max(camFloor + 0.85, idealPos.y);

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
    this._updateSkybox(rawDt, this._skyClock + rawDt);
  }

  _updateSkybox(dt, elapsedTime, { overrideZone = null, overrideNexus = null, snap = false } = {}) {
    this._skyClock = elapsedTime;
    if (!this.skyboxMesh || !this.skyboxMat) return;
    this.skyboxMesh.position.copy(this.camera.position);
    this.skyboxMat.uniforms.uTime.value = elapsedTime;

    const targetNexus =
      overrideNexus !== null
        ? overrideNexus
        : this.activeRealm === 'nexus'
        ? 1.0
        : this.activeRealm === 'tutorial'
        ? 0.45
        : 0.0;
    const targetZone =
      overrideZone !== null
        ? overrideZone
        : this.activeRealm === 'world' && isInZone2(this.camera.position.z)
        ? 1.0
        : 0.0;

    if (snap) {
      this.skyboxMat.uniforms.uNexusBlend.value = targetNexus;
      this.skyboxMat.uniforms.uZoneBlend.value = targetZone;
    } else {
      const k = Math.min(1, dt * 3.0);
      this.skyboxMat.uniforms.uNexusBlend.value +=
        (targetNexus - this.skyboxMat.uniforms.uNexusBlend.value) * k;
      this.skyboxMat.uniforms.uZoneBlend.value +=
        (targetZone - this.skyboxMat.uniforms.uZoneBlend.value) * k;
    }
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

      const nearPylon = this.chasmEnv.caveNetwork?.findNearInactivePylon(this.physics.position);
      const nearGate =
        this.environment.caveNetwork?.findNearLockedGate(this.physics.position) ||
        this.chasmEnv.caveNetwork?.findNearLockedGate(this.physics.position);
      const nearSecret =
        this.environment.caveNetwork?.findNearSecretWall(this.physics.position) ||
        this.chasmEnv.caveNetwork?.findNearSecretWall(this.physics.position);
      if (downedDrone) {
        contextPrompt = `{KEY} FIELD-REPAIR ${downedDrone.name}`;
      } else if (nearPylon) {
        contextPrompt = `{KEY} ACTIVATE ${nearPylon.name} · ALIGN TWIN-FAULT SEAL`;
      } else if (nearGate) {
        const canUnlock = isGateRequirementMet(nearGate, {
          collectedKeys: this.progression.state.collectedKeys || [],
          activatedPylons: this.progression.state.activatedPylons || [],
        });
        if (canUnlock) {
          contextPrompt = `{KEY} UNLOCK ${nearGate.name}${nearGate.keyName ? ` (USE ${nearGate.keyName})` : ''}`;
        } else if (Array.isArray(nearGate.requiredPylons) && nearGate.requiredPylons.length > 0) {
          const activeCnt = nearGate.requiredPylons.filter((pid) =>
            (this.progression.state.activatedPylons || []).includes(pid)
          ).length;
          contextPrompt = `🔒 LOCKED: ${nearGate.name} (${activeCnt}/${nearGate.requiredPylons.length} PYLONS ACTIVE · WEST GALLERY & EAST PIT)`;
        } else {
          contextPrompt = `🔒 LOCKED: ${nearGate.name} · FIND ${nearGate.keyName} IN WEST SUNKEN VAULT`;
        }
      } else if (nearSecret) {
        contextPrompt = `✦ ${nearSecret.def.name} · SHATTER WITH HEAVY STRIKE [RT / RMB]`;
      } else if (
        this.boss.alive &&
        this.boss.veilLocked &&
        this.environment.isNearBossVeil(this.physics.position)
      ) {
        contextPrompt = '{KEY} TRAVERSE RESONANCE VEIL · ABYSSAL CATHEDRAL';
      } else if (
        this.khorVexis.alive &&
        this.khorVexis.veilLocked &&
        this.chasmEnv.isNearBossVeil(this.physics.position)
      ) {
        contextPrompt = '{KEY} TRAVERSE RESONANCE VEIL · THE ARBITRAL SANCTUM';
      } else if (this.environment.isNearMidCheckpoint(this.physics.position)) {
        contextPrompt = '{KEY} LIGHT MID-TRENCH MONOLITH · RESTORE FLASKS & SET CHECKPOINT';
      } else if (this.environment.isNearMidShortcut(this.physics.position)) {
        contextPrompt = '{KEY} TRAVERSE DROSTE SHORTCUT → SANCTUARY TUNNEL';
      } else if (this.chasmEnv.isNearEntryCheckpoint(this.physics.position)) {
        contextPrompt = '{KEY} ATTUNE CHASM ENTRY MONOLITH · SET LEVEL 2 CHECKPOINT & RESTORE FLASKS';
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
      humanDevice: this.input?.activeDevice || 'kbm',
      gamepadConnected: frameInput.gamepadConnected,
      pointerLocked: frameInput.pointerLocked,
      tutorialSnap:
        this.activeRealm === 'tutorial' || this.activeRealm === 'world'
          ? this.tutorial.getSnapshot(frameInput.activeDevice)
          : null,
      botSnap: this.bot.getHudSnapshot(),
      telemetrySnap: this._getTelemetrySnapshot(),
      activeObjectivePin: this._showObjectivePin
        ? evaluateObjectives(this.progression.state, {
            codexMastered: computeCodexStats(this.progression.state.codex, {
              includeAct3: this.act3Enabled,
            }).mastered,
            xenoglossRank: derived.xenoglossRank || 0,
          }).activePin
        : null,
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
    this.objectivesModal?.dispose();
    this.lootDiscoveryModal?.dispose();
    this.worldMap?.dispose();
    this.worldMarkers?.dispose();
    this.creditsOverlay?.dispose();
  }
}
