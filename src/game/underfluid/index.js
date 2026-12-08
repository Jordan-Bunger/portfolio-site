/**
 * Lazy-loaded entrypoint for SILICATE // UNDERFLUID unlisted playable vertical slice (/demo).
 * Code-split by Vite into an async chunk so 0 bytes load on initial portfolio landing.
 */

import { UnderfluidSliceScene } from './UnderfluidSliceScene.js';

export function createUnderfluidDemoScene(options) {
  return new UnderfluidSliceScene(options);
}

export const createPrivatePrototypeScene = createUnderfluidDemoScene;
