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

document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.style.backgroundColor = '#000000';

// 1. Create the manager (initializes the EffectComposer + UnrealBloomPass)
const sceneManager = new SceneManager(canvas);

// 2. Create the scenes
const width = window.innerWidth;
const height = window.innerHeight;
const foyerScene = new FoyerSphere(width, height);
const contactScene = new ContactScene(width, height);
const visitorsScene = new VisitorsScene(width, height);
const homeScene = new HomeCube(width, height, foyerScene, contactScene, visitorsScene);

// Canonical scene identifiers for clickstream telemetry without modifying existing scenes
foyerScene.sceneName = 'About';
contactScene.sceneName = 'Contact';
visitorsScene.sceneName = 'Visitors';
homeScene.sceneName = 'Home';

foyerScene.parentScene = homeScene;
contactScene.parentScene = homeScene;
visitorsScene.parentScene = homeScene;

// 3. Start the Phase 1 mock clickstream and enter Home
visitorStream.start();
sceneManager.setScene(homeScene, "Home", "Select a geometric primitive to traverse spaces.");

// 4. Start the engine
sceneManager.update();