import './styles/global.css';
import { SceneManager } from './SceneManager.js';
import { HomeCube } from './scenes/HomeCube.js';
import { FoyerSphere } from './scenes/FoyerSphere.js';
import { ContactScene } from './scenes/ContactScene.js';
import { VisitorsScene } from './scenes/VisitorsScene.js';
import { visitorStream } from './services/visitorStream.js';

let canvas = document.querySelector('canvas.webgl');
if (!canvas) {
  canvas = document.createElement('canvas');
  canvas.classList.add('webgl');
  document.body.appendChild(canvas);
}

// 1. Create the manager (initializes EffectComposer + UnrealBloomPass)
const sceneManager = new SceneManager(canvas);

// 2. Create the scenes
const width = window.innerWidth;
const height = window.innerHeight;
const foyerScene = new FoyerSphere(width, height);
const contactScene = new ContactScene(width, height);
const visitorsScene = new VisitorsScene(width, height);
const homeScene = new HomeCube(width, height, foyerScene, contactScene, visitorsScene);

// Canonical scene identifiers for routing, HUD metadata, and clickstream telemetry
foyerScene.sceneName = 'About';
contactScene.sceneName = 'Contact';
visitorsScene.sceneName = 'Visitors';
homeScene.sceneName = 'Home';

foyerScene.parentScene = homeScene;
contactScene.parentScene = homeScene;
visitorsScene.parentScene = homeScene;

// 3. Start clickstream service and enter Home
visitorStream.start();
sceneManager.setScene(homeScene);

// 4. Start the engine
sceneManager.update();
