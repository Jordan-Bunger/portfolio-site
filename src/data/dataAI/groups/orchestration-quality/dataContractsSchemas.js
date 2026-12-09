/**
 * Wave 1 · Group 5 · Topic 4: Data Contracts & Schema Evolution
 * (`orchestration-quality/data-contracts-schemas`)
 * Pure-JS deterministic simulator for Avro/Protobuf schema compatibility modes
 * (NONE, BACKWARD, FULL_TRANSITIVE), breaking changes, and CI contract gates.
 */

const CHANGE_TYPES = [
  'Add Optional Field w/ Default',
  'Drop / Rename Required Column',
  'Mutate Type (INT → STRING)',
];
const COMPAT_MODES = ['NONE (Unchecked)', 'BACKWARD', 'FULL_TRANSITIVE'];

export function simulateDataContracts(rawParams = {}, tier = 'basic') {
  const changeType = Math.max(0, Math.min(2, Math.round(Number(rawParams.changeType ?? 0))));
  const compatMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.compatMode ?? 2))));
  const ciGateEnabled = Math.max(0, Math.min(1, Math.round(Number(rawParams.ciGateEnabled ?? 1))));
  const numConsumers = Math.max(2, Math.min(6, Math.round(Number(rawParams.numConsumers ?? 4))));

  const isBreakingChange = changeType !== 0;
  const registryCatches = isBreakingChange && compatMode >= 1;
  const blockedInCi = registryCatches && ciGateEnabled === 1;
  const consumersBroken = isBreakingChange && !blockedInCi ? numConsumers : 0;

  const backwardSafe = !isBreakingChange || blockedInCi;
  const forwardSafe = changeType === 0 && compatMode === 2;
  const contractStatus =
    consumersBroken > 0
      ? 'OUTAGE!'
      : blockedInCi
        ? 'BLOCKED IN CI'
        : 'COMPATIBLE';

  const steps = [
    {
      index: 0,
      id: 'propose-pr',
      label: `Producer PR: ${CHANGE_TYPES[changeType]}`,
      codeLine: 1,
      archNodeId: 'producer',
      soundEvent: isBreakingChange ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: isBreakingChange ? 0.85 : 0.65,
      durationMult: 0.9,
      visualPhase: 'propose',
      detail: isBreakingChange
        ? `Producer proposed a BREAKING schema mutation (${CHANGE_TYPES[changeType]}).`
        : 'Producer proposed an additive optional field with explicit default value.',
    },
    {
      index: 1,
      id: 'registry-check',
      label: `Schema Registry: ${COMPAT_MODES[compatMode]} Check`,
      codeLine: 2,
      archNodeId: 'registry',
      soundEvent: registryCatches ? 'transform' : isBreakingChange ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'registry',
      detail: registryCatches
        ? `Registry flagged INCOMPATIBLE change under ${COMPAT_MODES[compatMode]} rules!`
        : isBreakingChange
          ? 'WARNING: Compatibility = NONE allowed breaking schema registration without warning!'
          : `Validated safe evolution under ${COMPAT_MODES[compatMode]}.`,
    },
    {
      index: 2,
      id: 'ci-gate',
      label: blockedInCi
        ? 'CI Contract Gate REJECTED Breaking PR!'
        : ciGateEnabled
          ? 'CI Contract Gate PASSED'
          : 'No CI Gate (Merged Straight to Prod!)',
      codeLine: 3,
      archNodeId: 'ci-gate',
      soundEvent: blockedInCi ? 'index' : consumersBroken > 0 ? 'spill' : 'index',
      activeChannels: consumersBroken > 0 ? [1, 2, 4] : [1, 2],
      intensity: consumersBroken > 0 ? 0.94 : 0.8,
      durationMult: 1.0,
      visualPhase: 'gate',
      detail: blockedInCi
        ? 'Shift-left CI check blocked deployment before a single bad event reached Kafka or the warehouse!'
        : consumersBroken > 0
          ? 'Breaking schema deployed unchecked directly into production streams!'
          : 'Zero breaking violations detected; safe to deploy.',
    },
    {
      index: 3,
      id: 'consumer-impact',
      label:
        consumersBroken > 0
          ? `OUTAGE: ${consumersBroken}/${numConsumers} Downstream Pipelines Crashed!`
          : `All ${numConsumers} Downstream Consumers Safe (0 Crashes)`,
      codeLine: 4,
      archNodeId: 'consumers',
      soundEvent: consumersBroken > 0 ? 'spill' : 'join',
      activeChannels: consumersBroken > 0 ? [1, 2, 4] : [2, 3],
      intensity: consumersBroken > 0 ? 0.95 : 0.82,
      durationMult: 1.05,
      visualPhase: 'consumers',
      detail:
        consumersBroken > 0
          ? `Deserialization / SQL errors broke ${consumersBroken} downstream analytics & ML jobs!`
          : 'All downstream BI marts, streaming consumers, and ML feature jobs continue uninterrupted.',
    },
    {
      index: 4,
      id: 'emit-contract',
      label: `Contract Status: ${contractStatus}`,
      codeLine: 5,
      archNodeId: 'consumers',
      soundEvent: consumersBroken === 0 ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Broken Consumers: ${consumersBroken} · Backward Safe: ${backwardSafe} · Mode: ${COMPAT_MODES[compatMode]}.`,
    },
  ];

  return {
    changeType,
    changeName: CHANGE_TYPES[changeType],
    compatMode,
    compatName: COMPAT_MODES[compatMode],
    ciGateEnabled,
    numConsumers,
    isBreakingChange,
    registryCatches,
    blockedInCi,
    consumersBroken,
    backwardSafe,
    forwardSafe,
    contractStatus,
    audioChannels: ['Producer PR', 'Schema Reg', 'CI Gate', 'Consumers', 'Contract SLA'],
    metrics: [
      { id: 'change', label: 'Change', value: isBreakingChange ? 'BREAKING' : 'ADDITIVE' },
      { id: 'compat', label: 'Registry', value: COMPAT_MODES[compatMode].split(' ')[0] },
      { id: 'ci', label: 'CI Gate', value: blockedInCi ? 'BLOCKED' : ciGateEnabled ? 'PASSED' : 'OFF!' },
      { id: 'broken', label: 'Broken Jobs', value: String(consumersBroken) },
      { id: 'status', label: 'Outcome', value: contractStatus },
    ],
    steps,
  };
}

export const DATA_CONTRACTS_TOPIC = {
  id: 'data-contracts-schemas',
  groupId: 'orchestration-quality',
  wave: 1,
  accent: '#34d399',
  codeLang: 'python',
  fallbackTitle: 'Data Contracts & Schema Evolution',
  fallbackSummary:
    'Send schema mutations through a 3D Compatibility Lattice & CI Contract Gate to see why BACKWARD/FULL_TRANSITIVE registries block breaking column drops before they shatter downstream pipelines.',
  params: [
    {
      id: 'changeType',
      label: 'Schema Mutation',
      kind: 'enum',
      options: [
        { value: 0, label: 'Add Optional + Default (Safe)' },
        { value: 1, label: 'Drop / Rename Required Col' },
        { value: 2, label: 'Change Type INT → STRING' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 1, advanced: 2 },
    },
    {
      id: 'compatMode',
      label: 'Registry Mode',
      kind: 'enum',
      options: [
        { value: 0, label: 'NONE (Unchecked)' },
        { value: 1, label: 'BACKWARD' },
        { value: 2, label: 'FULL_TRANSITIVE' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'ciGateEnabled',
      label: 'CI Contract Gate',
      kind: 'enum',
      options: [
        { value: 0, label: 'Disabled (Deploy Blind)' },
        { value: 1, label: 'Enabled (Fail PR Build)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'numConsumers',
      label: 'Downstream Jobs',
      kind: 'range',
      min: 2,
      max: 6,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 5, advanced: 6 },
    },
  ],
  architecture: {
    title: 'Shift-Left Data Contract Registry & CI Compatibility Gate',
    nodes: [
      { id: 'producer', label: 'Upstream Service PR', role: 'Owns versioned Protobuf/Avro contract', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'registry', label: 'Schema Registry', role: 'Enforce BACKWARD / FULL_TRANSITIVE', pos: [-1.1, 0.1, 0.45], accent: '#a78bfa' },
      { id: 'ci-gate', label: 'CI Breaking-Change Gate', role: 'Reject incompatible PRs before merge', pos: [0.5, -0.2, 0], accent: '#fbbf24' },
      { id: 'consumers', label: 'Downstream Consumers', role: 'BI marts, streaming & ML features safe', pos: [2.5, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['producer', 'registry'],
      ['registry', 'ci-gate'],
      ['ci-gate', 'consumers'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'A Data Contract is a versioned schema + SLA agreement enforced at the producer boundary. Adding an optional column with a default value is backward & forward compatible; dropping or retyping a column breaks consumers.',
      codeLines: [
        '# Avro / Protobuf FULL_TRANSITIVE safe additive schema evolution',
        'schema_v2 = {',
        '  "type": "record", "name": "OrderEvent",',
        '  "fields": [',
        '    {"name": "order_id", "type": "string"},',
        '    {"name": "coupon_code", "type": ["null", "string"], "default": None}',
        '  ]}',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Under FULL_TRANSITIVE compatibility, which schema change can you ship safely without coordinating simultaneous deploys across all producers and consumers?',
        choices: [
          { id: 'optional', label: 'Adding a new optional field with an explicit default value' },
          { id: 'retype', label: 'Changing amount_cents from INT to STRING in place' },
          { id: 'drop', label: 'Renaming customer_id to cust_id immediately' },
        ],
        correctChoiceId: 'optional',
        successFeedback: 'Spot on! Optional fields with defaults let old readers ignore new fields AND new readers supply defaults for old historical events.',
        hintFeedback: 'Test each Schema Mutation under FULL_TRANSITIVE and watch CI Gate and Outcome!',
      },
    },
    intermediate: {
      summary:
        'Without a CI gate connected to the Schema Registry, upstream engineers accidentally rename columns in microservice PRs—breaking 5 downstream warehouse & ML jobs overnight.',
      codeLines: [
        '# GitHub Actions CI step validating producer schema against Registry',
        'resp = requests.post(',
        '    f"{REGISTRY_URL}/compatibility/subjects/orders-value/versions/latest",',
        '    json={"schema": json.dumps(proposed_schema)},',
        ')',
        'assert resp.json()["is_compatible"] is True, "Breaking Data Contract!"',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop the Overnight Outage: A breaking column drop crashed all 5 Downstream Jobs! Configure Registry + CI Gate so the breaking change is BLOCKED IN CI with 0 Broken Jobs.',
        check: (params, sim) =>
          sim.changeType === 1 &&
          sim.numConsumers >= 5 &&
          sim.blockedInCi &&
          sim.consumersBroken === 0,
        successFeedback: 'Shift-left defense working! The CI Contract Gate rejected the breaking column drop before it ever merged.',
        hintFeedback: 'Keep Drop / Rename Required Col & 5+ Consumers; set Registry Mode to BACKWARD or FULL_TRANSITIVE and enable CI Contract Gate.',
      },
    },
    advanced: {
      summary:
        'FULL_TRANSITIVE guarantees compatibility across EVERY historical version (not just v_N vs v_{N-1}), enabling safe multi-month Kafka/Iceberg replays alongside zero-downtime rolling upgrades.',
      codeLines: [
        '# Enforce FULL_TRANSITIVE across all historical versions + CI block',
        'requests.put(f"{REGISTRY_URL}/config/orders-value",',
        '             json={"compatibility": "FULL_TRANSITIVE"})',
        '# To change INT -> STRING safely: Expand-Contract!',
        '# 1) Add optional amount_str (default=None) 2) Backfill & migrate readers',
        '# 3) Deprecate old INT field only after 0 active consumers remain',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Contract Governance: An INT → STRING mutation threatens 6 Downstream Jobs! Enforce FULL_TRANSITIVE + CI Contract Gate so Outcome = BLOCKED IN CI and Broken Jobs = 0.',
        check: (params, sim) =>
          sim.changeType === 2 &&
          sim.numConsumers === 6 &&
          sim.compatMode === 2 &&
          sim.blockedInCi &&
          sim.consumersBroken === 0,
        successFeedback: 'Enterprise-grade contract governance! FULL_TRANSITIVE + CI Gate caught the type mutation cleanly with 0 downstream outages.',
        hintFeedback: 'Keep INT → STRING & 6 Consumers; select FULL_TRANSITIVE and enable CI Contract Gate.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `v1 = {'order_id': 'str', 'amount': 'int'}; v2 = {'order_id': 'str', 'amount': 'str'}`,
    runnableCode: `breaking = [k for k, t in v1.items() if k not in v2 or v2[k] != t]
print({'breaking_fields': breaking, 'ci_pass': len(breaking) == 0})`,
    expectedCheck: 'ci_pass',
  },
  simulate: simulateDataContracts,
};
