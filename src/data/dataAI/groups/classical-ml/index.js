import { LINEAR_LOGISTIC_TOPIC } from './linearLogisticGeometry.js';
import { DECISION_TREES_TOPIC } from './decisionTreesSplitting.js';
import { BAGGING_FORESTS_TOPIC } from './baggingRandomForests.js';
import { GBDT_TOPIC } from './gradientBoostedTrees.js';
import { BIAS_VARIANCE_TOPIC } from './biasVarianceRegularization.js';
import { PCA_UMAP_TOPIC } from './pcaUmapClustering.js';

export const GROUP_TOPICS = {
  'linear-logistic-geometry': LINEAR_LOGISTIC_TOPIC,
  'decision-trees-splitting': DECISION_TREES_TOPIC,
  'bagging-random-forests': BAGGING_FORESTS_TOPIC,
  'gradient-boosted-trees': GBDT_TOPIC,
  'bias-variance-regularization': BIAS_VARIANCE_TOPIC,
  'pca-umap-clustering': PCA_UMAP_TOPIC,
};

export default GROUP_TOPICS;
