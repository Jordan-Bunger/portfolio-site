import { SceneManager } from './SceneManager.js';
import { HomeCube } from './scenes/HomeCube.js';

// 1. Setup the canvas in the DOM
let canvas = document.querySelector('canvas.webgl');
if (!canvas) {
  canvas = document.createElement('canvas');
  canvas.classList.add('webgl');
  document.body.appendChild(canvas);
}

// Remove default body margins to prevent scrollbars
document.body.style.margin = '0';
document.body.style.overflow = 'hidden';

// 2. Initialize the core orchestrator
const sceneManager = new SceneManager(canvas);

// 3. Instantiate your first abstract space
// We pass the dimensions so the scene can set up its camera correctly
const homeScene = new HomeCube(window.innerWidth, window.innerHeight);

// 4. Mount the scene and start the engine
sceneManager.setScene(homeScene);
sceneManager.update();