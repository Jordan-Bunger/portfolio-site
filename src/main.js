import './styles/global.css';
import './styles/aesthetics.css';
import { SceneManager } from './SceneManager.js';
import { HomeCube } from './scenes/HomeCube.js';
import { AboutScene } from './scenes/AboutScene.js';
import { ContactScene } from './scenes/ContactScene.js';
import { VisitorsScene } from './scenes/VisitorsScene.js';
import { HypergraphScene } from './scenes/HypergraphScene.js';
import { SoundProofScene } from './scenes/SoundProofScene.js';
import { HypergraphOpsScene } from './scenes/HypergraphOpsScene.js';
import { RelationCubeScene } from './scenes/RelationCubeScene.js';
import { PropertyGalleryScene } from './scenes/PropertyGalleryScene.js';
import { FavoritesScene } from './scenes/FavoritesScene.js';
import { HistoryScene } from './scenes/HistoryScene.js';
import { visitorStream } from './services/visitorStream.js';
import { navigationHistory } from './services/navigationHistory.js';

let canvas = document.querySelector('canvas.webgl');
if (!canvas) {
  canvas = document.createElement('canvas');
  canvas.classList.add('webgl');
  document.body.appendChild(canvas);
}

// 1. Create the manager (initializes EffectComposer + persistent GlobalNavDock + UnrealBloomPass)
const sceneManager = new SceneManager(canvas);

// 2. Create all scenes
const width = window.innerWidth;
const height = window.innerHeight;
const aboutScene = new AboutScene(width, height);
const contactScene = new ContactScene(width, height);
const visitorsScene = new VisitorsScene(width, height);
const hypergraphScene = new HypergraphScene(width, height);
const soundProofScene = new SoundProofScene(width, height);
const opsScene = new HypergraphOpsScene(width, height);
const relationCubeScene = new RelationCubeScene(width, height);
const propertyGalleryScene = new PropertyGalleryScene(width, height);
const favoritesScene = new FavoritesScene(width, height);
const historyScene = new HistoryScene(width, height);

const homeScene = new HomeCube(
  width,
  height,
  aboutScene,
  contactScene,
  visitorsScene,
  hypergraphScene
);

// Canonical scene identifiers for routing, HUD metadata, history, and clickstream telemetry
aboutScene.sceneName = 'About';
contactScene.sceneName = 'Contact';
visitorsScene.sceneName = 'Visitors';
hypergraphScene.sceneName = 'Hypergraphs';
soundProofScene.sceneName = 'SoundProof';
opsScene.sceneName = 'HypergraphOps';
relationCubeScene.sceneName = 'RelationCube';
propertyGalleryScene.sceneName = 'PropertyGallery';
favoritesScene.sceneName = 'Favorites';
historyScene.sceneName = 'History';
homeScene.sceneName = 'Home';

// Parent Home references
aboutScene.parentScene = homeScene;
contactScene.parentScene = homeScene;
visitorsScene.parentScene = homeScene;
hypergraphScene.parentScene = homeScene;
soundProofScene.parentScene = homeScene;
opsScene.parentScene = homeScene;
relationCubeScene.parentScene = homeScene;
propertyGalleryScene.parentScene = homeScene;
favoritesScene.parentScene = homeScene;
historyScene.parentScene = homeScene;

// Bidirectional links across the Hypergraph Suite
const navigate = (targetScene) => sceneManager.navigateTo(targetScene);
hypergraphScene.soundProofScene = soundProofScene;
hypergraphScene.opsScene = opsScene;
hypergraphScene.relationCubeScene = relationCubeScene;
hypergraphScene.propertyGalleryScene = propertyGalleryScene;
hypergraphScene.favoritesScene = favoritesScene;
hypergraphScene.onNavigate = navigate;
hypergraphScene.onStateSnapshot = (snap, label) =>
  navigationHistory.updateCurrentSnapshot(snap, label);

relationCubeScene.hypergraphScene = hypergraphScene;
relationCubeScene.propertyGalleryScene = propertyGalleryScene;
relationCubeScene.onNavigate = navigate;

propertyGalleryScene.hypergraphScene = hypergraphScene;
propertyGalleryScene.relationCubeScene = relationCubeScene;
propertyGalleryScene.onNavigate = navigate;
propertyGalleryScene.onStateSnapshot = (snap, label) =>
  navigationHistory.updateCurrentSnapshot(snap, label);

soundProofScene.hypergraphScene = hypergraphScene;
soundProofScene.onNavigate = navigate;

opsScene.hypergraphScene = hypergraphScene;
opsScene.soundProofScene = soundProofScene;
opsScene.onNavigate = navigate;

favoritesScene.hypergraphScene = hypergraphScene;
favoritesScene.soundProofScene = soundProofScene;
favoritesScene.opsScene = opsScene;
favoritesScene.onNavigate = navigate;

sceneManager.setHomeScene(homeScene);
sceneManager.setHistoryScene(historyScene);

// Register all scenes with the 5-Aesthetic Engine so live portal previews match immediately
[
  homeScene,
  aboutScene,
  contactScene,
  visitorsScene,
  hypergraphScene,
  soundProofScene,
  opsScene,
  relationCubeScene,
  propertyGalleryScene,
  favoritesScene,
  historyScene,
].forEach((s) => sceneManager.registerScene(s));

// 3. Start clickstream service and enter Home
visitorStream.start();
sceneManager.setScene(homeScene);

// 4. Start the engine
sceneManager.update();
