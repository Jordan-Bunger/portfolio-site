import { SceneManager } from './SceneManager.js';
import { HomeCube } from './scenes/HomeCube.js';
import { FoyerSphere } from './scenes/FoyerSphere.js'; // NEW
import { ContactScene } from './scenes/ContactScene.js';

let canvas = document.querySelector('canvas.webgl');
if (!canvas) {
  canvas = document.createElement('canvas');
  canvas.classList.add('webgl');
  document.body.appendChild(canvas);
}

document.body.style.margin = '0';

document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.style.backgroundColor = '#000000'; // <-- ADD THIS

document.body.style.overflow = 'hidden';

// 1. Create the manager (this initializes the EffectComposer)
const sceneManager = new SceneManager(canvas);

// 2. Create the scenes
const width = window.innerWidth;
const height = window.innerHeight;
const foyerScene = new FoyerSphere(width, height);
const contactScene = new ContactScene(width, height); 
const homeScene = new HomeCube(width, height, foyerScene, contactScene); 

foyerScene.parentScene = homeScene; 
contactScene.parentScene = homeScene; 

// 3. Set the scene (this pipes the HomeCube into the composer's RenderPass)
sceneManager.setScene(homeScene, "Home", "Select a geometric primitive to traverse spaces.");

// 4. Start the engine
sceneManager.update();