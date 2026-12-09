import { SFT_FORMATTING_TOPIC } from './sftInstructionFormatting.js';
import { LORA_GEOMETRY_TOPIC } from './loraGeometry.js';
import { QLORA_NF4_TOPIC } from './qloraNf4.js';
import { RLHF_REWARD_TOPIC } from './rlhfRewardModels.js';
import { DPO_GRPO_TOPIC } from './dpoGrpoAlignment.js';
import { SYNTHETIC_DISTILLATION_TOPIC } from './syntheticDistillation.js';

export const GROUP_TOPICS = {
  'sft-instruction-formatting': SFT_FORMATTING_TOPIC,
  'lora-geometry': LORA_GEOMETRY_TOPIC,
  'qlora-nf4': QLORA_NF4_TOPIC,
  'rlhf-reward-models': RLHF_REWARD_TOPIC,
  'dpo-grpo-alignment': DPO_GRPO_TOPIC,
  'synthetic-distillation': SYNTHETIC_DISTILLATION_TOPIC,
};

export default GROUP_TOPICS;
