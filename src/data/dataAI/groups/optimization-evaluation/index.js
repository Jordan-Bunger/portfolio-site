import { GRADIENT_SCHEDULES_TOPIC } from './gradientDescentSchedules.js';
import { MOMENTUM_ADAM_TOPIC } from './momentumRmspropAdam.js';
import { LOSS_LANDSCAPES_TOPIC } from './lossLandscapesConditioning.js';
import { ROC_PR_TOPIC } from './rocPrThresholdTradeoffs.js';
import { CALIBRATION_TOPIC } from './calibrationBrierEce.js';
import { CV_LEAKAGE_TOPIC } from './crossValidationLeakage.js';

export const GROUP_TOPICS = {
  'gradient-descent-schedules': GRADIENT_SCHEDULES_TOPIC,
  'momentum-rmsprop-adam': MOMENTUM_ADAM_TOPIC,
  'loss-landscapes-conditioning': LOSS_LANDSCAPES_TOPIC,
  'roc-pr-threshold-tradeoffs': ROC_PR_TOPIC,
  'calibration-brier-ece': CALIBRATION_TOPIC,
  'cross-validation-leakage': CV_LEAKAGE_TOPIC,
};

export default GROUP_TOPICS;
