/**
 * 3D Structure Renderer Bootstrap Barrel (P8.1 + P8.2)
 *
 * Parallel worktree guide (P8.3, P8.4):
 *   1. Add your Three.js renderer adapter in `src/scenes/structures/<pack>Renderer.js`.
 *   2. Register it below (1 line) so `StructuresScene` renders it automatically!
 */

import {
  buildFallbackStructureModel,
  getStructureRenderer,
  hasStructureRenderer,
  listStructureRenderers,
  registerStructureRenderer,
} from './rendererRegistry.js';
import { algebraGroupsRenderer } from './algebraGroupsRenderer.js';
import { analysisFieldsRenderer } from './analysisFieldsRenderer.js';
import { automataComputeRenderer } from './automataComputeRenderer.js';
import { cellularFractalsRenderer } from './cellularFractalsRenderer.js';
import { combinatoricsMatroidsRenderer } from './combinatoricsMatroidsRenderer.js';
import { cryptoLatticesRenderer } from './cryptoLatticesRenderer.js';
import { dataCubesRenderer } from './dataCubesRenderer.js';
import { gamesOptimizationRenderer } from './gamesOptimizationRenderer.js';
import { geographiesRenderer } from './geographiesRenderer.js';
import { grammarOfGraphicsRenderer } from './grammarOfGraphicsRenderer.js';
import { graphsNetworksRenderer } from './graphsNetworksRenderer.js';
import { hyperbolicGeometryRenderer } from './hyperbolicGeometryRenderer.js';
import { hypergraphRenderer } from './hypergraphRenderer.js';
import { logicLatticesRenderer } from './logicLatticesRenderer.js';
import { numbersRenderer } from './numbersRenderer.js';
import { ordersSetsRenderer } from './ordersSetsRenderer.js';
import { polytopesRenderer } from './polytopesRenderer.js';
import { ringsCategoriesRenderer } from './ringsCategoriesRenderer.js';
import { sequencesTextRenderer } from './sequencesTextRenderer.js';
import { spatialProbabilisticRenderer } from './spatialProbabilisticRenderer.js';
import { stochasticInfoRenderer } from './stochasticInfoRenderer.js';
import { temporalRenderer } from './temporalRenderer.js';
import { topologyManifoldsRenderer } from './topologyManifoldsRenderer.js';
import { treesForestsRenderer } from './treesForestsRenderer.js';
import { turingNeuralRenderer } from './turingNeuralRenderer.js';

for (const renderer of [
  hypergraphRenderer,
  numbersRenderer,
  ordersSetsRenderer,
  sequencesTextRenderer,
  temporalRenderer,
  dataCubesRenderer,
  grammarOfGraphicsRenderer,
  treesForestsRenderer,
  graphsNetworksRenderer,
  polytopesRenderer,
  geographiesRenderer,
  algebraGroupsRenderer,
  topologyManifoldsRenderer,
  analysisFieldsRenderer,
  automataComputeRenderer,
  ringsCategoriesRenderer,
  hyperbolicGeometryRenderer,
  combinatoricsMatroidsRenderer,
  turingNeuralRenderer,
  stochasticInfoRenderer,
  cellularFractalsRenderer,
  logicLatticesRenderer,
  gamesOptimizationRenderer,
  cryptoLatticesRenderer,
  spatialProbabilisticRenderer,
]) {
  // Always register so Vite HMR immediately replaces renderers in live browser tabs!
  registerStructureRenderer(renderer.structureId, renderer);
}

export {
  buildFallbackStructureModel,
  getStructureRenderer,
  hasStructureRenderer,
  listStructureRenderers,
  registerStructureRenderer,
};
