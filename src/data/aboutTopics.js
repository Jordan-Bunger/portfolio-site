import { NOTE_FREQUENCIES } from '../services/audioEngine.js';

/**
 * Orbital topic nodes for the interactive 3D About scene.
 * Coordinates use geographic-style (latDeg, lonDeg) pairs so the central
 * wireframe sphere can evolve seamlessly into a geographic globe + timeline.
 */
export const ABOUT_TOPICS = [
  {
    id: 'experience',
    number: '01',
    label: 'EXPERIENCE',
    eyebrow: '01 // EXPERIENCE',
    title: 'Data & AI Engineering Leadership',
    latDeg: 40.4406,
    lonDeg: -79.9959,
    primaryStopId: 'pittsburgh',
    stopIds: ['pittsburgh', 'bozeman'],
    hoverFreq: NOTE_FREQUENCIES.ABOUT_NODES[0],
    bullets: [
      {
        lead: 'Highmark Health:',
        html: 'Progressed across 9 roles&mdash;from Engineer to Consultant, Manager, and back to hands-on IC Data Engineer&mdash;building enterprise data pipelines and analytics products.',
      },
      {
        lead: 'Montana State University:',
        html: 'Statistical Consultant (experimental design &amp; clinical studies) and Graduate Teaching Assistant in Statistics &amp; Calculus.',
      },
      {
        lead: 'Core Focus:',
        html: 'Translating messy systems into reliable, production-grade data and AI infrastructure.',
      },
    ],
  },
  {
    id: 'stack',
    number: '02',
    label: 'DATA & AI STACK',
    eyebrow: '02 // DATA & AI STACK',
    title: 'Production Streaming & Cloud',
    latDeg: 47.6062,
    lonDeg: -122.3321,
    primaryStopId: 'seattle',
    stopIds: ['seattle', 'pittsburgh'],
    hoverFreq: NOTE_FREQUENCIES.ABOUT_NODES[1],
    bullets: [
      {
        lead: 'Streaming & Ingestion:',
        html: 'Confluent Cloud (Kafka), FastAPI, <code>confluent-kafka</code>, Pydantic schema validation.',
      },
      {
        lead: 'Cloud & Storage:',
        html: 'Google Cloud (Cloud Run, BigQuery, Firestore, IAM/keyless ADC), SQL, distributed ETL.',
      },
      {
        lead: 'Languages & Tooling:',
        html: 'Python, SQL, JavaScript/React, Docker, GitHub Actions CI/CD.',
      },
    ],
  },
  {
    id: 'creative-tech',
    number: '03',
    label: 'CREATIVE TECH',
    eyebrow: '03 // CREATIVE TECH',
    title: 'Graphics, Games & Nonlinear Tools',
    latDeg: 48.7519,
    lonDeg: -122.4787,
    primaryStopId: 'bellingham',
    stopIds: ['bellingham', 'bay-area'],
    hoverFreq: NOTE_FREQUENCIES.ABOUT_NODES[2],
    bullets: [
      {
        lead: 'Interactive PDF Games:',
        html: 'Built custom Python document engines (<code>ReportLab</code>, <code>PyMuPDF</code>, Acrobat JS) powering nonlinear, playable PDF experiences.',
      },
      {
        lead: '3D & Shaders:',
        html: 'Three.js interactive environments, WebGPU/WGSL shader experiments, and YAML-driven procedural 3D pipelines in Blender.',
      },
      {
        lead: 'Math & Visualization:',
        html: 'Custom React + SVG visualization tooling for combinatorial topology and T0 hypergraphs.',
      },
    ],
  },
  {
    id: 'coordinates',
    number: '04',
    label: 'COORDINATES',
    eyebrow: '04 // COORDINATES',
    title: "Journey & What's Next",
    latDeg: 52.52,
    lonDeg: 13.405,
    primaryStopId: 'berlin',
    stopIds: ['berlin', 'bay-area', 'seattle'],
    hoverFreq: NOTE_FREQUENCIES.ABOUT_NODES[3],
    bullets: [
      {
        lead: 'Path:',
        html: 'Bellingham, WA &rarr; Bozeman, MT &rarr; Berlin, DE (English Dept. internship) &rarr; Pittsburgh, PA.',
      },
      {
        lead: 'Next Chapter:',
        html: 'Targeting hands-on <strong>Data, AI, and Software Engineering</strong> roles in <strong>tech &amp; games</strong>.',
      },
      {
        lead: 'Locations:',
        html: 'Open to <strong>Remote</strong> or <strong>US Relocation</strong> (Priority: <strong>Seattle</strong>, <strong>Bay Area</strong>, <strong>Pittsburgh</strong>).',
      },
    ],
  },
];
