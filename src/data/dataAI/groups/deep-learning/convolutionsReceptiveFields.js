/**
 * Wave 2 · Group 8 · Topic 5: Convolutions & Receptive Fields
 * (`deep-learning/convolutions-receptive-fields`)
 * Pure-JS deterministic simulator for translation equivariance, receptive field (RF)
 * growth via stacked kernels & dilation, and Depthwise Separable ~8× FLOPs reduction.
 */

const CONV_TYPES = ['Dense MLP (No Weight Sharing)', 'Standard 2D Conv', 'Depthwise Separable Conv'];

export function simulateConvolutions(rawParams = {}, tier = 'basic') {
  const convType = Math.max(0, Math.min(2, Math.round(Number(rawParams.convType ?? 2))));
  const kernelSize = Math.max(3, Math.min(7, Math.round(Number(rawParams.kernelSize ?? 3))));
  const numLayers = Math.max(1, Math.min(6, Math.round(Number(rawParams.numLayers ?? 4))));
  const dilation = Math.max(1, Math.min(4, Math.round(Number(rawParams.dilation ?? 2))));

  const equivariant = convType >= 1;

  // Exact receptive field formula for L stacked convs with kernel k and dilation d: RF = 1 + L * (k - 1) * d
  const rfSize = convType === 0 ? 64 : 1 + numLayers * (kernelSize - 1) * dilation;

  // Parameters (in Millions) for C = 256 channels across L layers
  const C = 256;
  let paramsM;
  if (convType === 0) {
    paramsM = Number((42.5 + numLayers * 4.0).toFixed(2));
  } else if (convType === 1) {
    paramsM = Number(((numLayers * kernelSize * kernelSize * C * C) / 1e6).toFixed(2));
  } else {
    // Depthwise (k^2 * C) + Pointwise (C * C) -> ~8x smaller than Standard 3x3!
    paramsM = Number(((numLayers * (kernelSize * kernelSize * C + C * C)) / 1e6).toFixed(2));
  }

  const stdRefParamsM = Number(((numLayers * kernelSize * kernelSize * C * C) / 1e6).toFixed(2));
  const savingsX = convType === 2 ? Number((stdRefParamsM / Math.max(0.01, paramsM)).toFixed(1)) : 1.0;

  const statusLabel = !equivariant
    ? 'NO EQUIVARIANCE'
    : convType === 2 && rfSize >= 25 && paramsM <= 0.5
      ? 'EDGE OPTIMAL'
      : rfSize >= 15 && paramsM <= 3.5
        ? 'EFFICIENT CNN'
        : 'HEAVY/NARROW';

  const steps = [
    {
      index: 0,
      id: 'weight-share',
      label: equivariant
        ? `Slide Shared ${kernelSize}×${kernelSize} Kernel (Translation Equivariant)`
        : 'Dense Flatten: Destroys Spatial Locality (42M+ Params!)',
      codeLine: 1,
      archNodeId: 'kernel',
      soundEvent: equivariant ? 'scan' : 'spill',
      activeChannels: equivariant ? [0] : [0, 4],
      intensity: equivariant ? 0.68 : 0.94,
      durationMult: 0.9,
      visualPhase: 'kernel',
      detail: equivariant
        ? 'Sharing one small kernel across every (x, y) pixel makes features shift cleanly when objects move!'
        : 'Flattening a 64×64 image into a Dense MLP breaks translation equivariance and explodes weights.',
    },
    {
      index: 1,
      id: 'factorize-conv',
      label:
        convType === 2
          ? `Depthwise (${kernelSize}×${kernelSize}) + Pointwise (1×1) → ${savingsX}× Leaner!`
          : convType === 1
            ? `Standard Conv: k²·C_in·C_out = ${paramsM}M Params`
            : `Dense Weight Matrix: ${paramsM}M Params!`,
      codeLine: 2,
      archNodeId: 'factor',
      soundEvent: convType === 2 ? 'transform' : 'scan',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'factor',
      detail:
        convType === 2
          ? `Factorizing spatial & channel mixing slashed ${stdRefParamsM}M params down to ${paramsM}M (${savingsX}× fewer)!`
          : 'Joint spatial+channel convolutions multiply k² × C² at every single layer.',
    },
    {
      index: 2,
      id: 'dilate-stack',
      label: `Stack ${numLayers} Layers (Dilation d=${dilation}) → RF = ${rfSize}×${rfSize}`,
      codeLine: 3,
      archNodeId: 'rf',
      soundEvent: 'index',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'rf',
      detail: `Effective receptive field grows as 1 + L·(k−1)·d = ${rfSize}×${rfSize} pixels without losing resolution!`,
    },
    {
      index: 3,
      id: 'pyramid-out',
      label: `Feature Pyramid Context: ${rfSize}×${rfSize} @ ${paramsM}M Params`,
      codeLine: 4,
      archNodeId: 'pyramid',
      soundEvent: 'join',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'pyramid',
      detail: 'Multi-scale features capture fine edges in early layers and global object shapes in deep layers.',
    },
    {
      index: 4,
      id: 'emit-conv',
      label: `RF ${rfSize}×${rfSize} · ${paramsM}M Params (${statusLabel})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: equivariant && paramsM <= 3.5 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Arch: ${CONV_TYPES[convType]} · Savings: ${savingsX}× · Status: ${statusLabel}.`,
    },
  ];

  return {
    convType,
    convTypeName: CONV_TYPES[convType],
    kernelSize,
    numLayers,
    dilation,
    equivariant,
    rfSize,
    paramsM,
    savingsX,
    statusLabel,
    audioChannels: ['Shared Kernel', 'DW+PW Split', 'Dilation RF', 'Feature Pyr', 'Edge Budget'],
    metrics: [
      { id: 'equiv', label: 'Equivariant', value: equivariant ? 'YES' : 'NO!' },
      { id: 'rf', label: 'Recept Field', value: `${rfSize}×${rfSize}` },
      { id: 'params', label: 'Params', value: `${paramsM}M` },
      { id: 'save', label: 'Efficiency', value: `${savingsX}x` },
      { id: 'stat', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const CONVOLUTIONS_RF_TOPIC = {
  id: 'convolutions-receptive-fields',
  groupId: 'deep-learning',
  wave: 2,
  accent: '#c084fc',
  codeLang: 'python',
  fallbackTitle: 'Convolutions & Receptive Fields',
  fallbackSummary:
    'Watch a 3D receptive-field pyramid expand across stacked & dilated kernels while Depthwise Separable Convolutions slash parameters ~8× for edge vision.',
  params: [
    {
      id: 'convType',
      label: 'Layer Architecture',
      kind: 'enum',
      options: [
        { value: 0, label: 'Dense MLP (No Sharing!)' },
        { value: 1, label: 'Standard 2D Conv' },
        { value: 2, label: 'Depthwise Separable Conv' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'kernelSize',
      label: 'Kernel Size (k)',
      kind: 'range',
      min: 3,
      max: 7,
      step: 2,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 3, advanced: 5 },
    },
    {
      id: 'numLayers',
      label: 'Stacked Layers (L)',
      kind: 'range',
      min: 1,
      max: 6,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 4, advanced: 4 },
    },
    {
      id: 'dilation',
      label: 'Dilation Rate (d)',
      kind: 'range',
      min: 1,
      max: 4,
      step: 1,
      default: 2,
      tierDefaults: { basic: 2, intermediate: 1, advanced: 1 },
    },
  ],
  architecture: {
    title: 'Dilated Depthwise Separable Convolution & Receptive Field Pyramid',
    nodes: [
      { id: 'kernel', label: 'Weight-Shared Kernel', role: 'Translation equivariant spatial filter', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'factor', label: 'DW k×k + PW 1×1', role: 'Decouple spatial & channel mixing (~8×)', pos: [-1.3, 0.1, 0.45], accent: '#c084fc' },
      { id: 'rf', label: 'Dilated RF Pyramid', role: 'Grow RF = 1 + L·(k−1)·d cleanly', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'pyramid', label: 'Multi-Scale Maps', role: 'Edges → textures → global objects', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Edge Vision Gate', role: 'Wide context under tiny mobile budget', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['kernel', 'factor'],
      ['factor', 'rf'],
      ['rf', 'pyramid'],
      ['pyramid', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Convolutions enforce translation equivariance via weight sharing. Stacking small 3×3 kernels with dilation expands the Receptive Field rapidly, while Depthwise Separable factorizing cuts compute ~8×.',
      codeLines: [
        '# MobileNet / ConvNeXt Depthwise Separable Dilated Conv (PyTorch)',
        'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
        'pw = nn.Conv2d(256, 256, kernel_size=1)  # 1x1 channel mixing',
        'block = nn.Sequential(dw, nn.GELU(), pw)',
        '# RF grows as 1 + L*(k-1)*d while cutting params ~8.6x vs standard 3x3!',
        'out = block(img_feat)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does replacing a Standard 3×3 Convolution (256→256 channels) with a Depthwise Separable Convolution (Depthwise 3×3 + Pointwise 1×1) cut parameters & MACs by nearly 8–9×?',
        choices: [
          { id: 'factor', label: 'It separates spatial filtering (k²·C) from channel mixing (C_in·C_out), shrinking k²·C² down to k²·C + C²' },
          { id: 'drop', label: 'It permanently deletes 85% of the input image pixels before filtering' },
          { id: 'stride', label: 'Depthwise convolutions cannot use 3×3 kernels' },
        ],
        correctChoiceId: 'factor',
        successFeedback: 'Spot on! Decoupling spatial filtering (groups=C) from 1×1 channel mixing shrinks compute by ~1/k² + 1/C!',
        hintFeedback: 'Toggle between Standard 2D Conv and Depthwise Separable Conv and check Efficiency (8.6x)!',
      },
    },
    intermediate: {
      summary:
        'Flattening images into a Dense MLP explodes parameters past 58M and loses translation equivariance. Switch to weight-shared 2D Convolutions to slash weights under 3.5M.',
      codeLines: [
        '# Replace massive Dense MLP with weight-shared 3x3 Conv stack',
        'backbone = nn.Sequential(',
        '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
        ')  # 2.36M params vs 58.5M Dense MLP + translation equivariant!',
        'feat = backbone(x)',
        '# Effective Receptive Field = 9x9 (or 17x17 with dilation=2)',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Eliminate Dense Parameter Explosion: Dense MLP burns 58.5M params with NO equivariance! Achieve Equivariant = YES, RF >= 17×17, and Params <= 2.5M.',
        check: (params, sim) =>
          sim.equivariant && sim.rfSize >= 17 && sim.paramsM <= 2.5,
        successFeedback: 'Lean spatial backbone! Weight sharing + dilation achieved wide receptive field under 2.5M parameters.',
        hintFeedback: 'Select Standard 2D Conv or Depthwise Separable Conv, keep 4+ layers, and raise Dilation >= 2.',
      },
    },
    advanced: {
      summary:
        'Edge vision detectors need wide context (RF >= 25×25) inside a strict <= 0.5M parameter budget. Combine Depthwise Separable Convolutions with dilation d >= 2.',
      codeLines: [
        '# Edge Vision Backbone: Dilated Depthwise Separable Stack (< 0.5M params)',
        'def dw_sep(c, k=3, d=3):',
        '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
        '                         nn.Conv2d(c, c, 1), nn.GELU())',
        'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
        '# RF = 1 + 4*(2)*3 = 25x25 at just 0.27M params (8.6x leaner)!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Edge Vision Budget: Replace the heavy 6.55M Standard 5×5 Conv with Status = EDGE OPTIMAL (RF >= 25×25, Params <= 0.5M, Efficiency >= 8x)!',
        check: (params, sim) =>
          sim.convType === 2 &&
          sim.rfSize >= 25 &&
          sim.paramsM <= 0.5 &&
          sim.savingsX >= 8.0 &&
          sim.statusLabel === 'EDGE OPTIMAL',
        successFeedback: 'Edge vision perfection! Dilated Depthwise Separable Convs hit >= 25×25 RF in under 0.5M parameters.',
        hintFeedback: 'Select Depthwise Separable Conv, set Kernel k = 3, Stacked Layers = 4–6, and Dilation d >= 3.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `L = 4; k = 3; d = 3; C = 256`,
    runnableCode: `rf = 1 + L * (k - 1) * d
std_p = L * k * k * C * C
dw_p = L * (k * k * C + C * C)
print({'receptive_field': rf, 'std_params_M': round(std_p/1e6, 2), 'dw_sep_params_M': round(dw_p/1e6, 2), 'ratio_x': round(std_p/dw_p, 1)})`,
    expectedCheck: 'receptive_field',
  },
  simulate: simulateConvolutions,
};
