import * as THREE from 'three';
import gsap from 'gsap';
import { BackButton } from '../ui/BackButton.js';
import { AboutHUD } from '../ui/AboutHUD.js';
import { ABOUT_TOPICS } from '../data/aboutTopics.js';
import { WORLD_GEOJSON, extractGeoJsonLineSegments } from '../data/worldGeoJson.js';
import {
  ABOUT_CITY_PINS,
  ABOUT_JOURNEY_DATA,
  ABOUT_JOURNEY_STOPS,
  ABOUT_TRIP_ARCS,
  ABOUT_VISITED_PLACES,
  GLOBE_RADIUS,
  computeGlobeFocusOrientation,
  getIncomingLegForStopIndex,
  getPrimaryStopIndexForTopicId,
  getStopIndexById,
  getStopSurfacePosition,
} from '../data/aboutJourney.js';
import {
  NORTH_AMERICA_REGIONS_GEOJSON,
  getNorthAmericaCoverageStats,
  triangulateRegionOnSphere,
} from '../data/northAmericaRegionsGeoJson.js';
import { latLonTo3D } from '../math/structures/geographiesPlugin.js';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { achievements } from '../services/achievements.js';
import { a11yService } from '../services/a11yService.js';
import { subscribeLocale, t } from '../services/i18n.js';

const SPHERE_RADIUS = GLOBE_RADIUS;
const IDLE_SPIN_SPEED = 0.16;
const HOVER_SPIN_SPEED = 0.025;
const AUTOPLAY_INTERVAL_SEC = 4.6;

/**
 * Curated per-aesthetic 3D globe palettes so the GeoJSON globe, borders, arcs,
 * pins, and sub-bloom 3D labels read crisply across all 8 aesthetics.
 */
const GLOBE_AESTHETIC_PALETTES = {
  midnight: {
    ocean: 0x071022,
    oceanOpacity: 0.88,
    graticule: 0x263859,
    graticuleOpacity: 0.34,
    country: 0xec4899,
    countryOpacity: 0.78,
    state: 0x9d4edd,
    stateOpacity: 0.36,
    equator: 0xf472b6,
    equatorOpacity: 0.24,
    chapterArc: 0xf472b6,
    chapterArcActive: 0xfbcfe8,
    hubArc: 0x38bdf8,
    hubArcActive: 0x7dd3fc,
    chapterPin: 0xec4899,
    hubPin: 0x38bdf8,
    pulse: 0xfbbf24,
    spriteBg: 'rgba(6, 10, 22, 0.82)',
    spriteBorder: 'rgba(244, 114, 182, 0.52)',
    spriteBorderHub: 'rgba(56, 189, 248, 0.56)',
    spriteText: '#dce6f2',
    spriteNum: '#e879a9',
    spriteNumHub: '#67c8f5',
    spriteTint: [0.76, 0.77, 0.79], // Strictly < 0.80 luminance (sub-bloom)
  },
  'neon-mesh': {
    ocean: 0x020612,
    oceanOpacity: 0.84,
    graticule: 0x164e63,
    graticuleOpacity: 0.38,
    country: 0x00f5ff,
    countryOpacity: 0.85,
    state: 0xff1f7a,
    stateOpacity: 0.44,
    equator: 0x00f5ff,
    equatorOpacity: 0.28,
    chapterArc: 0xff1f7a,
    chapterArcActive: 0xff8dc7,
    hubArc: 0x00f5ff,
    hubArcActive: 0xa5f3fc,
    chapterPin: 0xff1f7a,
    hubPin: 0x00f5ff,
    pulse: 0xffbe0b,
    spriteBg: 'rgba(2, 6, 16, 0.88)',
    spriteBorder: 'rgba(0, 245, 255, 0.62)',
    spriteBorderHub: 'rgba(255, 31, 122, 0.64)',
    spriteText: '#d9f6fb',
    spriteNum: '#5ce1e6',
    spriteNumHub: '#f472b6',
    spriteTint: [0.74, 0.77, 0.78],
  },
  'atelier-light': {
    ocean: 0xeae4d7,
    oceanOpacity: 0.94,
    graticule: 0x94a3b8,
    graticuleOpacity: 0.42,
    country: 0x1e293b,
    countryOpacity: 0.88,
    state: 0x64748b,
    stateOpacity: 0.52,
    equator: 0x0284c7,
    equatorOpacity: 0.32,
    chapterArc: 0xbe123c,
    chapterArcActive: 0x9f1239,
    hubArc: 0x0284c7,
    hubArcActive: 0x0369a1,
    chapterPin: 0xe11d48,
    hubPin: 0x0284c7,
    pulse: 0xd97706,
    spriteBg: 'rgba(252, 250, 245, 0.94)',
    spriteBorder: 'rgba(15, 23, 42, 0.32)',
    spriteBorderHub: 'rgba(2, 132, 199, 0.45)',
    spriteText: '#0f172a',
    spriteNum: '#be123c',
    spriteNumHub: '#0369a1',
    spriteTint: [0.96, 0.96, 0.96],
  },
  'monochrome-noir': {
    ocean: 0x0c0d10,
    oceanOpacity: 0.9,
    graticule: 0x3f3f46,
    graticuleOpacity: 0.36,
    country: 0xe4e4e7,
    countryOpacity: 0.82,
    state: 0x71717a,
    stateOpacity: 0.42,
    equator: 0xa1a1aa,
    equatorOpacity: 0.25,
    chapterArc: 0xf4f4f5,
    chapterArcActive: 0xffffff,
    hubArc: 0xa1a1aa,
    hubArcActive: 0xe4e4e7,
    chapterPin: 0xf4f4f5,
    hubPin: 0xa1a1aa,
    pulse: 0xffffff,
    spriteBg: 'rgba(10, 11, 14, 0.86)',
    spriteBorder: 'rgba(228, 228, 231, 0.48)',
    spriteBorderHub: 'rgba(161, 161, 170, 0.5)',
    spriteText: '#e4e4e7',
    spriteNum: '#d4d4d8',
    spriteNumHub: '#a1a1aa',
    spriteTint: [0.76, 0.76, 0.76],
  },
  synthwave: {
    ocean: 0x110728,
    oceanOpacity: 0.88,
    graticule: 0x4c1d95,
    graticuleOpacity: 0.4,
    country: 0xff2e97,
    countryOpacity: 0.86,
    state: 0x00f0ff,
    stateOpacity: 0.42,
    equator: 0x00f0ff,
    equatorOpacity: 0.28,
    chapterArc: 0xff2e97,
    chapterArcActive: 0xfbcfe8,
    hubArc: 0x00f0ff,
    hubArcActive: 0xa5f3fc,
    chapterPin: 0xff2e97,
    hubPin: 0x00f0ff,
    pulse: 0xff9e00,
    spriteBg: 'rgba(15, 6, 36, 0.86)',
    spriteBorder: 'rgba(255, 46, 151, 0.58)',
    spriteBorderHub: 'rgba(0, 240, 255, 0.58)',
    spriteText: '#f1e4ff',
    spriteNum: '#ff6ab5',
    spriteNumHub: '#5beeff',
    spriteTint: [0.75, 0.75, 0.78],
  },
  blueprint: {
    ocean: 0x0b2a4a,
    oceanOpacity: 0.92,
    graticule: 0x3b76ad,
    graticuleOpacity: 0.42,
    country: 0xeaf6ff,
    countryOpacity: 0.9,
    state: 0x93c5fd,
    stateOpacity: 0.52,
    equator: 0x7dd3fc,
    equatorOpacity: 0.34,
    chapterArc: 0xffffff,
    chapterArcActive: 0xeaf6ff,
    hubArc: 0x7dd3fc,
    hubArcActive: 0xdbeafe,
    chapterPin: 0xeaf6ff,
    hubPin: 0x38bdf8,
    pulse: 0xfde68a,
    spriteBg: 'rgba(9, 34, 62, 0.9)',
    spriteBorder: 'rgba(234, 246, 255, 0.62)',
    spriteBorderHub: 'rgba(125, 211, 252, 0.62)',
    spriteText: '#eaf6ff',
    spriteNum: '#93c5fd',
    spriteNumHub: '#7dd3fc',
    spriteTint: [0.78, 0.79, 0.8],
  },
  bioluminescent: {
    ocean: 0x03141c,
    oceanOpacity: 0.88,
    graticule: 0x115e59,
    graticuleOpacity: 0.38,
    country: 0x00f5a0,
    countryOpacity: 0.82,
    state: 0x00d9f5,
    stateOpacity: 0.4,
    equator: 0x2dd4bf,
    equatorOpacity: 0.25,
    chapterArc: 0x00f5a0,
    chapterArcActive: 0xa7f3d0,
    hubArc: 0x00d9f5,
    hubArcActive: 0xa5f3fc,
    chapterPin: 0x00f5a0,
    hubPin: 0x00d9f5,
    pulse: 0xfde047,
    spriteBg: 'rgba(2, 16, 22, 0.86)',
    spriteBorder: 'rgba(0, 245, 160, 0.54)',
    spriteBorderHub: 'rgba(0, 217, 245, 0.56)',
    spriteText: '#d6faf0',
    spriteNum: '#34d399',
    spriteNumHub: '#38bdf8',
    spriteTint: [0.74, 0.78, 0.77],
  },
  risograph: {
    ocean: 0xf1ece0,
    oceanOpacity: 0.96,
    graticule: 0xa8a293,
    graticuleOpacity: 0.46,
    country: 0x1d3557,
    countryOpacity: 0.92,
    state: 0x457b9d,
    stateOpacity: 0.58,
    equator: 0xe63946,
    equatorOpacity: 0.35,
    chapterArc: 0xe63946,
    chapterArcActive: 0xb91c1c,
    hubArc: 0x1d3557,
    hubArcActive: 0x0f172a,
    chapterPin: 0xe63946,
    hubPin: 0x1d3557,
    pulse: 0xd97706,
    spriteBg: 'rgba(248, 244, 234, 0.96)',
    spriteBorder: 'rgba(29, 53, 87, 0.65)',
    spriteBorderHub: 'rgba(230, 57, 70, 0.65)',
    spriteText: '#1d3557',
    spriteNum: '#e63946',
    spriteNumHub: '#1d3557',
    spriteTint: [0.96, 0.96, 0.96],
  },
};

// Stagger pin stems and label offsets slightly for Pacific NW neighbors (Bellingham & Seattle)
const PIN_LAYOUT_TUNING = {
  bellingham: { stemHeight: 0.22, labelTangentLat: 0.14, labelTangentLon: -0.14 },
  bozeman: { stemHeight: 0.17, labelTangentLat: 0.1, labelTangentLon: 0.08 },
  berlin: { stemHeight: 0.18, labelTangentLat: 0.11, labelTangentLon: 0.04 },
  pittsburgh: { stemHeight: 0.19, labelTangentLat: -0.06, labelTangentLon: 0.1 },
  seattle: { stemHeight: 0.13, labelTangentLat: -0.1, labelTangentLon: -0.16 },
  'bay-area': { stemHeight: 0.16, labelTangentLat: -0.12, labelTangentLon: -0.12 },
};

function getCurrentAestheticId() {
  if (typeof document === 'undefined') return 'midnight';
  const id = document.documentElement?.dataset?.aesthetic;
  return id && GLOBE_AESTHETIC_PALETTES[id] ? id : 'midnight';
}

function drawStopSpriteCanvas(canvas, stop, palette, { active = false, hovered = false } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const isHub = stop.kind === 'hub';
  const padX = 14;
  const padY = 12;
  const rw = w - padX * 2;
  const rh = h - padY * 2;
  const radius = rh / 2;

  ctx.save();
  // Pill background
  ctx.beginPath();
  ctx.roundRect(padX, padY, rw, rh, radius);
  ctx.fillStyle = palette.spriteBg;
  ctx.fill();

  ctx.lineWidth = active ? 5 : hovered ? 4 : 2.5;
  ctx.strokeStyle = isHub ? palette.spriteBorderHub : palette.spriteBorder;
  ctx.stroke();

  // Status dot
  const dotX = padX + 26;
  const dotY = h / 2;
  ctx.beginPath();
  ctx.arc(dotX, dotY, active ? 7.5 : 6, 0, Math.PI * 2);
  ctx.fillStyle = isHub ? palette.spriteNumHub : palette.spriteNum;
  ctx.fill();

  // Index number
  ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = isHub ? palette.spriteNumHub : palette.spriteNum;
  ctx.fillText(stop.number, dotX + 16, dotY + 1);

  // Stop city label
  ctx.font = active
    ? '800 28px system-ui, -apple-system, Segoe UI, sans-serif'
    : '700 26px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = palette.spriteText;
  ctx.fillText(stop.shortLabel, dotX + 58, dotY + 1, rw - 92);
  ctx.restore();
}

export class AboutScene {
  constructor(width, height) {
    this.sceneName = 'About';
    this.parentScene = null;
    this.onStateSnapshot = null;

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 5.3;
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0, this.defaultCameraZ);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.72);
    this.scene.add(ambientLight);

    const keyLight = new THREE.PointLight(0xf9a8d4, 1.45, 28);
    keyLight.position.set(4.5, 4.5, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x818cf8, 0.65);
    rimLight.position.set(-4, -2, -4);
    this.scene.add(rimLight);

    // Hierarchy: globeRig handles viewport framing; globeSpinGroup handles quaternion globe orientation
    this.globeRig = new THREE.Group();
    this.scene.add(this.globeRig);

    this.globeSpinGroup = new THREE.Group();
    this.globeRig.add(this.globeSpinGroup);

    this.pinNodes = [];
    this.pinHitTargets = [];
    this.visitedPinNodes = [];
    this.visitedHitTargets = [];
    this.tripArcEntries = [];
    this.choroplethEntries = [];
    this.choroplethHitTargets = [];
    this.journeyArcs = [];
    this._disposables = [];

    // P11.3 layer filter state
    this.pinFilter = 'all'; // 'all' | 'lived' | 'visited' | 'hub'
    this.showChoropleth = true;
    this.showTripArcs = false;
    this.selectedVisitedId = null;
    this.selectedRegionId = null;

    this._aestheticId = getCurrentAestheticId();

    this._buildAmbientStars();
    this._buildGeoJsonGlobe();
    this._buildNorthAmericaChoropleth();
    this._buildJourneyArcs();
    this._buildGeographicPins();
    this._buildVisitedPinsAndTripArcs();

    this.backButton = new BackButton(this.scene, {
      position: new THREE.Vector3(0, -2.9, 0),
      labelOffsetY: -0.52,
    });
    this.backButton.group.visible = false;
    this.backButton.hide();

    this.hud = new AboutHUD(ABOUT_TOPICS, ABOUT_JOURNEY_STOPS, ABOUT_JOURNEY_DATA, {
      onClose: () => this.clearSelection(),
      onPrevStop: () => this.cycleStop(-1),
      onNextStop: () => this.cycleStop(1),
      onSelectStop: (index) => this.selectStop(index),
      onSelectTopic: (topicIndex) => this.selectTopic(topicIndex),
      onToggleAutoplay: () => this.toggleAutoplay(),
      onTimelineToggle: () => this.updateResponsiveFraming(true),
      onSetLayerFilter: (filter) => this.setLayerFilter(filter),
      onToggleChoropleth: () => this.toggleChoropleth(),
      onToggleTripArcs: () => this.toggleTripArcs(),
      onSelectVisited: (id) => this.selectVisitedPlace(id),
    });

    // Interaction, slerp & autoplay state
    this.isSceneActive = false;
    this._isTransitioning = false;
    this.selectedStopIndex = -1;
    this.selectedTopicIndex = 0;
    this.hoveredPinIndex = -1;
    this.isAutoplaying = false;
    this._autoplayTimer = 0;
    this._pendingStopId = null;

    // Initial globe orientation showing North America & Atlantic slightly tilted
    const initialOri = computeGlobeFocusOrientation(42, -96, {
      targetAzimuth: -0.08,
      targetElevation: 0.04,
    });
    this._idleYaw = initialOri.yaw;
    this._idlePitch = initialOri.pitch;
    this._spinSpeed = IDLE_SPIN_SPEED;
    this._tmpEuler = new THREE.Euler(this._idlePitch, this._idleYaw, 0, 'XYZ');
    this.globeSpinGroup.quaternion.setFromEuler(this._tmpEuler);

    // Quaternion slerp state
    this._slerpActive = false;
    this._slerpStartQuat = new THREE.Quaternion();
    this._slerpTargetQuat = new THREE.Quaternion();
    this._slerpState = { t: 1 };

    // Scratch vectors
    this._sphereWorldPos = new THREE.Vector3();
    this._pinWorldPos = new THREE.Vector3();
    this._radialDir = new THREE.Vector3();
    this._toCamDir = new THREE.Vector3();
    this._tmpColor = new THREE.Color();
    this._baseColorA = new THREE.Color();
    this._baseColorB = new THREE.Color();

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._unsubLocale = subscribeLocale(() => this._refreshSpritesForThemeOrLocale());
    this._unsubA11y = a11yService.subscribe((state) => {
      if (state.reducedMotion && this.isAutoplaying) {
        this.stopAutoplay();
      }
    });

    // Observe aesthetic changes on <html data-aesthetic="..."> so custom globe layers stay in sync
    this._aestheticObserver = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      this._aestheticObserver = new MutationObserver(() => {
        const next = getCurrentAestheticId();
        if (next !== this._aestheticId) {
          this._aestheticId = next;
          this._applyGlobeAestheticPalette();
        }
      });
      this._aestheticObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-aesthetic'],
      });
    }

    this._applyGlobeAestheticPalette();
  }

  _trackDisposable(resource) {
    if (resource && typeof resource.dispose === 'function') {
      this._disposables.push(resource);
    }
    return resource;
  }

  _getPalette() {
    return GLOBE_AESTHETIC_PALETTES[this._aestheticId] || GLOBE_AESTHETIC_PALETTES.midnight;
  }

  _buildAmbientStars() {
    const count = 110;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = -2.8 - Math.random() * 8.5;
    }

    const starGeo = this._trackDisposable(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const starMat = this._trackDisposable(
      new THREE.PointsMaterial({
        color: 0x6b4b7a,
        size: 0.042,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );

    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  _buildGeoJsonGlobe() {
    // 1. Translucent ocean core volume (provides strong front/back hemisphere occlusion)
    const coreGeo = this._trackDisposable(new THREE.SphereGeometry(SPHERE_RADIUS * 0.986, 48, 36));
    this.oceanMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x071022,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.innerCore = new THREE.Mesh(coreGeo, this.oceanMat);
    this.innerCore.userData.isAestheticDecor = true;
    this.globeSpinGroup.add(this.innerCore);

    // 2. Fine Lat/Lon Graticule (single LineSegments draw call)
    const gratPts = [];
    const gratRadius = SPHERE_RADIUS * 1.001;
    // Parallels (-60..60 every 30°)
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let lon = -180; lon < 180; lon += 10) {
        const a = latLonTo3D(lat, lon, { radius: gratRadius, projection: 'globe' });
        const b = latLonTo3D(lat, lon + 10, { radius: gratRadius, projection: 'globe' });
        gratPts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
    // Meridians (-180..150 every 30°)
    for (let lon = -180; lon < 180; lon += 30) {
      for (let lat = -80; lat < 80; lat += 10) {
        const a = latLonTo3D(lat, lon, { radius: gratRadius, projection: 'globe' });
        const b = latLonTo3D(lat + 10, lon, { radius: gratRadius, projection: 'globe' });
        gratPts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
    const gratGeo = this._trackDisposable(new THREE.BufferGeometry());
    gratGeo.setAttribute('position', new THREE.Float32BufferAttribute(gratPts, 3));
    this.graticuleMat = this._trackDisposable(
      new THREE.LineBasicMaterial({
        color: 0x263859,
        transparent: true,
        opacity: 0.34,
      })
    );
    this.graticuleLines = new THREE.LineSegments(gratGeo, this.graticuleMat);
    this.graticuleLines.raycast = () => {};
    this.graticuleLines.userData.isAestheticDecor = true;
    this.globeSpinGroup.add(this.graticuleLines);

    // 3. Embedded GeoJSON US States & Canadian Provinces (1 LineSegments draw call)
    const stateSegs = extractGeoJsonLineSegments(WORLD_GEOJSON, {
      radius: SPHERE_RADIUS * 1.003,
      layer: 'state',
    });
    const stateGeo = this._trackDisposable(new THREE.BufferGeometry());
    stateGeo.setAttribute('position', new THREE.Float32BufferAttribute(stateSegs, 3));
    this.stateBorderMat = this._trackDisposable(
      new THREE.LineBasicMaterial({
        color: 0x9d4edd,
        transparent: true,
        opacity: 0.36,
      })
    );
    this.stateBorderLines = new THREE.LineSegments(stateGeo, this.stateBorderMat);
    this.stateBorderLines.raycast = () => {};
    this.stateBorderLines.userData.isAestheticDecor = true;
    this.globeSpinGroup.add(this.stateBorderLines);

    // 4. Embedded GeoJSON World Country Outlines (1 LineSegments draw call)
    const countrySegs = extractGeoJsonLineSegments(WORLD_GEOJSON, {
      radius: SPHERE_RADIUS * 1.006,
      layer: 'country',
    });
    const countryGeo = this._trackDisposable(new THREE.BufferGeometry());
    countryGeo.setAttribute('position', new THREE.Float32BufferAttribute(countrySegs, 3));
    this.countryBorderMat = this._trackDisposable(
      new THREE.LineBasicMaterial({
        color: 0xec4899,
        transparent: true,
        opacity: 0.78,
      })
    );
    this.countryBorderLines = new THREE.LineSegments(countryGeo, this.countryBorderMat);
    this.countryBorderLines.raycast = () => {};
    this.countryBorderLines.userData.isAestheticDecor = true;
    this.globeSpinGroup.add(this.countryBorderLines);

    // 5. Subtle equatorial halo track
    const equatorGeo = this._trackDisposable(
      new THREE.TorusGeometry(SPHERE_RADIUS + 0.018, 0.005, 8, 96)
    );
    this.equatorMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: 0.24,
      })
    );
    this.equatorRing = new THREE.Mesh(equatorGeo, this.equatorMat);
    this.equatorRing.rotation.x = Math.PI / 2;
    this.equatorRing.userData.isAestheticDecor = true;
    this.globeSpinGroup.add(this.equatorRing);
  }

  _buildJourneyArcs() {
    const pulseGeo = this._trackDisposable(new THREE.SphereGeometry(0.032, 10, 8));
    this.pulseMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
      })
    );

    ABOUT_JOURNEY_DATA.legs.forEach((leg, idx) => {
      const pts = leg.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const geo = this._trackDisposable(new THREE.BufferGeometry().setFromPoints(pts));
      const isHub = leg.kind === 'hub';

      const mat = this._trackDisposable(
        isHub
          ? new THREE.LineDashedMaterial({
              color: 0x38bdf8,
              dashSize: 0.075,
              gapSize: 0.045,
              transparent: true,
              opacity: 0.62,
            })
          : new THREE.LineBasicMaterial({
              color: 0xf472b6,
              transparent: true,
              opacity: 0.72,
            })
      );

      const line = new THREE.Line(geo, mat);
      if (isHub) line.computeLineDistances();
      line.raycast = () => {};
      line.userData.isAestheticDecor = true;
      this.globeSpinGroup.add(line);

      const pulseMesh = new THREE.Mesh(pulseGeo, this.pulseMat);
      pulseMesh.raycast = () => {};
      pulseMesh.userData.isAestheticDecor = true;
      pulseMesh.position.copy(pts[0]);
      this.globeSpinGroup.add(pulseMesh);

      this.journeyArcs.push({
        leg,
        index: idx,
        isHub,
        pts,
        line,
        mat,
        pulseMesh,
        phase: idx * 0.21,
      });
    });
  }

  _buildNorthAmericaChoropleth() {
    this.choroplethGroup = new THREE.Group();
    this.globeSpinGroup.add(this.choroplethGroup);

    for (const feat of NORTH_AMERICA_REGIONS_GEOJSON.features) {
      const ring = feat.geometry?.coordinates?.[0];
      if (!ring) continue;
      const verts = triangulateRegionOnSphere(ring, SPHERE_RADIUS * 1.0045);
      if (verts.length === 0) continue;

      const geo = this._trackDisposable(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      geo.computeVertexNormals();

      const status = feat.properties.status;
      const baseColor =
        status === 'lived' ? 0xec4899 : status === 'visited' ? 0x10b981 : 0x475569;
      const baseOpacity = status === 'lived' ? 0.44 : status === 'visited' ? 0.34 : 0.1;

      const mat = this._trackDisposable(
        new THREE.MeshBasicMaterial({
          color: baseColor,
          transparent: true,
          opacity: baseOpacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = {
        regionProps: feat.properties,
        isAestheticDecor: true,
      };
      this.choroplethGroup.add(mesh);
      this.choroplethHitTargets.push(mesh);
      this.choroplethEntries.push({
        props: feat.properties,
        mesh,
        mat,
      });
    }
  }

  _buildVisitedPinsAndTripArcs() {
    this.visitedPinsGroup = new THREE.Group();
    this.globeSpinGroup.add(this.visitedPinsGroup);

    this.tripArcsGroup = new THREE.Group();
    this.tripArcsGroup.visible = this.showTripArcs;
    this.globeSpinGroup.add(this.tripArcsGroup);

    const ringGeo = this._trackDisposable(new THREE.TorusGeometry(0.056, 0.015, 8, 24));
    const coreGeo = this._trackDisposable(new THREE.SphereGeometry(0.032, 10, 8));
    const hitGeo = this._trackDisposable(new THREE.SphereGeometry(0.17, 10, 8));
    const hitMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );

    const palette = this._getPalette();

    ABOUT_VISITED_PLACES.forEach((place, idx) => {
      const surfaceArr = getStopSurfacePosition(place, SPHERE_RADIUS);
      const surfacePos = new THREE.Vector3(surfaceArr[0], surfaceArr[1], surfaceArr[2]);
      const normalDir = surfacePos.clone().normalize();
      const tipPos = normalDir.clone().multiplyScalar(SPHERE_RADIUS + 0.115);

      const assembly = new THREE.Group();
      this.visitedPinsGroup.add(assembly);

      const stemMat = this._trackDisposable(
        new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.72 })
      );
      const stem = new THREE.Line(
        this._trackDisposable(new THREE.BufferGeometry().setFromPoints([surfacePos, tipPos])),
        stemMat
      );
      stem.userData.isAestheticDecor = true;
      assembly.add(stem);

      const headGroup = new THREE.Group();
      headGroup.position.copy(tipPos);
      assembly.add(headGroup);

      const ringMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.9 })
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.lookAt(normalDir.clone().multiplyScalar(SPHERE_RADIUS * 2));
      ring.userData.isAestheticDecor = true;
      headGroup.add(ring);

      const coreMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 })
      );
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.userData.isAestheticDecor = true;
      headGroup.add(core);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData = { visitedId: place.id, isInteractable: true };
      headGroup.add(hit);
      this.visitedHitTargets.push(hit);

      let labelSprite = null;
      let labelMat = null;
      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = 280;
        canvas.height = 70;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, 280, 70);
          ctx.beginPath();
          ctx.roundRect(12, 10, 256, 50, 25);
          ctx.fillStyle = palette.spriteBg;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.7)';
          ctx.stroke();
          ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#34d399';
          ctx.fillText(`✦ ${place.shortLabel}`, 140, 36, 232);
        }
        const tex = this._trackDisposable(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        labelMat = this._trackDisposable(
          new THREE.SpriteMaterial({
            map: tex,
            color: new THREE.Color(...palette.spriteTint),
            transparent: true,
            opacity: 0.88,
            depthWrite: false,
          })
        );
        labelSprite = new THREE.Sprite(labelMat);
        labelSprite.position.copy(normalDir).multiplyScalar(SPHERE_RADIUS + 0.24);
        labelSprite.scale.set(0.56, 0.14, 1);
        labelSprite.raycast = () => {};
        labelSprite.userData.isAestheticDecor = true;
        assembly.add(labelSprite);
      }

      this.visitedPinNodes.push({
        index: idx,
        place,
        assembly,
        headGroup,
        ringMat,
        coreMat,
        stemMat,
        labelSprite,
        labelMat,
      });
    });

    // Opt-in chronological Trip Arcs radiating from whichever Lived chapter was active
    ABOUT_TRIP_ARCS.forEach((arcData) => {
      const pts = arcData.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const geo = this._trackDisposable(new THREE.BufferGeometry().setFromPoints(pts));
      const mat = this._trackDisposable(
        new THREE.LineDashedMaterial({
          color: 0x34d399,
          dashSize: 0.08,
          gapSize: 0.055,
          transparent: true,
          opacity: 0.7,
        })
      );
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      line.raycast = () => {};
      line.userData.isAestheticDecor = true;
      this.tripArcsGroup.add(line);
      this.tripArcEntries.push({ arcData, line, mat });
    });
  }

  _buildGeographicPins() {
    const surfaceRingGeo = this._trackDisposable(new THREE.RingGeometry(0.03, 0.052, 20));
    const chapterHeadGeo = this._trackDisposable(new THREE.OctahedronGeometry(0.068, 0));
    const hubHeadGeo = this._trackDisposable(new THREE.OctahedronGeometry(0.062, 1));
    const haloGeo = this._trackDisposable(new THREE.RingGeometry(0.095, 0.118, 28));
    const activeRingGeo = this._trackDisposable(new THREE.RingGeometry(0.142, 0.16, 32));
    const hitGeo = this._trackDisposable(new THREE.SphereGeometry(0.19, 12, 12));
    const hitMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    const palette = this._getPalette();

    ABOUT_CITY_PINS.forEach((cityPin, pinIdx) => {
      const stop = cityPin.primaryStop;
      const index = cityPin.primaryStopIndex;
      const tuning = PIN_LAYOUT_TUNING[stop.cityKey] || PIN_LAYOUT_TUNING[stop.id] || {
        stemHeight: 0.17,
        labelTangentLat: 0.1,
        labelTangentLon: 0,
      };
      const surfaceArr = getStopSurfacePosition(stop, SPHERE_RADIUS);
      const surfacePos = new THREE.Vector3(surfaceArr[0], surfaceArr[1], surfaceArr[2]);
      const normalDir = surfacePos.clone().normalize();
      const tipPos = normalDir.clone().multiplyScalar(SPHERE_RADIUS + tuning.stemHeight);
      const isHub = stop.kind === 'hub';

      const assembly = new THREE.Group();
      this.globeSpinGroup.add(assembly);

      // 1. Surface beacon ring lying tangent on the globe
      const beaconMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({
          color: isHub ? palette.hubPin : palette.chapterPin,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        })
      );
      const beaconMesh = new THREE.Mesh(surfaceRingGeo, beaconMat);
      beaconMesh.position.copy(normalDir).multiplyScalar(SPHERE_RADIUS * 1.008);
      beaconMesh.lookAt(normalDir.clone().multiplyScalar(SPHERE_RADIUS * 2));
      beaconMesh.userData.isAestheticDecor = true;
      assembly.add(beaconMesh);

      // 2. Radial pin stem
      const stemGeo = this._trackDisposable(
        new THREE.BufferGeometry().setFromPoints([
          surfacePos,
          normalDir.clone().multiplyScalar(SPHERE_RADIUS + tuning.stemHeight - 0.045),
        ])
      );
      const stemMat = this._trackDisposable(
        new THREE.LineBasicMaterial({
          color: isHub ? palette.hubPin : palette.chapterPin,
          transparent: true,
          opacity: 0.72,
        })
      );
      const stemLine = new THREE.Line(stemGeo, stemMat);
      stemLine.userData.isAestheticDecor = true;
      assembly.add(stemLine);

      // 3. Gem pin head pivot
      const headGroup = new THREE.Group();
      headGroup.position.copy(tipPos);
      assembly.add(headGroup);

      const baseHex = isHub ? palette.hubPin : palette.chapterPin;
      const headMat = this._trackDisposable(
        new THREE.MeshStandardMaterial({
          color: baseHex,
          emissive: baseHex,
          emissiveIntensity: 0.85,
          roughness: 0.28,
          metalness: 0.2,
        })
      );
      const headMesh = new THREE.Mesh(isHub ? hubHeadGeo : chapterHeadGeo, headMat);
      headMesh.userData.isAestheticDecor = true;
      headGroup.add(headMesh);

      // Pulsing camera-facing halo
      const haloMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({
          color: baseHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.userData.isAestheticDecor = true;
      headGroup.add(haloMesh);

      // Outer active ring
      const activeRingMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({
          color: baseHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const activeRingMesh = new THREE.Mesh(activeRingGeo, activeRingMat);
      activeRingMesh.userData.isAestheticDecor = true;
      headGroup.add(activeRingMesh);

      // Forgiving invisible hit sphere
      const hitTarget = new THREE.Mesh(hitGeo, hitMat);
      hitTarget.userData = {
        pinNodeIndex: pinIdx,
        pinIndex: index,
        stopIndices: cityPin.stopIndices,
        stopId: stop.id,
        isInteractable: true,
      };
      headGroup.add(hitTarget);
      this.pinHitTargets.push(hitTarget);

      // 4. Crisp Sub-Bloom 3D Floating Sprite Label (< 0.80 luminance)
      let labelSprite = null;
      let labelCanvas = null;
      let labelTexture = null;
      let labelMat = null;

      if (typeof document !== 'undefined') {
        labelCanvas = document.createElement('canvas');
        labelCanvas.width = 320;
        labelCanvas.height = 84;
        drawStopSpriteCanvas(labelCanvas, stop, palette);

        labelTexture = this._trackDisposable(new THREE.CanvasTexture(labelCanvas));
        labelTexture.colorSpace = THREE.SRGBColorSpace;
        labelMat = this._trackDisposable(
          new THREE.SpriteMaterial({
            map: labelTexture,
            color: new THREE.Color(...palette.spriteTint),
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
          })
        );
        labelSprite = new THREE.Sprite(labelMat);
        labelSprite.userData.isAestheticDecor = true;

        // Compute tangent-displaced label offset so neighboring cities never collide
        const upVec = new THREE.Vector3(0, 1, 0);
        const eastVec = new THREE.Vector3().crossVectors(upVec, normalDir).normalize();
        const northVec = new THREE.Vector3().crossVectors(normalDir, eastVec).normalize();
        const labelPos = normalDir
          .clone()
          .multiplyScalar(SPHERE_RADIUS + tuning.stemHeight + 0.145)
          .addScaledVector(northVec, tuning.labelTangentLat)
          .addScaledVector(eastVec, tuning.labelTangentLon);

        labelSprite.position.copy(labelPos);
        labelSprite.scale.set(0.68, 0.18, 1);
        labelSprite.raycast = () => {};
        assembly.add(labelSprite);
      }

      this.pinNodes.push({
        pinNodeIndex: pinIdx,
        index,
        stopIndices: cityPin.stopIndices,
        cityKey: cityPin.cityKey,
        stop,
        isHub,
        normalDir,
        assembly,
        headGroup,
        headMesh,
        headMat,
        haloMesh,
        haloMat,
        activeRingMesh,
        activeRingMat,
        stemMat,
        beaconMat,
        hitTarget,
        labelSprite,
        labelCanvas,
        labelTexture,
        labelMat,
        hoverBlend: 0,
        activeBlend: 0,
      });
    });
  }

  _applyGlobeAestheticPalette() {
    const p = this._getPalette();
    const isLight = this._aestheticId === 'atelier-light' || this._aestheticId === 'risograph';

    if (this.oceanMat) {
      this.oceanMat.color.setHex(p.ocean);
      this.oceanMat.opacity = p.oceanOpacity;
    }
    if (this.graticuleMat) {
      this.graticuleMat.color.setHex(p.graticule);
      this.graticuleMat.opacity = p.graticuleOpacity;
    }
    if (this.countryBorderMat) {
      this.countryBorderMat.color.setHex(p.country);
      this.countryBorderMat.opacity = p.countryOpacity;
    }
    if (this.stateBorderMat) {
      this.stateBorderMat.color.setHex(p.state);
      this.stateBorderMat.opacity = p.stateOpacity;
    }
    if (this.equatorMat) {
      this.equatorMat.color.setHex(p.equator);
      this.equatorMat.opacity = p.equatorOpacity;
    }
    if (this.pulseMat) {
      this.pulseMat.color.setHex(p.pulse);
    }

    for (const arc of this.journeyArcs) {
      arc.mat.color.setHex(arc.isHub ? p.hubArc : p.chapterArc);
    }

    for (const pin of this.pinNodes) {
      const hex = pin.isHub ? p.hubPin : p.chapterPin;
      pin.headMat.color.setHex(hex);
      pin.headMat.emissive.setHex(hex);
      pin.headMat.emissiveIntensity = isLight ? 0.14 : 0.85;
      pin.headMat.roughness = this._aestheticId === 'risograph' ? 0.96 : isLight ? 0.42 : 0.25;
      pin.headMat.metalness = isLight ? 0.02 : 0.22;
      pin.stemMat.color.setHex(hex);
      pin.beaconMat.color.setHex(hex);
      pin.haloMat.color.setHex(hex);
      pin.activeRingMat.color.setHex(hex);

      if (pin.labelMat) {
        pin.labelMat.color.setRGB(...p.spriteTint);
      }
    }

    // Apply 8-aesthetic choropleth colors (high-contrast on Light & Risograph)
    for (const entry of this.choroplethEntries) {
      const st = entry.props.status;
      const isSelected = entry.props.id === this.selectedRegionId;
      if (isLight) {
        entry.mat.color.setHex(
          st === 'lived' ? 0xbe123c : st === 'visited' ? 0x047857 : 0x94a3b8
        );
        entry.mat.opacity = isSelected ? 0.72 : st === 'lived' ? 0.5 : st === 'visited' ? 0.38 : 0.14;
      } else {
        entry.mat.color.setHex(
          st === 'lived' ? p.chapterPin : st === 'visited' ? 0x10b981 : 0x334155
        );
        entry.mat.opacity = isSelected ? 0.75 : st === 'lived' ? 0.44 : st === 'visited' ? 0.34 : 0.1;
      }
    }

    this._refreshSpritesForThemeOrLocale();
  }

  setLayerFilter(filter) {
    const clean = ['all', 'lived', 'visited', 'hub'].includes(filter) ? filter : 'all';
    this.pinFilter = clean;
    for (const pin of this.pinNodes) {
      const show =
        clean === 'all' || (clean === 'hub' && pin.isHub) || (clean === 'lived' && !pin.isHub);
      pin.assembly.visible = show;
    }
    if (this.visitedPinsGroup) {
      this.visitedPinsGroup.visible = clean === 'all' || clean === 'visited';
    }
    for (const arc of this.journeyArcs) {
      arc.line.visible = clean === 'all' || (clean === 'lived' && !arc.isHub) || (clean === 'hub' && arc.isHub);
      arc.pulseMesh.visible = arc.line.visible;
    }
    this.hud.setLayerState?.({
      pinFilter: this.pinFilter,
      showChoropleth: this.showChoropleth,
      showTripArcs: this.showTripArcs,
    });
  }

  toggleChoropleth() {
    this.showChoropleth = !this.showChoropleth;
    if (this.choroplethGroup) this.choroplethGroup.visible = this.showChoropleth;
    this.hud.setLayerState?.({
      pinFilter: this.pinFilter,
      showChoropleth: this.showChoropleth,
      showTripArcs: this.showTripArcs,
    });
  }

  toggleTripArcs() {
    this.showTripArcs = !this.showTripArcs;
    if (this.tripArcsGroup) this.tripArcsGroup.visible = this.showTripArcs;
    this.hud.setLayerState?.({
      pinFilter: this.pinFilter,
      showChoropleth: this.showChoropleth,
      showTripArcs: this.showTripArcs,
    });
  }

  selectVisitedPlace(visitedId) {
    const place = ABOUT_VISITED_PLACES.find((p) => p.id === visitedId);
    if (!place) return;
    this.selectedVisitedId = place.id;
    this.selectedRegionId = null;
    this.stopAutoplay();
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.PORTAL, { fromGesture: true });
    this._focusStopOrientation(place, true);
    this.hud.showVisitedPlace?.(place);
    this.updateResponsiveFraming(true);
    achievements.recordAboutVisitedPlace?.(place.id);
  }

  selectRegion(props) {
    if (!props) return;
    this.selectedRegionId = props.id;
    this._applyGlobeAestheticPalette();
    audioEngine.unlock();
    audioEngine.playNote(NOTE_FREQUENCIES.ABOUT_NODES[0], { fromGesture: true });
    this.hud.showRegionStatus?.(props, getNorthAmericaCoverageStats());
  }

  _refreshSpritesForThemeOrLocale() {
    const p = this._getPalette();
    for (const pin of this.pinNodes) {
      if (!pin.labelCanvas || !pin.labelTexture) continue;
      const isSelected = pin.stopIndices.includes(this.selectedStopIndex);
      drawStopSpriteCanvas(pin.labelCanvas, pin.stop, p, {
        active: isSelected,
        hovered: pin.pinNodeIndex === this.hoveredPinIndex,
      });
      pin.labelTexture.needsUpdate = true;
    }
  }

  _focusStopOrientation(stop, animate = true) {
    if (!stop) return;
    const isMobile = this.hud.isMobileLayout(this.viewportWidth);
    const targetAzimuth = isMobile ? 0 : -0.18;
    const targetElevation = isMobile ? 0.08 : 0.06;

    const { yaw, pitch } = computeGlobeFocusOrientation(stop.latDeg, stop.lonDeg, {
      targetAzimuth,
      targetElevation,
    });

    this._idleYaw = yaw;
    this._idlePitch = pitch;
    this._spinSpeed = 0;

    this._tmpEuler.set(pitch, yaw, 0, 'XYZ');
    this._slerpTargetQuat.setFromEuler(this._tmpEuler);

    gsap.killTweensOf(this._slerpState);

    const reduced = a11yService.isReducedMotion();
    if (animate && !reduced) {
      this._slerpStartQuat.copy(this.globeSpinGroup.quaternion);
      this._slerpState.t = 0;
      this._slerpActive = true;
      gsap.to(this._slerpState, {
        t: 1,
        duration: 0.85,
        ease: 'power3.out',
        onUpdate: () => {
          this.globeSpinGroup.quaternion
            .copy(this._slerpStartQuat)
            .slerp(this._slerpTargetQuat, this._slerpState.t);
        },
        onComplete: () => {
          this.globeSpinGroup.quaternion.copy(this._slerpTargetQuat);
          this._slerpActive = false;
        },
      });
    } else {
      this._slerpActive = false;
      this._slerpState.t = 1;
      this.globeSpinGroup.quaternion.copy(this._slerpTargetQuat);
    }
  }

  _emitSnapshot() {
    if (typeof this.onStateSnapshot !== 'function') return;
    const snap = this.getHistorySnapshot();
    const label = snap?.stopLabel ? `About · ${snap.stopLabel}` : 'ABOUT';
    this.onStateSnapshot(snap, label);
  }

  getHistorySnapshot() {
    const stop = this.selectedStopIndex >= 0 ? ABOUT_JOURNEY_STOPS[this.selectedStopIndex] : null;
    const topic = ABOUT_TOPICS[this.selectedTopicIndex] || ABOUT_TOPICS[0];
    return {
      stopId: stop?.id || null,
      stopLabel: stop?.fullLabel || null,
      topicId: topic?.id || null,
    };
  }

  restoreHistorySnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    if (snap.stopId) {
      if (this.isSceneActive) {
        const idx = getStopIndexById(snap.stopId);
        if (idx >= 0) {
          this.selectStop(idx, { silent: true });
        }
      } else {
        this._pendingStopId = snap.stopId;
      }
    }
  }

  selectStopById(stopId, options = {}) {
    const idx = getStopIndexById(stopId);
    if (idx < 0) return false;
    this.selectStop(idx, options);
    return true;
  }

  selectStop(
    index,
    { openHud = true, syncTopic = true, fromAutoplay = false, silent = false } = {}
  ) {
    if (!this.isSceneActive || this._isTransitioning) return;
    const count = ABOUT_JOURNEY_STOPS.length;
    if (count === 0) return;

    if (!fromAutoplay && this.isAutoplaying) {
      this.stopAutoplay();
    }

    const normalizedIndex = ((index % count) + count) % count;
    const stop = ABOUT_JOURNEY_STOPS[normalizedIndex];
    if (!stop) return;

    const changed = this.selectedStopIndex !== normalizedIndex;
    this.selectedStopIndex = normalizedIndex;
    this.selectedVisitedId = null;

    if (syncTopic) {
      const linkedIdx = ABOUT_TOPICS.findIndex((tp) => tp.id === stop.linkedTopicId);
      if (linkedIdx >= 0) {
        this.selectedTopicIndex = linkedIdx;
      }
    }

    if (changed && !silent) {
      const freq =
        NOTE_FREQUENCIES.ABOUT_NODES[stop.noteIndex % NOTE_FREQUENCIES.ABOUT_NODES.length] ||
        NOTE_FREQUENCIES.ABOUT;
      audioEngine.playNote(freq);
    }

    achievements.recordAboutStopVisited?.(stop.id);

    if (openHud) {
      this.hud.showStopAndTopic(normalizedIndex, this.selectedTopicIndex);
    } else {
      this.hud.setActiveStop(normalizedIndex);
    }

    this._refreshSpritesForThemeOrLocale();
    this._focusStopOrientation(stop, true);
    this.updateResponsiveFraming(true);
    this._emitSnapshot();

    // Polite screen-reader announcement
    const leg = getIncomingLegForStopIndex(normalizedIndex);
    const legMsg = leg ? ` · ${leg.km.toLocaleString()} km` : '';
    a11yService.announce(
      t(
        'aboutGlobe.a11yStopFocused',
        {
          place: stop.fullLabel,
          order: stop.order,
          total: ABOUT_JOURNEY_STOPS.length,
          leg: legMsg,
        },
        `Focused ${stop.fullLabel} (${stop.order} of ${ABOUT_JOURNEY_STOPS.length})${legMsg}`
      )
    );
  }

  selectTopic(topicIndex) {
    if (!this.isSceneActive || this._isTransitioning) return;
    const count = ABOUT_TOPICS.length;
    if (count === 0) return;

    if (this.isAutoplaying) {
      this.stopAutoplay();
    }

    const normTopic = ((topicIndex % count) + count) % count;
    this.selectedTopicIndex = normTopic;
    const topic = ABOUT_TOPICS[normTopic];
    if (!topic) return;

    const targetStopIndex = getPrimaryStopIndexForTopicId(topic.id);
    this.selectStop(targetStopIndex, {
      openHud: true,
      syncTopic: false,
      fromAutoplay: false,
    });
  }

  cycleStop(direction) {
    if (!this.isSceneActive || this._isTransitioning) return;
    const count = this.pinNodes.length;
    if (count === 0) return;

    if (this.selectedStopIndex === -1) {
      this.selectStop(direction >= 0 ? 0 : count - 1);
      return;
    }

    this.selectStop(this.selectedStopIndex + direction);
  }

  toggleAutoplay() {
    if (this.isAutoplaying) {
      this.stopAutoplay();
      return;
    }
    if (a11yService.isReducedMotion()) {
      // Respect P5.2 reduced motion by advancing a single manual stop instead of continuous autoplay
      this.cycleStop(1);
      return;
    }
    this.isAutoplaying = true;
    this._autoplayTimer = 0;
    this.hud.setAutoplaying(true);

    const nextIdx =
      this.selectedStopIndex === -1
        ? 0
        : (this.selectedStopIndex + 1) % this.pinNodes.length;
    this.selectStop(nextIdx, { fromAutoplay: true, openHud: true });
  }

  stopAutoplay() {
    if (!this.isAutoplaying) return;
    this.isAutoplaying = false;
    this._autoplayTimer = 0;
    this.hud.setAutoplaying(false);
  }

  clearSelection() {
    this.stopAutoplay();
    if (this.selectedStopIndex === -1 && !this.hud.isOpen()) return;

    this.selectedStopIndex = -1;
    gsap.killTweensOf(this._slerpState);
    this._slerpActive = false;
    this._spinSpeed = 0;

    this.hud.close();
    this._refreshSpritesForThemeOrLocale();
    this.updateResponsiveFraming(true);
    this._emitSnapshot();
  }

  _handleKeyDown(event) {
    if (!this.isSceneActive || this._isTransitioning) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.cycleStop(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.cycleStop(-1);
    }
  }

  updateResponsiveFraming(animate = false) {
    if (!this.isSceneActive || this._isTransitioning) return;

    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const isMobile = this.hud.isMobileLayout(width);
    const cardOpen = this.hud.isOpen();
    const reduced = a11yService.isReducedMotion();

    let targetX = 0;
    let targetY = 0.28;
    let targetZ = this.defaultCameraZ;
    let backButtonY = -2.9;

    if (isMobile) {
      const requiredZWidth = 2.68 / (0.88 * aspect * tanHalfFov);
      targetZ = THREE.MathUtils.clamp(
        Math.max(5.55, requiredZWidth) + (cardOpen ? 1.1 : 0),
        5.55,
        9.8
      );
      const visibleHalfHeight = targetZ * tanHalfFov;
      targetX = 0;
      targetY = cardOpen ? visibleHalfHeight * 0.36 : 0.34;
      backButtonY = -visibleHalfHeight * 0.76;
    } else {
      const reservedRightPx = this.hud.getReservedRightWidth(width);
      const effectiveReservedPx =
        reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.44) : 0;
      const freeFraction = Math.max((width - effectiveReservedPx) / width, 0.52);

      const requiredZWidth = 2.6 / (0.85 * freeFraction * aspect * tanHalfFov);
      const requiredZHeight = 3.35 / tanHalfFov;
      targetZ = THREE.MathUtils.clamp(
        Math.max(this.defaultCameraZ, requiredZWidth, requiredZHeight),
        this.defaultCameraZ,
        8.6
      );

      const worldHalfWidth = targetZ * tanHalfFov * aspect;
      const rawShiftX =
        effectiveReservedPx > 0 ? -(effectiveReservedPx / width) * worldHalfWidth : 0;
      const maxLeftShift = Math.max(0, worldHalfWidth - 2.75);
      targetX = Math.max(rawShiftX, -maxLeftShift);
      targetY = 0.32;

      const visibleHalfHeight = targetZ * tanHalfFov;
      backButtonY = -Math.min(visibleHalfHeight * 0.74, 3.05);
    }

    gsap.killTweensOf(this.globeRig.position);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.backButton.group.position);

    if (animate && !reduced) {
      gsap.to(this.globeRig.position, {
        x: targetX,
        y: targetY,
        duration: 0.55,
        ease: 'power2.out',
      });
      gsap.to(this.camera.position, {
        z: targetZ,
        duration: 0.55,
        ease: 'power2.out',
      });
      gsap.to(this.backButton.group.position, {
        y: backButtonY,
        duration: 0.45,
        ease: 'power2.out',
      });
    } else {
      this.globeRig.position.set(targetX, targetY, 0);
      this.camera.position.set(0, 0, targetZ);
      this.backButton.group.position.y = backButtonY;
    }
  }

  onEnter() {
    this.isSceneActive = true;
    this._isTransitioning = false;
    this.hoveredPinIndex = -1;
    this.stopAutoplay();

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.globeRig.position);
    gsap.killTweensOf(this._slerpState);
    gsap.killTweensOf(this.backButton.group.position);

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this._spinSpeed = IDLE_SPIN_SPEED;
    this.backButton.group.visible = false;

    this._aestheticId = getCurrentAestheticId();
    this._applyGlobeAestheticPalette();

    this.hud.mount();
    window.addEventListener('keydown', this._onKeyDown);

    // Hydrate deep-linked stop if set prior to enter
    if (this._pendingStopId) {
      const pending = this._pendingStopId;
      this._pendingStopId = null;
      const idx = getStopIndexById(pending);
      if (idx >= 0) {
        this.selectedStopIndex = idx;
        const linkedIdx = ABOUT_TOPICS.findIndex(
          (tp) => tp.id === ABOUT_JOURNEY_STOPS[idx].linkedTopicId
        );
        if (linkedIdx >= 0) this.selectedTopicIndex = linkedIdx;
        this.hud.showStopAndTopic(idx, this.selectedTopicIndex);
        this._refreshSpritesForThemeOrLocale();
        this._focusStopOrientation(ABOUT_JOURNEY_STOPS[idx], false);
        this.updateResponsiveFraming(false);
        achievements.recordAboutStopVisited?.(ABOUT_JOURNEY_STOPS[idx].id);
        return;
      }
    }

    this.selectedStopIndex = -1;
    this.hud.setActiveStop(-1);
    this._refreshSpritesForThemeOrLocale();
    this.updateResponsiveFraming(false);
  }

  onExit() {
    this.isSceneActive = false;
    this._isTransitioning = false;
    this.selectedStopIndex = -1;
    this.hoveredPinIndex = -1;
    this.stopAutoplay();

    window.removeEventListener('keydown', this._onKeyDown);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.globeRig.position);
    gsap.killTweensOf(this._slerpState);
    gsap.killTweensOf(this.backButton.group.position);
    this._slerpActive = false;

    this.hud.unmount();
    this.backButton.hide();

    // Restore dead-center framing for HomeCube's off-screen render target preview
    this.globeRig.position.set(0, 0, 0);
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this._spinSpeed = IDLE_SPIN_SPEED;
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    if (this.isSceneActive) {
      this.updateResponsiveFraming(false);
      if (this.selectedStopIndex !== -1) {
        const activeStop = ABOUT_JOURNEY_STOPS[this.selectedStopIndex];
        if (activeStop) {
          this._focusStopOrientation(activeStop, false);
        }
      }
      this.backButton.updateLabelPosition(this.camera);
    }
  }

  handleEscape() {
    if (this.isAutoplaying) {
      this.stopAutoplay();
      return true;
    }
    if (this.selectedStopIndex !== -1 || this.hud.isOpen()) {
      this.clearSelection();
      return true;
    }
    return false;
  }

  returnHome(navigate) {
    if (this._isTransitioning || !this.parentScene) return;
    this._isTransitioning = true;
    this.stopAutoplay();

    this.hud.close();
    this.backButton.hide();
    document.body.style.cursor = 'default';

    gsap.killTweensOf(this.camera.position);
    gsap.to(this.camera.position, {
      z: 10,
      duration: a11yService.isReducedMotion() ? 0.08 : 0.75,
      ease: 'power2.inOut',
      onComplete: () => {
        navigate(this.parentScene);
        this.camera.position.z = this.defaultCameraZ;
        this._isTransitioning = false;
      },
    });
  }

  onClick(raycaster, navigate) {
    if (!raycaster || this._isTransitioning) return;

    if (this.backButton.isHit(raycaster)) {
      this.returnHome(navigate);
      return;
    }

    // 1. Lived / Hub city pins (repeat clicks on multi-chapter cities like Bellingham cycle through chapters)
    const visibleCityTargets = this.pinHitTargets.filter((tObj) => tObj.parent?.parent?.visible !== false);
    const hits = raycaster.intersectObjects(visibleCityTargets, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData || {};
      const indices = Array.isArray(ud.stopIndices) && ud.stopIndices.length ? ud.stopIndices : [ud.pinIndex];
      const curPos = indices.indexOf(this.selectedStopIndex);
      const nextStopIdx = curPos >= 0 ? indices[(curPos + 1) % indices.length] : indices[0];
      if (Number.isInteger(nextStopIdx)) {
        this.selectStop(nextStopIdx);
        return;
      }
    }

    // 2. Visited international & regional pins
    if (this.visitedPinsGroup?.visible && this.visitedHitTargets.length) {
      const vHits = raycaster.intersectObjects(this.visitedHitTargets, false);
      if (vHits.length > 0) {
        const visitedId = vHits[0].object.userData?.visitedId;
        if (visitedId) {
          this.selectVisitedPlace(visitedId);
          return;
        }
      }
    }

    // 3. US State / Canadian Province choropleth inspection
    if (this.showChoropleth && this.choroplethHitTargets.length) {
      const rHits = raycaster.intersectObjects(this.choroplethHitTargets, false);
      if (rHits.length > 0) {
        const props = rHits[0].object.userData?.regionProps;
        if (props) {
          this.selectRegion(props);
          return;
        }
      }
    }

    // Clicking empty space closes open detail card & resumes gentle globe spin
    if (this.selectedStopIndex !== -1 || this.hud.isOpen()) {
      this.clearSelection();
    }
  }

  _updateHoverPinsAndArcs(elapsedTime, dt, raycaster, isActive) {
    const reduced = a11yService.isReducedMotion();
    const p = this._getPalette();
    const isLight = this._aestheticId === 'atelier-light' || this._aestheticId === 'risograph';

    let nextHovered = -1;
    if (isActive && !this._isTransitioning && !this.backButton.hovered && raycaster) {
      const visibleTargets = this.pinHitTargets.filter((tObj) => tObj.parent?.parent?.visible !== false);
      const hits = raycaster.intersectObjects(visibleTargets, false);
      if (hits.length > 0) {
        const hitIndex = hits[0].object.userData?.pinNodeIndex;
        if (Number.isInteger(hitIndex)) {
          nextHovered = hitIndex;
        }
      }
    }

    if (nextHovered !== this.hoveredPinIndex) {
      this.hoveredPinIndex = nextHovered;
      if (nextHovered !== -1 && isActive) {
        const stop = this.pinNodes[nextHovered].stop;
        const freq =
          NOTE_FREQUENCIES.ABOUT_NODES[stop.noteIndex % NOTE_FREQUENCIES.ABOUT_NODES.length] ||
          NOTE_FREQUENCIES.ABOUT;
        audioEngine.playNote(freq);
      }
      this._refreshSpritesForThemeOrLocale();
    }

    if (isActive && !this._isTransitioning) {
      document.body.style.cursor =
        this.backButton.hovered || this.hoveredPinIndex !== -1 ? 'pointer' : 'default';
    }

    // World vectors for hemisphere-aware label fading
    this.globeSpinGroup.updateWorldMatrix(true, false);
    this.globeSpinGroup.getWorldPosition(this._sphereWorldPos);
    this._toCamDir.copy(this.camera.position).sub(this._sphereWorldPos).normalize();

    const blendStep = Math.min(1, dt * 10);
    for (const pin of this.pinNodes) {
      const isHovered = pin.pinNodeIndex === this.hoveredPinIndex;
      const isSelected = pin.stopIndices.includes(this.selectedStopIndex);

      pin.hoverBlend += ((isHovered ? 1 : 0) - pin.hoverBlend) * blendStep;
      pin.activeBlend += ((isSelected ? 1 : 0) - pin.activeBlend) * blendStep;
      const emphasis = Math.max(pin.hoverBlend * 0.85, pin.activeBlend);

      if (!reduced) {
        pin.headMesh.rotation.y += dt * (0.9 + emphasis * 1.5);
        pin.headMesh.rotation.x += dt * (0.45 + emphasis * 0.7);
      }
      const headScale = 1 + pin.hoverBlend * 0.28 + pin.activeBlend * 0.42;
      pin.headMesh.scale.setScalar(headScale);

      pin.headMat.emissiveIntensity = (isLight ? 0.14 : 0.85) + emphasis * (isLight ? 0.28 : 0.95);
      pin.stemMat.opacity = 0.62 + emphasis * 0.38;
      pin.beaconMat.opacity = 0.65 + emphasis * 0.35;

      const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedTime * 2.5 + pin.index * 1.3);
      pin.haloMesh.scale.setScalar(1 + pulse * 0.14 + emphasis * 0.3);
      pin.haloMesh.lookAt(this.camera.position);
      pin.haloMat.opacity = 0.3 + pulse * 0.22 + emphasis * 0.45;

      pin.activeRingMesh.scale.setScalar(1 + (1 - pulse) * 0.08 + pin.activeBlend * 0.2);
      pin.activeRingMesh.lookAt(this.camera.position);
      pin.activeRingMat.opacity = emphasis * 0.85;

      // Hemisphere fade for 3D sub-bloom floating labels (hidden in tiny HomeCube preview for clarity)
      if (pin.labelSprite && pin.labelMat) {
        if (!isActive) {
          pin.labelSprite.visible = false;
        } else {
          pin.headGroup.getWorldPosition(this._pinWorldPos);
          this._radialDir.copy(this._pinWorldPos).sub(this._sphereWorldPos).normalize();
          const frontness = this._radialDir.dot(this._toCamDir);
          let alpha = THREE.MathUtils.smoothstep(frontness, -0.15, 0.32);
          if (isSelected || isHovered) {
            alpha = Math.max(alpha, 0.96);
          }
          pin.labelSprite.visible = alpha > 0.04;
          pin.labelMat.opacity = alpha * 0.95;
          const s = isSelected ? 1.1 : isHovered ? 1.05 : 0.96;
          pin.labelSprite.scale.set(0.68 * s, 0.18 * s, 1);
        }
      }
    }

    // Update animated great-circle journey arcs & traveling signal pulses
    const activeLegIdx = this.selectedStopIndex > 0 ? this.selectedStopIndex - 1 : -1;
    const nextLegIdx =
      this.selectedStopIndex >= 0 && this.selectedStopIndex < this.journeyArcs.length
        ? this.selectedStopIndex
        : -1;

    for (const arc of this.journeyArcs) {
      const isActiveLeg = arc.index === activeLegIdx || arc.index === nextLegIdx;
      const baseHex = arc.isHub ? p.hubArc : p.chapterArc;
      const activeHex = arc.isHub ? p.hubArcActive : p.chapterArcActive;

      this._baseColorA.setHex(baseHex);
      this._baseColorB.setHex(activeHex);
      arc.mat.color.copy(this._baseColorA).lerp(this._baseColorB, isActiveLeg ? 0.9 : 0);
      arc.mat.opacity = isActiveLeg ? 0.96 : arc.isHub ? 0.45 : 0.62;

      if (arc.pts.length > 1) {
        if (reduced) {
          const midIdx = Math.floor((arc.pts.length - 1) * 0.5);
          arc.pulseMesh.position.copy(arc.pts[midIdx]);
          arc.pulseMesh.visible = isActiveLeg;
        } else {
          const speed = isActiveLeg ? 0.42 : 0.22;
          const u = (elapsedTime * speed + arc.phase) % 1;
          const exactIdx = u * (arc.pts.length - 1);
          const i0 = Math.floor(exactIdx);
          const i1 = Math.min(arc.pts.length - 1, i0 + 1);
          const frac = exactIdx - i0;
          arc.pulseMesh.position.lerpVectors(arc.pts[i0], arc.pts[i1], frac);
          arc.pulseMesh.visible = true;
          arc.pulseMesh.scale.setScalar(isActiveLeg ? 1.35 : 0.85);
        }
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);
    const reduced = a11yService.isReducedMotion();

    // Autoplay step progression when active
    if (isActive && this.isAutoplaying && !reduced && !this._isTransitioning) {
      this._autoplayTimer += uiDt;
      if (this._autoplayTimer >= AUTOPLAY_INTERVAL_SEC) {
        this._autoplayTimer = 0;
        const nextIdx = (this.selectedStopIndex + 1) % ABOUT_JOURNEY_STOPS.length;
        this.selectStop(nextIdx, { fromAutoplay: true, openHud: true });
      }
    }

    // Idle rotation when no stop is focused
    if ((!isActive || this.selectedStopIndex === -1) && !this._slerpActive) {
      if (!reduced || !isActive) {
        const targetSpeed =
          isActive && this.hoveredPinIndex !== -1 ? HOVER_SPIN_SPEED : IDLE_SPIN_SPEED;
        this._spinSpeed += (targetSpeed - this._spinSpeed) * Math.min(1, uiDt * 6);
        this._idleYaw += this._spinSpeed * dt;

        const targetIdlePitch = 0.26 + Math.sin(elapsedTime * 0.36) * 0.12;
        this._idlePitch += (targetIdlePitch - this._idlePitch) * Math.min(1, Math.abs(dt) * 2.2);

        this._tmpEuler.set(this._idlePitch, this._idleYaw, 0, 'XYZ');
        this.globeSpinGroup.quaternion.setFromEuler(this._tmpEuler);
      }
    }

    if (this.stars && !reduced) {
      this.stars.rotation.y = elapsedTime * 0.012;
    }

    this._updateHoverPinsAndArcs(elapsedTime, uiDt, raycaster, isActive);

    if (isActive) {
      return;
    }

    // Off-screen render pass for HomeCube portal preview (clean, centered 1:1 framing)
    const prevAspect = this.camera.aspect;
    const prevCamX = this.camera.position.x;
    const prevCamY = this.camera.position.y;
    const prevCamZ = this.camera.position.z;
    const prevRigX = this.globeRig.position.x;
    const prevRigY = this.globeRig.position.y;
    const prevBackVisible = this.backButton.group.visible;

    this.backButton.group.visible = false;
    this.globeRig.position.set(0, 0, 0);
    this.camera.aspect = 1;
    this.camera.position.set(0, 0, 4.95);
    this.camera.updateProjectionMatrix();

    renderer.render(this.scene, this.camera);

    this.backButton.group.visible = prevBackVisible;
    this.globeRig.position.set(prevRigX, prevRigY, 0);
    this.camera.aspect = prevAspect;
    this.camera.position.set(prevCamX, prevCamY, prevCamZ);
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.onExit();
    this._unsubLocale?.();
    this._unsubA11y?.();
    this._aestheticObserver?.disconnect();
    this.backButton.dispose();
    this.hud.dispose();

    while (this._disposables.length > 0) {
      const item = this._disposables.pop();
      try {
        item.dispose();
      } catch {
        // Ignore disposal errors
      }
    }
  }
}
