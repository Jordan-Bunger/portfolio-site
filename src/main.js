import './styles/global.css';
import './styles/aesthetics.css';
import {
  PRIVATE_PROTOTYPE_ENABLED,
  PRIVATE_PROTOTYPE_ROUTE,
  loadPrivatePrototypeFactory,
} from 'virtual:private-prototype';
import { SceneManager } from './SceneManager.js';
import { HomeCube } from './scenes/HomeCube.js';
import { AboutScene } from './scenes/AboutScene.js';
import { ContactScene } from './scenes/ContactScene.js';
import { VisitorsScene } from './scenes/VisitorsScene.js';
import { StructuresScene } from './scenes/StructuresScene.js';
import { StructureTypeHubScene } from './scenes/StructureTypeHubScene.js';
import { HypergraphScene } from './scenes/HypergraphScene.js';
import { SoundProofScene } from './scenes/SoundProofScene.js';
import { HypergraphOpsScene } from './scenes/HypergraphOpsScene.js';
import { RelationCubeScene } from './scenes/RelationCubeScene.js';
import { PropertyGalleryScene } from './scenes/PropertyGalleryScene.js';
import { ConjecturesScene } from './scenes/ConjecturesScene.js';
import { VisualProofsScene } from './scenes/VisualProofsScene.js';
import { FavoritesScene } from './scenes/FavoritesScene.js';
import { HistoryScene } from './scenes/HistoryScene.js';
import { SiteAtlasScene } from './scenes/SiteAtlasScene.js';
import { GamesScene } from './scenes/GamesScene.js';
import { PuzzleHubScene } from './scenes/PuzzleHubScene.js';
import { ArcadeScene } from './scenes/ArcadeScene.js';
import { DataAIHubScene } from './scenes/DataAIHubScene.js';
import { DataAIGroupScene } from './scenes/DataAIGroupScene.js';
import { DataAITopicScene } from './scenes/DataAITopicScene.js';
import { AchievementsHallScene } from './scenes/AchievementsHallScene.js';
import { visitorStream } from './services/visitorStream.js';
import { navigationHistory } from './services/navigationHistory.js';
import {
  normalizePathname,
  resolveInitialDeepLink,
  syncBrowserUrl,
} from './services/deepLinkRouter.js';
import { navigatorTools } from './services/navigatorTools.js';
import { tourAgent } from './services/tourAgent.js';
import { achievements } from './services/achievements.js';
import { detectWebGLSupport, mountWebGLFallback } from './ui/WebGLFallback.js';

let canvas = document.querySelector('canvas.webgl');
if (!canvas) {
  canvas = document.createElement('canvas');
  canvas.classList.add('webgl');
  document.body.appendChild(canvas);
}

function bootPortfolio() {
  if (!detectWebGLSupport()) {
    mountWebGLFallback();
    return;
  }

  let sceneManager;
  try {
    // 1. Create the manager (initializes EffectComposer + persistent GlobalNavDock + UnrealBloomPass)
    sceneManager = new SceneManager(canvas);
  } catch (err) {
    console.warn('[WebGLFallback] WebGLRenderer failed to initialize:', err);
    mountWebGLFallback();
    return;
  }

// 2. Create all scenes
const width = window.innerWidth;
const height = window.innerHeight;
const aboutScene = new AboutScene(width, height);
const contactScene = new ContactScene(width, height);
const visitorsScene = new VisitorsScene(width, height);
const structuresScene = new StructuresScene(width, height);
const structureTypeHubScene = new StructureTypeHubScene(width, height);
const hypergraphScene = new HypergraphScene(width, height);
const soundProofScene = new SoundProofScene(width, height);
const opsScene = new HypergraphOpsScene(width, height);
const relationCubeScene = new RelationCubeScene(width, height);
const propertyGalleryScene = new PropertyGalleryScene(width, height);
const conjecturesScene = new ConjecturesScene(width, height);
const visualProofsScene = new VisualProofsScene(width, height);
const favoritesScene = new FavoritesScene(width, height);
const historyScene = new HistoryScene(width, height);
const siteAtlasScene = new SiteAtlasScene(width, height);
const gamesScene = new GamesScene(width, height);
const puzzleHubScene = new PuzzleHubScene(width, height);
const arcadeScene = new ArcadeScene(width, height);
const dataAIHubScene = new DataAIHubScene(width, height);
const dataAIGroupScene = new DataAIGroupScene(width, height);
const dataAITopicScene = new DataAITopicScene(width, height);
const achievementsHallScene = new AchievementsHallScene(width, height);

const homeScene = new HomeCube(
  width,
  height,
  aboutScene,
  contactScene,
  visitorsScene,
  hypergraphScene,
  gamesScene,
  structuresScene,
  dataAIHubScene
);

// Canonical scene identifiers for routing, HUD metadata, history, and clickstream telemetry
aboutScene.sceneName = 'About';
contactScene.sceneName = 'Contact';
visitorsScene.sceneName = 'Visitors';
structuresScene.sceneName = 'Structures';
structureTypeHubScene.sceneName = 'StructureTypeHub';
hypergraphScene.sceneName = 'Hypergraphs';
soundProofScene.sceneName = 'SoundProof';
opsScene.sceneName = 'HypergraphOps';
relationCubeScene.sceneName = 'RelationCube';
propertyGalleryScene.sceneName = 'PropertyGallery';
conjecturesScene.sceneName = 'Conjectures';
visualProofsScene.sceneName = 'VisualProofs';
favoritesScene.sceneName = 'Favorites';
historyScene.sceneName = 'History';
siteAtlasScene.sceneName = 'SiteAtlas';
gamesScene.sceneName = 'Games';
puzzleHubScene.sceneName = 'PuzzleHub';
arcadeScene.sceneName = 'Arcade';
dataAIHubScene.sceneName = 'DataAIHub';
dataAIGroupScene.sceneName = 'DataAIGroup';
dataAITopicScene.sceneName = 'DataAITopic';
achievementsHallScene.sceneName = 'AchievementsHall';
homeScene.sceneName = 'Home';

// Parent references
aboutScene.parentScene = homeScene;
contactScene.parentScene = homeScene;
visitorsScene.parentScene = homeScene;
structuresScene.parentScene = homeScene;
structureTypeHubScene.parentScene = structuresScene;
hypergraphScene.parentScene = structuresScene;
soundProofScene.parentScene = homeScene;
opsScene.parentScene = homeScene;
relationCubeScene.parentScene = homeScene;
propertyGalleryScene.parentScene = homeScene;
conjecturesScene.parentScene = homeScene;
visualProofsScene.parentScene = homeScene;
favoritesScene.parentScene = homeScene;
historyScene.parentScene = homeScene;
siteAtlasScene.parentScene = homeScene;
gamesScene.parentScene = homeScene;
puzzleHubScene.parentScene = gamesScene;
arcadeScene.parentScene = gamesScene;
dataAIHubScene.parentScene = homeScene;
dataAIGroupScene.parentScene = dataAIHubScene;
dataAITopicScene.parentScene = dataAIGroupScene;
achievementsHallScene.parentScene = homeScene;

// Bidirectional links across the Hypergraph Suite, Games Hub & Researcher Workbench
const navigate = (targetScene) => sceneManager.navigateTo(targetScene);
const bindSnapshotSync = (sceneInst) => {
  sceneInst.onStateSnapshot = (snap, label) => {
    navigationHistory.updateCurrentSnapshot(snap, label);
    if (sceneManager.activeScene === sceneInst) {
      syncBrowserUrl(sceneInst.sceneName, snap);
      sceneManager.refreshSpatialPrompts?.();
      sceneManager.breadcrumbHUD?.setScene(sceneInst.sceneName, snap);
    }
  };
};

structuresScene.typeHubScene = structureTypeHubScene;
structuresScene.hypergraphScene = hypergraphScene;
structuresScene.soundProofScene = soundProofScene;
structuresScene.onNavigate = navigate;
structuresScene.onNavigateQuery = (q) => sceneManager.navigateByCanonicalQuery(q);
bindSnapshotSync(structuresScene);

structureTypeHubScene.structuresScene = structuresScene;
structureTypeHubScene.soundProofScene = soundProofScene;
structureTypeHubScene.onNavigate = navigate;
structureTypeHubScene.onNavigateQuery = (q) => sceneManager.navigateByCanonicalQuery(q);
bindSnapshotSync(structureTypeHubScene);

hypergraphScene.soundProofScene = soundProofScene;
hypergraphScene.opsScene = opsScene;
hypergraphScene.relationCubeScene = relationCubeScene;
hypergraphScene.propertyGalleryScene = propertyGalleryScene;
hypergraphScene.favoritesScene = favoritesScene;
hypergraphScene.conjecturesScene = conjecturesScene;
hypergraphScene.visualProofsScene = visualProofsScene;
hypergraphScene.puzzleHubScene = puzzleHubScene;
hypergraphScene.gamesScene = gamesScene;
hypergraphScene.onNavigate = navigate;
bindSnapshotSync(hypergraphScene);

gamesScene.puzzleHubScene = puzzleHubScene;
gamesScene.arcadeScene = arcadeScene;
gamesScene.onLaunchSilicate = () => launchSilicateUnderfluid();
gamesScene.onNavigate = navigate;
gamesScene.onCameraFocus = (pos, look, dur) =>
  sceneManager.spacetime.focusCamera(pos, look, dur);
bindSnapshotSync(gamesScene);

arcadeScene.gamesScene = gamesScene;
arcadeScene.onNavigate = navigate;
bindSnapshotSync(arcadeScene);

puzzleHubScene.gamesScene = gamesScene;
puzzleHubScene.hypergraphScene = hypergraphScene;
puzzleHubScene.onNavigate = navigate;
puzzleHubScene.onCameraFocus = (pos, look, dur) =>
  sceneManager.spacetime.focusCamera(pos, look, dur);
bindSnapshotSync(puzzleHubScene);

dataAIHubScene.groupScene = dataAIGroupScene;
dataAIHubScene.topicScene = dataAITopicScene;
dataAIHubScene.onNavigate = navigate;
dataAIHubScene.onNavigateQuery = (q) => sceneManager.navigateByCanonicalQuery(q);
bindSnapshotSync(dataAIHubScene);

dataAIGroupScene.hubScene = dataAIHubScene;
dataAIGroupScene.topicScene = dataAITopicScene;
dataAIGroupScene.onNavigate = navigate;
bindSnapshotSync(dataAIGroupScene);

dataAITopicScene.hubScene = dataAIHubScene;
dataAITopicScene.groupScene = dataAIGroupScene;
dataAITopicScene.soundProofScene = soundProofScene;
dataAITopicScene.onNavigate = navigate;
dataAITopicScene.onNavigateQuery = (q) => sceneManager.navigateByCanonicalQuery(q);
bindSnapshotSync(dataAITopicScene);

achievementsHallScene.onNavigate = navigate;
achievementsHallScene.onNavigateQuery = (q) => sceneManager.navigateByCanonicalQuery(q);
bindSnapshotSync(achievementsHallScene);

relationCubeScene.hypergraphScene = hypergraphScene;
relationCubeScene.propertyGalleryScene = propertyGalleryScene;
relationCubeScene.onNavigate = navigate;

propertyGalleryScene.hypergraphScene = hypergraphScene;
propertyGalleryScene.relationCubeScene = relationCubeScene;
propertyGalleryScene.onNavigate = navigate;
bindSnapshotSync(propertyGalleryScene);

soundProofScene.hypergraphScene = hypergraphScene;
soundProofScene.structuresScene = structuresScene;
soundProofScene.onNavigate = navigate;
soundProofScene.onOpenResonator = () => sceneManager.openHarmonicResonator();

opsScene.hypergraphScene = hypergraphScene;
opsScene.soundProofScene = soundProofScene;
opsScene.conjecturesScene = conjecturesScene;
opsScene.onNavigate = navigate;
bindSnapshotSync(opsScene);

conjecturesScene.hypergraphScene = hypergraphScene;
conjecturesScene.visualProofsScene = visualProofsScene;
conjecturesScene.propertyGalleryScene = propertyGalleryScene;
conjecturesScene.onNavigate = navigate;
bindSnapshotSync(conjecturesScene);

visualProofsScene.hypergraphScene = hypergraphScene;
visualProofsScene.propertyGalleryScene = propertyGalleryScene;
visualProofsScene.conjecturesScene = conjecturesScene;
visualProofsScene.onNavigate = navigate;
visualProofsScene.onCameraFocus = (pos, look, dur) =>
  sceneManager.spacetime.focusCamera(pos, look, dur);
bindSnapshotSync(visualProofsScene);

favoritesScene.hypergraphScene = hypergraphScene;
favoritesScene.soundProofScene = soundProofScene;
favoritesScene.opsScene = opsScene;
favoritesScene.onNavigate = navigate;

sceneManager.setHomeScene(homeScene);
sceneManager.setHistoryScene(historyScene);
sceneManager.setAtlasScene(siteAtlasScene);
homeScene.onNavigate = navigate;
homeScene.onOpenArchitecture = () =>
  sceneManager.navigateByCanonicalQuery('?scene=visitors&arch=1');
bindSnapshotSync(aboutScene);
bindSnapshotSync(visitorsScene);

// Infinite Droste fractal self-portal completion hook (honors 'preserve' vs 'reset' loop origin mode!)
homeScene.onRecursiveDiveComplete = ({ resetCamera = false } = {}) => {
  if (resetCamera) {
    sceneManager.spacetime.resetCamera(false);
  }
  achievements.recordStrangeLoop();
};

// Register all scenes with the 8-Aesthetic Engine so live portal previews & themes match immediately
const allScenes = [
  homeScene,
  aboutScene,
  contactScene,
  visitorsScene,
  structuresScene,
  structureTypeHubScene,
  hypergraphScene,
  soundProofScene,
  opsScene,
  relationCubeScene,
  propertyGalleryScene,
  conjecturesScene,
  visualProofsScene,
  favoritesScene,
  historyScene,
  siteAtlasScene,
  gamesScene,
  puzzleHubScene,
  arcadeScene,
  dataAIHubScene,
  dataAIGroupScene,
  dataAITopicScene,
  achievementsHallScene,
];
allScenes.forEach((s) => sceneManager.registerScene(s));

const sceneRegistry = Object.fromEntries(allScenes.map((s) => [s.sceneName, s]));
sceneManager.setSceneRegistry(sceneRegistry);

siteAtlasScene.onNavigate = navigate;
siteAtlasScene.onTeleportQuery = (query) => {
  const target = query ? resolveInitialDeepLink(query, sceneRegistry) : homeScene;
  if (target) sceneManager.navigateTo(target);
};
siteAtlasScene.onStartTour = () => tourAgent.startTour('hiring-manager', { spoken: true });
siteAtlasScene.onCameraFocus = (pos, look, dur) =>
  sceneManager.spacetime.focusCamera(pos, look, dur);
bindSnapshotSync(siteAtlasScene);

// Public playable vertical slice launcher (/games/silicate-underfluid, /demo redirect) — lazy code-split chunk
let silicateInstance = null;
async function launchSilicateUnderfluid() {
  if (!silicateInstance) {
    const mod = await import('./game/underfluid/index.js');
    const factory = mod.createUnderfluidDemoScene;
    if (typeof factory !== 'function') return;
    silicateInstance = factory({
      width: window.innerWidth,
      height: window.innerHeight,
      onExitToGames: () => {
        sceneManager.setGraphicsQuality('balanced');
        sceneManager.setBloomStrength(0.65);
        sceneManager.navigateTo(gamesScene);
      },
      onSetBloomStrength: (strength) => sceneManager.setBloomStrength(strength),
      onSetGraphicsQuality: (quality) => sceneManager.setGraphicsQuality(quality),
    });
    silicateInstance.sceneName = 'SilicateUnderfluid';
    silicateInstance.parentScene = gamesScene;
    silicateInstance.isUnlistedScene = false;
    sceneRegistry.SilicateUnderfluid = silicateInstance;
  }
  if (window.history?.replaceState) {
    window.history.replaceState(null, '', '/games/silicate-underfluid');
  }
  sceneManager.setScene(silicateInstance);
  sceneManager.onWindowResize();
}

sceneManager.onLazyLaunchScene = (sceneName) => {
  if (sceneName === 'SilicateUnderfluid') {
    launchSilicateUnderfluid();
  }
};

// Dev-only isolated prototype launcher (100% tree-shaken to 0 bytes in production builds)
let privateProtoInstance = null;
async function launchPrivatePrototype() {
  if (!PRIVATE_PROTOTYPE_ENABLED) return;
  if (!privateProtoInstance) {
    const factory = await loadPrivatePrototypeFactory();
    if (typeof factory !== 'function') return;
    privateProtoInstance = factory({
      width: window.innerWidth,
      height: window.innerHeight,
      onExitToGames: () => sceneManager.navigateTo(gamesScene),
      onSetBloomStrength: (strength) => sceneManager.setBloomStrength(strength),
    });
    privateProtoInstance.parentScene = gamesScene;
    privateProtoInstance.isPrivateDevScene = true;
  }
  if (PRIVATE_PROTOTYPE_ROUTE && window.history?.replaceState) {
    window.history.replaceState(null, '', PRIVATE_PROTOTYPE_ROUTE);
  }
  sceneManager.setScene(privateProtoInstance, undefined, undefined, { recordHistory: false });
  sceneManager.onWindowResize();
}

if (PRIVATE_PROTOTYPE_ENABLED) {
  gamesScene.onLaunchPrivatePrototype = () => {
    launchPrivatePrototype();
  };
}

// Bind deterministic agentic tool-calling runtime & autonomous Persona Tour / Hunter agent
tourAgent.bind({ sceneManager, sceneRegistry });
navigatorTools.bind({ sceneManager, sceneRegistry, tourAgent });

// 3. Start clickstream service and enter initial scene (honoring clean pathnames & canonical deep-links!)
visitorStream.start();
const initialPath = normalizePathname(window.location.pathname).toLowerCase();
if (
  initialPath === '/demo' ||
  initialPath.startsWith('/demo/') ||
  initialPath === '/games/silicate-underfluid'
) {
  // Publicly unveiled at /games/silicate-underfluid (/demo cleanly redirects without noindex)
  if (window.history?.replaceState) {
    window.history.replaceState(null, '', '/games/silicate-underfluid');
  }
  sceneManager.setScene(gamesScene, undefined, undefined, { recordHistory: false });
  launchSilicateUnderfluid();
} else if (PRIVATE_PROTOTYPE_ENABLED && PRIVATE_PROTOTYPE_ROUTE && initialPath === PRIVATE_PROTOTYPE_ROUTE) {
  sceneManager.setScene(gamesScene);
  launchPrivatePrototype();
} else {
  const initialScene =
    resolveInitialDeepLink(window.location.search, sceneRegistry, window.location.pathname) ||
    homeScene;
  sceneManager.setScene(initialScene);
}

  // 4. Start the engine
  sceneManager.update();
}

bootPortfolio();
