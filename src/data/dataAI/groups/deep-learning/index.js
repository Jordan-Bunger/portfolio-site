import { BACKPROP_AUTODIFF_TOPIC } from './backpropAutodiff.js';
import { ACTIVATIONS_INIT_TOPIC } from './activationsGradientsInit.js';
import { NORM_LAYERS_TOPIC } from './normBatchLayerRms.js';
import { RESIDUAL_HIGHWAYS_TOPIC } from './residualSkipHighways.js';
import { CONVOLUTIONS_RF_TOPIC } from './convolutionsReceptiveFields.js';
import { RECURRENT_SSM_TOPIC } from './recurrentSsmSequences.js';

export const GROUP_TOPICS = {
  'backprop-autodiff': BACKPROP_AUTODIFF_TOPIC,
  'activations-gradients-init': ACTIVATIONS_INIT_TOPIC,
  'norm-batch-layer-rms': NORM_LAYERS_TOPIC,
  'residual-skip-highways': RESIDUAL_HIGHWAYS_TOPIC,
  'convolutions-receptive-fields': CONVOLUTIONS_RF_TOPIC,
  'recurrent-ssm-sequences': RECURRENT_SSM_TOPIC,
};

export default GROUP_TOPICS;
