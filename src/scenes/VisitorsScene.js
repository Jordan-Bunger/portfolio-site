import * as THREE from 'three';
import gsap from 'gsap';
import { visitorStream } from '../services/visitorStream.js';
import { VisitorsHUD } from '../ui/VisitorsHUD.js';

const MAX_ACTIVE_ARCS = 32;
const ARC_SEGMENTS = 32;

const NODE_CONFIGS = [
  {
    name: 'Home',
    position: new THREE.Vector3(0, 0.35, 0.55),
    color: 0x88ccff,
    emissive: 0x55aaff,
    shape: 'box',
  },
  {
    name: 'About',
    position: new THREE.Vector3(-2.4, 1.35, -0.45),
    color: 0xcc66bb,
    emissive: 0xb84aa8,
    shape: 'sphere',
  },
  {
    name: 'Contact',
    position: new THREE.Vector3(2.4, 1.35, -0.45),
    color: 0x4499ff,
    emissive: 0x2a7fff,
    shape: 'icosahedron',
  },
  {
    name: 'Visitors',
    position: new THREE.Vector3(0, -1.25, -0.25),
    color: 0x00e5ff,
    emissive: 0x00c8ee,
    shape: 'octahedron',
  },
];

const GUIDE_LINKS = [
  ['Home', 'About'],
  ['Home', 'Contact'],
  ['Home', 'Visitors'],
];

function createLabelSprite(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '600 28px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Keep luminance safely below UnrealBloomPass threshold (0.85) so labels stay crisp
  ctx.fillStyle = '#b4cde0';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.55, 0.39, 1);
  return sprite;
}

export class VisitorsScene {
  constructor(width, height, stream = visitorStream) {
    this.sceneName = 'Visitors';
    this.stream = stream;
    this.parentScene = null; // Set via main.js

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030710);

    this.defaultCameraZ = 5.8;
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 100);
    this.camera.position.set(0, 0, this.defaultCameraZ);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x9ec5e8, 0.7);
    this.scene.add(ambientLight);

    const keyLight = new THREE.PointLight(0x88d8ff, 1.4, 30);
    keyLight.position.set(4, 5, 6);
    this.scene.add(keyLight);

    // Root constellation group (gently sways for 3D depth)
    this.constellationGroup = new THREE.Group();
    this.scene.add(this.constellationGroup);

    this.nodes = new Map();
    this.activeArcs = [];
    this.arrivalHalos = [];

    // Shared geometries/materials for particles to prevent GC churn
    this._sharedAssets = {
      cyanHeadGeo: new THREE.SphereGeometry(0.075, 12, 12),
      cyanTrailGeo: new THREE.SphereGeometry(0.04, 8, 8),
      goldHeadGeo: new THREE.SphereGeometry(0.115, 16, 16),
      goldTrailGeo: new THREE.SphereGeometry(0.055, 10, 10),
      haloGeo: new THREE.RingGeometry(0.45, 0.54, 32),
      cyanHeadMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.25, 1.35, 1.65),
        toneMapped: false,
      }),
      cyanTrailMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.15, 0.95, 1.15),
        transparent: true,
        opacity: 0.6,
        toneMapped: false,
      }),
      goldHeadMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 1.75, 0.3),
        toneMapped: false,
      }),
      goldTrailMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.6, 1.15, 0.2),
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      }),
    };

    this._buildAmbientStars();
    this._buildConstellationNodes();
    this._buildGuideArcs();
    this._buildBackButton();

    // HUD & Lifecycle state
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.hud = new VisitorsHUD(this.stream, {
      onLayoutChange: (animate) => this.updateResponsiveFraming(animate),
    });
    this.isSceneActive = false;
    this.isPreviewMode = false;
    this._isSubscribed = false;
    this._isTransitioning = false;

    this.hovered = false;
    this.targetScale = 1.0;
    this._scaleVec = new THREE.Vector3(1, 1, 1);

    this._onStreamEvent = this._handleStreamEvent.bind(this);
  }

  _buildAmbientStars() {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = -2.5 - Math.random() * 9;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const starMat = new THREE.PointsMaterial({
      color: 0x3b6682,
      size: 0.045,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  _createShellGeometry(shape) {
    switch (shape) {
      case 'box':
        return new THREE.BoxGeometry(0.76, 0.76, 0.76);
      case 'sphere':
        return new THREE.SphereGeometry(0.48, 16, 16);
      case 'icosahedron':
        return new THREE.IcosahedronGeometry(0.5, 0);
      case 'octahedron':
      default:
        return new THREE.OctahedronGeometry(0.54, 0);
    }
  }

  _buildConstellationNodes() {
    for (const cfg of NODE_CONFIGS) {
      const group = new THREE.Group();
      group.position.copy(cfg.position);

      // Outer wireframe geometric shell
      const shellGeo = this._createShellGeometry(cfg.shape);
      const shellMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        wireframe: true,
        transparent: true,
        opacity: 0.52,
      });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      group.add(shell);

      // Glowing inner core tuned for UnrealBloomPass (threshold 0.85)
      const coreGeo = new THREE.SphereGeometry(0.24, 20, 20);
      const coreMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: new THREE.Color(cfg.emissive),
        emissiveIntensity: 1.35,
        roughness: 0.25,
        metalness: 0.2,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      group.add(core);

      // Subtle orbital ring that flashes when traffic arrives/departs
      const ringGeo = new THREE.RingGeometry(0.6, 0.64, 36);
      const ringMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI * 0.38;
      group.add(ring);

      // Floating crisp label sprite
      const label = createLabelSprite(cfg.name);
      label.position.set(0, -0.84, 0);
      group.add(label);

      this.constellationGroup.add(group);
      this.nodes.set(cfg.name, {
        name: cfg.name,
        position: cfg.position.clone(),
        baseColor: new THREE.Color(cfg.color),
        baseEmissive: new THREE.Color(cfg.emissive),
        group,
        shell,
        core,
        ring,
        pulse: 0,
        pulseIsSelf: false,
      });
    }
  }

  _buildGuideArcs() {
    for (const [fromName, toName] of GUIDE_LINKS) {
      const fromNode = this.nodes.get(fromName);
      const toNode = this.nodes.get(toName);
      if (!fromNode || !toNode) continue;

      const curve = this._createArcCurve(fromNode.position, toNode.position, 0);
      const points = curve.getPoints(ARC_SEGMENTS);
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: 0x246585,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      this.constellationGroup.add(line);
    }
  }

  _buildBackButton() {
    // Matches FoyerSphere & ContactScene 3D Back Button pattern
    const btnGeo = new THREE.OctahedronGeometry(0.3);
    const btnMat = new THREE.MeshBasicMaterial({ color: 0xff4444 });
    this.backButton = new THREE.Mesh(btnGeo, btnMat);
    this.backButton.position.set(0, -3.2, 0);
    this.backButton.userData.isInteractable = true;
    this.scene.add(this.backButton);
  }

  _createArcCurve(startPos, endPos, jitterIndex = 1) {
    const mid = startPos.clone().add(endPos).multiplyScalar(0.5);
    const dir = endPos.clone().sub(startPos);
    const len = Math.max(dir.length(), 0.5);

    // Bend gracefully in 3D space; spread concurrent arcs slightly so ribbons don't overlap
    const liftY = len * 0.24 + jitterIndex * 0.12;
    const liftZ = 0.45 + jitterIndex * 0.22;
    const perpX = Math.abs(dir.x) < 0.25 ? (jitterIndex >= 0 ? 0.55 : -0.55) : 0;

    const control = new THREE.Vector3(mid.x + perpX, mid.y + liftY, mid.z + liftZ);
    return new THREE.QuadraticBezierCurve3(startPos.clone(), control, endPos.clone());
  }

  _handleStreamEvent(event) {
    if (!event) return;

    // Refresh HUD immediately on incoming events while active
    if (this.isSceneActive) {
      this.hud.refresh();
    }

    // Avoid queuing visual animations while tab is hidden or scene is unmounted
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.isSceneActive && !this.isPreviewMode) return;

    const fromNode = event.from_scene ? this.nodes.get(event.from_scene) : null;
    const toNode = event.to_scene ? this.nodes.get(event.to_scene) : null;

    if (!toNode) return;

    // Initial session_enter without a source node pulses the destination node
    if (!fromNode || fromNode === toNode) {
      this._triggerNodePulse(toNode, event.is_self);
      if (event.is_self) {
        this._spawnArrivalHalo(toNode.position, true);
      }
      return;
    }

    this._triggerNodePulse(fromNode, event.is_self);
    this._spawnParticleArc(fromNode, toNode, Boolean(event.is_self));
  }

  _triggerNodePulse(node, isSelf) {
    node.pulse = 1.0;
    node.pulseIsSelf = Boolean(isSelf);
  }

  _spawnArrivalHalo(position, isSelf) {
    const mat = new THREE.MeshBasicMaterial({
      color: isSelf
        ? new THREE.Color(2.2, 1.65, 0.3)
        : new THREE.Color(0.2, 1.15, 1.4),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isSelf ? 0.85 : 0.45,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this._sharedAssets.haloGeo, mat);
    mesh.position.copy(position);
    this.constellationGroup.add(mesh);

    this.arrivalHalos.push({
      mesh,
      material: mat,
      elapsed: 0,
      duration: isSelf ? 0.85 : 0.55,
      maxScale: isSelf ? 2.6 : 1.7,
    });
  }

  _spawnParticleArc(fromNode, toNode, isSelf) {
    // Enforce strict cap on active arcs to keep memory flat
    if (this.activeArcs.length >= MAX_ACTIVE_ARCS) {
      const evictIdx = this.activeArcs.findIndex((a) => !a.isSelf);
      const removed = this.activeArcs.splice(evictIdx >= 0 ? evictIdx : 0, 1)[0];
      this._disposeArc(removed);
    }

    const jitter = (Math.random() - 0.5) * 2.2;
    const curve = this._createArcCurve(fromNode.position, toNode.position, jitter);
    const points = curve.getPoints(ARC_SEGMENTS);

    const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
    const lineMat = new THREE.LineBasicMaterial({
      color: isSelf ? 0xffcc33 : 0x00d8ff,
      transparent: true,
      opacity: isSelf ? 0.85 : 0.38,
      depthWrite: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    this.constellationGroup.add(line);

    const head = new THREE.Mesh(
      isSelf ? this._sharedAssets.goldHeadGeo : this._sharedAssets.cyanHeadGeo,
      isSelf ? this._sharedAssets.goldHeadMat : this._sharedAssets.cyanHeadMat
    );
    head.position.copy(fromNode.position);
    this.constellationGroup.add(head);

    const trailOffsets = [0.055, 0.11];
    const trails = trailOffsets.map((lag) => {
      const dot = new THREE.Mesh(
        isSelf ? this._sharedAssets.goldTrailGeo : this._sharedAssets.cyanTrailGeo,
        isSelf ? this._sharedAssets.goldTrailMat : this._sharedAssets.cyanTrailMat
      );
      dot.position.copy(fromNode.position);
      dot.scale.setScalar(1 - lag * 4);
      this.constellationGroup.add(dot);
      return { mesh: dot, lag };
    });

    this.activeArcs.push({
      curve,
      line,
      lineGeo,
      lineMat,
      head,
      trails,
      toNode,
      isSelf,
      progress: 0,
      duration: isSelf ? 1.55 : 1.25,
      fadeTime: 0,
      fadeDuration: isSelf ? 0.75 : 0.35,
      arrived: false,
    });
  }

  _disposeArc(arc) {
    if (!arc) return;
    this.constellationGroup.remove(arc.line);
    this.constellationGroup.remove(arc.head);
    for (const trail of arc.trails) {
      this.constellationGroup.remove(trail.mesh);
    }
    arc.lineGeo.dispose();
    arc.lineMat.dispose();
  }

  clearActiveArcs() {
    while (this.activeArcs.length > 0) {
      this._disposeArc(this.activeArcs.pop());
    }
    while (this.arrivalHalos.length > 0) {
      const halo = this.arrivalHalos.pop();
      this.constellationGroup.remove(halo.mesh);
      halo.material.dispose();
    }
  }

  _syncSubscription() {
    const shouldSubscribe = this.isSceneActive || this.isPreviewMode;
    if (shouldSubscribe && !this._isSubscribed) {
      this.stream.subscribe(this._onStreamEvent);
      this._isSubscribed = true;
    } else if (!shouldSubscribe && this._isSubscribed) {
      this.stream.unsubscribe(this._onStreamEvent);
      this._isSubscribed = false;
      this.clearActiveArcs();
    }
  }

  setPreviewMode(enabled) {
    this.isPreviewMode = Boolean(enabled);
    this._syncSubscription();
  }

  /**
   * Adjusts camera distance and subtle constellation X-offset so the 4-node
   * constellation stays centered inside the unobstructed viewport area when the
   * telemetry HUD is expanded, and glides back to dead-center when minimized.
   */
  updateResponsiveFraming(animate = false) {
    if (!this.isSceneActive || this._isTransitioning) return;

    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = width / height;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    const reservedRightPx = this.hud.getReservedRightWidth();
    const effectiveReservedPx =
      reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.42) : 0;
    const freeFraction = Math.max((width - effectiveReservedPx) / width, 0.52);

    // Constellation spans ~3.15 world units on each side of center (About/Contact + rings)
    const constellationHalfWidth = 3.15;
    const requiredZ =
      constellationHalfWidth / (0.86 * freeFraction * aspect * tanHalfFov);
    const targetZ = THREE.MathUtils.clamp(
      Math.max(this.defaultCameraZ, requiredZ),
      this.defaultCameraZ,
      9.2
    );

    const worldHalfWidth = targetZ * tanHalfFov * aspect;
    const rawShiftX =
      effectiveReservedPx > 0 ? -(effectiveReservedPx / width) * worldHalfWidth : 0;
    const maxLeftShift = Math.max(0, worldHalfWidth - constellationHalfWidth - 0.35);
    const targetOffsetX = Math.max(rawShiftX, -maxLeftShift);

    gsap.killTweensOf(this.constellationGroup.position);
    gsap.killTweensOf(this.camera.position);

    if (animate) {
      gsap.to(this.constellationGroup.position, {
        x: targetOffsetX,
        duration: 0.45,
        ease: 'power2.out',
      });
      gsap.to(this.camera.position, {
        z: targetZ,
        duration: 0.45,
        ease: 'power2.out',
      });
    } else {
      this.constellationGroup.position.x = targetOffsetX;
      this.camera.position.z = targetZ;
    }
  }

  onEnter() {
    this.isSceneActive = true;
    this._isTransitioning = false;
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this._syncSubscription();
    this.hud.show();
    this.updateResponsiveFraming(false);
  }

  onExit() {
    this.isSceneActive = false;
    this.hovered = false;
    this.targetScale = 1.0;
    document.body.style.cursor = 'default';
    gsap.killTweensOf(this.constellationGroup.position);
    gsap.killTweensOf(this.camera.position);
    // Keep constellation dead-center when rendered into HomeCube's off-screen portal
    this.constellationGroup.position.x = 0;
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this.hud.hide();
    this._syncSubscription();
  }

  resize(width, height) {
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    if (this.isSceneActive) {
      this.hud.syncViewport(width);
      this.updateResponsiveFraming(false);
    }
  }

  onClick(raycaster, navigate) {
    if (!raycaster || this._isTransitioning || this.hud.isArchitectureOpen()) return;

    const intersects = raycaster.intersectObject(this.backButton);
    if (intersects.length > 0 && this.parentScene) {
      this._isTransitioning = true;
      document.body.style.cursor = 'default';
      gsap.killTweensOf(this.camera.position);

      gsap.to(this.camera.position, {
        z: 10,
        duration: 0.8,
        ease: 'power2.inOut',
        onComplete: () => {
          navigate(
            this.parentScene,
            'Home',
            'Select a geometric primitive to traverse spaces.'
          );
          this.camera.position.z = this.defaultCameraZ;
          this._isTransitioning = false;
        },
      });
    }
  }

  _updateNodes(elapsedTime, dt) {
    for (const node of this.nodes.values()) {
      node.shell.rotation.x = elapsedTime * 0.22;
      node.shell.rotation.y = elapsedTime * 0.34;
      node.ring.rotation.z = elapsedTime * 0.45;

      if (node.pulse > 0) {
        node.pulse = Math.max(0, node.pulse - dt * 1.45);
        const p = node.pulse;
        const boost = node.pulseIsSelf ? 1.85 : 0.75;
        node.core.material.emissiveIntensity = 1.35 + p * boost;
        node.ring.material.opacity = 0.22 + p * (node.pulseIsSelf ? 0.7 : 0.4);
        node.ring.scale.setScalar(1 + p * (node.pulseIsSelf ? 0.35 : 0.16));

        if (node.pulseIsSelf) {
          node.ring.material.color.setHex(0xffcc33);
        } else {
          node.ring.material.color.setHex(0x00d8ff);
        }
      } else {
        node.core.material.emissiveIntensity = 1.35;
        node.ring.material.opacity = 0.22;
        node.ring.scale.setScalar(1);
        node.ring.material.color.copy(node.baseColor);
      }
    }
  }

  _updateArcs(dt) {
    for (let i = this.activeArcs.length - 1; i >= 0; i -= 1) {
      const arc = this.activeArcs[i];

      if (!arc.arrived) {
        arc.progress += dt / arc.duration;

        if (arc.progress >= 1) {
          arc.progress = 1;
          arc.arrived = true;
          arc.head.visible = false;
          for (const trail of arc.trails) {
            trail.mesh.visible = false;
          }
          this._triggerNodePulse(arc.toNode, arc.isSelf);
          this._spawnArrivalHalo(arc.toNode.position, arc.isSelf);
        } else {
          // Smooth ease-in-out movement along the 3D quadratic Bézier arc
          const eased =
            arc.progress < 0.5
              ? 2 * arc.progress * arc.progress
              : 1 - Math.pow(-2 * arc.progress + 2, 2) / 2;

          arc.head.position.copy(arc.curve.getPoint(eased));

          for (const trail of arc.trails) {
            const trailT = Math.max(0, eased - trail.lag);
            trail.mesh.position.copy(arc.curve.getPoint(trailT));
            trail.mesh.visible = eased > trail.lag;
          }
        }
      } else {
        arc.fadeTime += dt;
        const remaining = Math.max(0, 1 - arc.fadeTime / arc.fadeDuration);
        arc.lineMat.opacity = (arc.isSelf ? 0.85 : 0.38) * remaining;

        if (arc.fadeTime >= arc.fadeDuration) {
          this.activeArcs.splice(i, 1);
          this._disposeArc(arc);
        }
      }
    }

    // Update expanding arrival halo rings
    for (let i = this.arrivalHalos.length - 1; i >= 0; i -= 1) {
      const halo = this.arrivalHalos[i];
      halo.elapsed += dt;
      const t = Math.min(1, halo.elapsed / halo.duration);
      const scale = 1 + t * (halo.maxScale - 1);
      halo.mesh.scale.setScalar(scale);
      halo.mesh.lookAt(this.camera.position);
      halo.material.opacity = (1 - t) * 0.75;

      if (t >= 1) {
        this.arrivalHalos.splice(i, 1);
        this.constellationGroup.remove(halo.mesh);
        halo.material.dispose();
      }
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Math.min(Math.max(deltaTime || 0.016, 0), 0.1);

    // Subtle 3D parallax sway on the constellation
    this.constellationGroup.rotation.y = Math.sin(elapsedTime * 0.22) * 0.24;
    this.constellationGroup.rotation.x = Math.cos(elapsedTime * 0.16) * 0.07;

    if (this.stars) {
      this.stars.rotation.y = elapsedTime * 0.015;
    }

    this._updateNodes(elapsedTime, dt);
    this._updateArcs(dt);

    // Back button idle rotation & hover interaction (only when scene is active)
    this.backButton.rotation.y = elapsedTime * 0.6;

    if (isActive && raycaster && !this.hud.isArchitectureOpen() && !this._isTransitioning) {
      const intersects = raycaster.intersectObject(this.backButton);
      if (intersects.length > 0) {
        if (!this.hovered) {
          this.hovered = true;
          this.targetScale = 1.5;
          document.body.style.cursor = 'pointer';
        }
      } else if (this.hovered) {
        this.hovered = false;
        this.targetScale = 1.0;
        document.body.style.cursor = 'default';
      }
    }

    this._scaleVec.set(this.targetScale, this.targetScale, this.targetScale);
    this.backButton.scale.lerp(this._scaleVec, 0.1);

    // Only render directly when drawing into HomeCube's off-screen WebGLRenderTarget.
    // When active, SceneManager renders through EffectComposer (UnrealBloomPass).
    if (!isActive) {
      renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.onExit();
    this.setPreviewMode(false);
    this.clearActiveArcs();
    this.hud.dispose();
  }
}
