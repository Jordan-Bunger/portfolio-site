import { SceneManager } from './SceneManager.js';
import { HomeCube } from './scenes/HomeCube.js';
import { FoyerSphere } from './scenes/FoyerSphere.js'; // NEW

let canvas = document.querySelector('canvas.webgl');
if (!canvas) {
  canvas = document.createElement('canvas');
  canvas.classList.add('webgl');
  document.body.appendChild(canvas);
}

document.body.style.margin = '0';
document.body.style.overflow = 'hidden';

const sceneManager = new SceneManager(canvas);

const width = window.innerWidth;
const height = window.innerHeight;

// Initialize Foyer first, so we can pass it into the Home Cube
const foyerScene = new FoyerSphere(width, height);
const homeScene = new HomeCube(width, height, foyerScene); // PASS AS ARGUMENT

sceneManager.setScene(homeScene);
sceneManager.update();