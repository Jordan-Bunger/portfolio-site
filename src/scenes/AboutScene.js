import * as THREE from 'three';
import gsap from 'gsap';
import { BackButton } from '../ui/BackButton.js';
import { AboutHUD } from '../ui/AboutHUD.js';
import { ABOUT_TOPICS } from '../data/aboutTopics.js';
import { audioEngine } from '../services/audioEngine.js';

const SPHERE_RADIUS = 1.72;
const NODE_ORBIT_RADIUS = 2.08;
const LABEL_OFFSET_RADIUS = 2.34;
const IDLE_SPIN_SPEED = 0.22;
const HOVER_SPIN_SPEED = 0.035;

const COLOR_MAGENTA = new THREE.Color(0xec4899);
const COLOR_PINK_SOFT = new THREE.Color(0xf472b6);
const COLOR_PINK_HOT = new THREE.Color(0xfbcfe8);
const HALO_IDLE_COLOR = new THREE.Color(0.95, 0.32, 0.64);
const HALO_ACTIVE_COLOR = new THREE.Color(1.9, 0.68, 1.25);

function latLonToDirection(latDeg, lonDeg) {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const cosLat = Math.cos(lat);
  return new THREE.Vector3(
    cosLat * Math.sin(lon),
    Math.sin(lat),
    cosLat * Math.cos(lon)
  ).normalize();
}

function shortestAngleDelta(current, target) {
  let delta = (target - current) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export class AboutScene {
  constructor(width, height) {
    this.sceneName = 'About';
    this.parentScene = null; // Set via main.js

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.defaultCameraZ = 5.2;
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0, this.defaultCameraZ);

    // Lighting tuned for deep midnight backdrop + magenta emissive bloom
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.65);
    this.scene.add(ambientLight);

    const keyLight = new THREE.PointLight(0xf9a8d4, 1.5, 28);
    keyLight.position.set(4.5, 4.5, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x818cf8, 0.6);
    rimLight.position.set(-4, -2, -4);
    this.scene.add(rimLight);

    // Hierarchy: globeRig handles viewport framing; globeSpinGroup handles sphere + node rotation
    this.globeRig = new THREE.Group();
    this.scene.add(this.globeRig);

    this.globeSpinGroup = new THREE.Group();
    this.globeSpinGroup.rotation.order = 'XYZ';
    this.globeRig.add(this.globeSpinGroup);

    this.orbitalNodes = [];
    this.nodeHitTargets = [];
    this._disposables = [];

    this._buildAmbientStars();
    this._buildCentralGlobe();
    this._buildOrbitalNodes();

    this.backButton = new BackButton(this.scene, {
      position: new THREE.Vector3(0, -2.9, 0),
      labelOffsetY: -0.52,
    });

    this.hud = new AboutHUD(ABOUT_TOPICS, {
      onClose: () => this.clearSelection(),
      onPrev: () => this.cycleNode(-1),
      onNext: () => this.cycleNode(1),
      onSelect: (index) => this.selectNode(index),
    });

    // Interaction & animation state
    this.isSceneActive = false;
    this._isTransitioning = false;
    this.selectedNodeIndex = -1;
    this.hoveredNodeIndex = -1;
    this._hoveredLabelIndex = -1;

    this.spinState = {
      yaw: 0.28,
      pitch: 0.06,
      spinSpeed: IDLE_SPIN_SPEED,
    };

    // Dynamic label layer (mounted only while About is active)
    this.labelsLayer = null;
    this._labelCleanupFns = [];

    // Reusable scratch vectors to prevent per-frame allocations
    this._sphereWorldPos = new THREE.Vector3();
    this._nodeWorldPos = new THREE.Vector3();
    this._labelWorldPos = new THREE.Vector3();
    this._radialDir = new THREE.Vector3();
    this._toCamDir = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this._tmpColor = new THREE.Color();

    this._onKeyDown = this._handleKeyDown.bind(this);
  }

  _trackDisposable(resource) {
    if (resource && typeof resource.dispose === 'function') {
      this._disposables.push(resource);
    }
    return resource;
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
        opacity: 0.52,
        depthWrite: false,
      })
    );

    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  _buildCentralGlobe() {
    // Subtle dark inner volume gives depth cues so back-facing nodes read behind the sphere
    const coreGeo = this._trackDisposable(new THREE.SphereGeometry(SPHERE_RADIUS - 0.05, 28, 22));
    const coreMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x080c1c,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.innerCore = new THREE.Mesh(coreGeo, coreMat);
    this.globeSpinGroup.add(this.innerCore);

    // Iconic magenta wireframe sphere anchor (ready to evolve into geographic globe + timeline)
    const wireGeo = this._trackDisposable(new THREE.SphereGeometry(SPHERE_RADIUS, 28, 20));
    const wireMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0xec4899,
        wireframe: true,
        transparent: true,
        opacity: 0.44,
      })
    );
    this.sphere = new THREE.Mesh(wireGeo, wireMat);
    this.globeSpinGroup.add(this.sphere);

    // Subtle equatorial orbital track accent
    const equatorGeo = this._trackDisposable(new THREE.TorusGeometry(SPHERE_RADIUS + 0.015, 0.006, 8, 96));
    const equatorMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: 0.24,
      })
    );
    this.equatorRing = new THREE.Mesh(equatorGeo, equatorMat);
    this.equatorRing.rotation.x = Math.PI / 2;
    this.globeSpinGroup.add(this.equatorRing);
  }

  _buildOrbitalNodes() {
    const anchorGeo = this._trackDisposable(new THREE.SphereGeometry(0.036, 10, 10));
    const coreGeo = this._trackDisposable(new THREE.OctahedronGeometry(0.105, 1));
    const haloGeo = this._trackDisposable(new THREE.RingGeometry(0.155, 0.185, 32));
    const activeRingGeo = this._trackDisposable(new THREE.RingGeometry(0.225, 0.246, 36));
    const hitGeo = this._trackDisposable(new THREE.SphereGeometry(0.38, 12, 12));
    const hitMat = this._trackDisposable(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    ABOUT_TOPICS.forEach((topic, index) => {
      const localDir = latLonToDirection(topic.latDeg, topic.lonDeg);
      const surfacePos = localDir.clone().multiplyScalar(SPHERE_RADIUS);
      const orbitPos = localDir.clone().multiplyScalar(NODE_ORBIT_RADIUS);

      const assembly = new THREE.Group();
      this.globeSpinGroup.add(assembly);

      // 1. Surface anchor dot where tether meets the wireframe
      const anchorMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({
          color: 0xf472b6,
          transparent: true,
          opacity: 0.85,
        })
      );
      const anchorMesh = new THREE.Mesh(anchorGeo, anchorMat);
      anchorMesh.position.copy(surfacePos);
      assembly.add(anchorMesh);

      // 2. Thin radial tether/pin connecting surface to orbital node
      const tetherGeo = this._trackDisposable(
        new THREE.BufferGeometry().setFromPoints([
          surfacePos,
          localDir.clone().multiplyScalar(NODE_ORBIT_RADIUS - 0.08),
        ])
      );
      const tetherMat = this._trackDisposable(
        new THREE.LineBasicMaterial({
          color: COLOR_MAGENTA.clone(),
          transparent: true,
          opacity: 0.65,
        })
      );
      const tetherLine = new THREE.Line(tetherGeo, tetherMat);
      assembly.add(tetherLine);

      // 3. Node pivot placed slightly offset from sphere surface
      const nodeGroup = new THREE.Group();
      nodeGroup.position.copy(orbitPos);
      assembly.add(nodeGroup);

      // Glowing orbital node core
      const coreMat = this._trackDisposable(
        new THREE.MeshStandardMaterial({
          color: COLOR_MAGENTA.clone(),
          emissive: COLOR_MAGENTA.clone(),
          emissiveIntensity: 1.1,
          roughness: 0.25,
          metalness: 0.2,
        })
      );
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      nodeGroup.add(coreMesh);

      // Pulsing camera-facing halo ring
      const haloMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({
          color: HALO_IDLE_COLOR.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          toneMapped: false,
        })
      );
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      nodeGroup.add(haloMesh);

      // Outer bright focus ring shown on hover/selection
      const activeRingMat = this._trackDisposable(
        new THREE.MeshBasicMaterial({
          color: HALO_ACTIVE_COLOR.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          toneMapped: false,
        })
      );
      const activeRingMesh = new THREE.Mesh(activeRingGeo, activeRingMat);
      nodeGroup.add(activeRingMesh);

      // Forgiving invisible hit sphere for easy clicking/hovering
      const hitTarget = new THREE.Mesh(hitGeo, hitMat);
      hitTarget.userData = { nodeIndex: index, isInteractable: true };
      nodeGroup.add(hitTarget);
      this.nodeHitTargets.push(hitTarget);

      this.orbitalNodes.push({
        index,
        topic,
        localDir,
        latRad: THREE.MathUtils.degToRad(topic.latDeg),
        lonRad: THREE.MathUtils.degToRad(topic.lonDeg),
        assembly,
        nodeGroup,
        coreMesh,
        coreMat,
        haloMesh,
        haloMat,
        activeRingMesh,
        activeRingMat,
        tetherMat,
        anchorMat,
        hitTarget,
        hoverBlend: 0,
        activeBlend: 0,
        labelEl: null,
      });
    });
  }

  _mountNodeLabels() {
    if (this.labelsLayer) return;

    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'about-labels-layer';

    this.orbitalNodes.forEach((node) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'about-node-label';
      btn.dataset.nodeIndex = String(node.index);
      btn.setAttribute('aria-label', `Inspect ${node.topic.label}`);
      btn.innerHTML = `<span class="about-node-label__dot" aria-hidden="true"></span><span class="about-node-label__index">${node.topic.number}</span><span>${node.topic.label}</span>`;

      const onEnterLabel = () => {
        if (!this.isSceneActive || this._isTransitioning) return;
        this._hoveredLabelIndex = node.index;
      };
      const onLeaveLabel = () => {
        if (this._hoveredLabelIndex === node.index) {
          this._hoveredLabelIndex = -1;
        }
      };
      const onClickLabel = (event) => {
        event.stopPropagation();
        if (!this.isSceneActive || this._isTransitioning) return;
        this.selectNode(node.index);
      };

      btn.addEventListener('mouseenter', onEnterLabel);
      btn.addEventListener('mouseleave', onLeaveLabel);
      btn.addEventListener('focus', onEnterLabel);
      btn.addEventListener('blur', onLeaveLabel);
      btn.addEventListener('click', onClickLabel);

      this._labelCleanupFns.push(() => {
        btn.removeEventListener('mouseenter', onEnterLabel);
        btn.removeEventListener('mouseleave', onLeaveLabel);
        btn.removeEventListener('focus', onEnterLabel);
        btn.removeEventListener('blur', onLeaveLabel);
        btn.removeEventListener('click', onClickLabel);
      });

      this.labelsLayer.appendChild(btn);
      node.labelEl = btn;
    });

    document.body.appendChild(this.labelsLayer);
  }

  _unmountNodeLabels() {
    while (this._labelCleanupFns.length > 0) {
      const cleanup = this._labelCleanupFns.pop();
      try {
        cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }

    if (this.labelsLayer && this.labelsLayer.parentNode) {
      this.labelsLayer.parentNode.removeChild(this.labelsLayer);
    }
    this.labelsLayer = null;
    this._hoveredLabelIndex = -1;

    this.orbitalNodes.forEach((node) => {
      node.labelEl = null;
    });
  }

  _focusNodeRotation(node, animate = true) {
    const isMobile = this.hud.isMobileLayout(this.viewportWidth);
    // Face forward-left on desktop so the node sits prominently without hugging the left viewport edge
    const targetAzimuth = isMobile ? 0 : -0.2;
    const targetElevation = isMobile ? 0.04 : 0.08;

    const desiredYawMod = targetAzimuth - node.lonRad;
    const targetYaw =
      this.spinState.yaw + shortestAngleDelta(this.spinState.yaw, desiredYawMod);

    const yAfterYaw = Math.sin(node.latRad);
    const zAfterYaw = Math.cos(node.latRad) * Math.cos(targetAzimuth);
    const elevationAngle = Math.atan2(yAfterYaw, zAfterYaw);
    const targetPitch = THREE.MathUtils.clamp(elevationAngle - targetElevation, -0.55, 0.55);

    gsap.killTweensOf(this.spinState);

    if (animate) {
      gsap.to(this.spinState, {
        yaw: targetYaw,
        pitch: targetPitch,
        spinSpeed: 0,
        duration: 0.78,
        ease: 'power3.out',
      });
    } else {
      this.spinState.yaw = targetYaw;
      this.spinState.pitch = targetPitch;
      this.spinState.spinSpeed = 0;
    }
  }

  selectNode(index) {
    if (!this.isSceneActive || this._isTransitioning) return;
    const count = this.orbitalNodes.length;
    if (count === 0) return;

    const normalizedIndex = ((index % count) + count) % count;
    const node = this.orbitalNodes[normalizedIndex];
    if (!node) return;

    const changed = this.selectedNodeIndex !== normalizedIndex;
    this.selectedNodeIndex = normalizedIndex;

    if (changed) {
      audioEngine.playNote(node.topic.hoverFreq);
    }

    this.hud.showTopic(normalizedIndex);
    this._syncLabelClasses();
    this._focusNodeRotation(node, true);
    this.updateResponsiveFraming(true);
  }

  cycleNode(direction) {
    if (!this.isSceneActive || this._isTransitioning) return;
    const count = this.orbitalNodes.length;
    if (count === 0) return;

    if (this.selectedNodeIndex === -1) {
      this.selectNode(direction >= 0 ? 0 : count - 1);
      return;
    }

    this.selectNode(this.selectedNodeIndex + direction);
  }

  clearSelection() {
    if (this.selectedNodeIndex === -1 && !this.hud.isOpen()) return;

    this.selectedNodeIndex = -1;
    gsap.killTweensOf(this.spinState);
    this.spinState.spinSpeed = 0;

    this.hud.close();
    this._syncLabelClasses();
    this.updateResponsiveFraming(true);
  }

  _syncLabelClasses() {
    this.orbitalNodes.forEach((node) => {
      if (!node.labelEl) return;
      node.labelEl.classList.toggle('is-active', node.index === this.selectedNodeIndex);
      node.labelEl.classList.toggle('is-hovered', node.index === this.hoveredNodeIndex);
    });
  }

  _handleKeyDown(event) {
    if (!this.isSceneActive || this._isTransitioning) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.cycleNode(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.cycleNode(-1);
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

    let targetX = 0;
    let targetY = 0.2;
    let targetZ = this.defaultCameraZ;
    let backButtonY = -2.9;

    if (isMobile) {
      const requiredZWidth = 2.65 / (0.9 * aspect * tanHalfFov);
      targetZ = THREE.MathUtils.clamp(
        Math.max(5.4, requiredZWidth) + (cardOpen ? 0.95 : 0),
        5.4,
        9.6
      );
      const visibleHalfHeight = targetZ * tanHalfFov;
      targetX = 0;
      targetY = cardOpen ? visibleHalfHeight * 0.34 : 0.22;
      backButtonY = -visibleHalfHeight * 0.76;
    } else {
      const reservedRightPx = this.hud.getReservedRightWidth(width);
      const effectiveReservedPx =
        reservedRightPx > 0 ? Math.min(reservedRightPx, width * 0.44) : 0;
      const freeFraction = Math.max((width - effectiveReservedPx) / width, 0.52);

      const requiredZWidth = 2.55 / (0.86 * freeFraction * aspect * tanHalfFov);
      const requiredZHeight = 3.2 / tanHalfFov;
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
      targetY = 0.22;

      const visibleHalfHeight = targetZ * tanHalfFov;
      backButtonY = -Math.min(visibleHalfHeight * 0.74, 3.05);
    }

    gsap.killTweensOf(this.globeRig.position);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.backButton.group.position);

    if (animate) {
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
    this.selectedNodeIndex = -1;
    this.hoveredNodeIndex = -1;
    this._hoveredLabelIndex = -1;

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.globeRig.position);
    gsap.killTweensOf(this.spinState);
    gsap.killTweensOf(this.backButton.group.position);

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this.spinState.spinSpeed = IDLE_SPIN_SPEED;
    this.backButton.group.visible = true;

    this.hud.mount();
    this._mountNodeLabels();
    window.addEventListener('keydown', this._onKeyDown);

    this.updateResponsiveFraming(false);
    this.backButton.show(this.camera);
    this._updateNodeLabels();
  }

  onExit() {
    this.isSceneActive = false;
    this._isTransitioning = false;
    this.selectedNodeIndex = -1;
    this.hoveredNodeIndex = -1;
    this._hoveredLabelIndex = -1;

    window.removeEventListener('keydown', this._onKeyDown);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.globeRig.position);
    gsap.killTweensOf(this.spinState);
    gsap.killTweensOf(this.backButton.group.position);

    this._unmountNodeLabels();
    this.hud.unmount();
    this.backButton.hide();

    // Restore dead-center framing for HomeCube's off-screen render target preview
    this.globeRig.position.set(0, 0, 0);
    this.camera.position.set(0, 0, this.defaultCameraZ);
    this.spinState.spinSpeed = IDLE_SPIN_SPEED;
    document.body.style.cursor = 'default';
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();

    if (this.isSceneActive) {
      this.updateResponsiveFraming(false);
      if (this.selectedNodeIndex !== -1) {
        const activeNode = this.orbitalNodes[this.selectedNodeIndex];
        if (activeNode) {
          this._focusNodeRotation(activeNode, false);
        }
      }
      this.backButton.updateLabelPosition(this.camera);
      this._updateNodeLabels();
    }
  }

  handleEscape() {
    if (this.selectedNodeIndex !== -1 || this.hud.isOpen()) {
      this.clearSelection();
      return true;
    }
    return false;
  }

  returnHome(navigate) {
    if (this._isTransitioning || !this.parentScene) return;
    this._isTransitioning = true;

    this.hud.close();
    if (this.labelsLayer) {
      this.labelsLayer.style.opacity = '0';
      this.labelsLayer.style.pointerEvents = 'none';
    }
    this.backButton.hide();
    document.body.style.cursor = 'default';

    gsap.killTweensOf(this.camera.position);
    gsap.to(this.camera.position, {
      z: 10,
      duration: 0.75,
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

    const hits = raycaster.intersectObjects(this.nodeHitTargets, false);
    if (hits.length > 0) {
      const nodeIndex = hits[0].object.userData?.nodeIndex;
      if (Number.isInteger(nodeIndex)) {
        this.selectNode(nodeIndex);
        return;
      }
    }

    // Clicking empty space closes any open card and resumes gentle idle rotation
    if (this.selectedNodeIndex !== -1 || this.hud.isOpen()) {
      this.clearSelection();
    }
  }

  _updateNodeLabels() {
    if (!this.isSceneActive || !this.labelsLayer || this._isTransitioning) return;

    this.camera.updateMatrixWorld();
    this.globeSpinGroup.updateWorldMatrix(true, false);
    this.globeSpinGroup.getWorldPosition(this._sphereWorldPos);

    this._toCamDir.copy(this.camera.position).sub(this._sphereWorldPos).normalize();

    const width = window.innerWidth;
    const height = window.innerHeight;

    for (const node of this.orbitalNodes) {
      const labelEl = node.labelEl;
      if (!labelEl) continue;

      node.nodeGroup.getWorldPosition(this._nodeWorldPos);
      this._radialDir.copy(this._nodeWorldPos).sub(this._sphereWorldPos).normalize();

      const frontness = this._radialDir.dot(this._toCamDir);
      const isFocused =
        node.index === this.selectedNodeIndex || node.index === this.hoveredNodeIndex;

      let alpha = THREE.MathUtils.smoothstep(frontness, -0.18, 0.36);
      if (isFocused) {
        alpha = Math.max(alpha, 0.96);
      }

      // Project slightly radially outward from the node so the pill never covers the glowing core
      this._labelWorldPos
        .copy(this._sphereWorldPos)
        .addScaledVector(this._radialDir, LABEL_OFFSET_RADIUS);
      this._projVec.copy(this._labelWorldPos).project(this.camera);

      if (this._projVec.z > 1 || alpha <= 0.02) {
        labelEl.style.opacity = '0';
        labelEl.style.pointerEvents = 'none';
        continue;
      }

      const rawX = (this._projVec.x * 0.5 + 0.5) * width;
      const rawY = (-this._projVec.y * 0.5 + 0.5) * height;
      const scale = isFocused ? 1.06 : 0.92 + alpha * 0.08;

      // Softly keep visible pills within viewport horizontal safe margins so text never clips
      const halfPillW = ((labelEl.offsetWidth || 120) * scale) / 2 + 14;
      const x = THREE.MathUtils.clamp(rawX, halfPillW, Math.max(halfPillW, width - halfPillW));
      const y = THREE.MathUtils.clamp(rawY, 68, Math.max(68, height - 42));

      labelEl.style.opacity = alpha.toFixed(3);
      labelEl.style.pointerEvents = alpha > 0.36 ? 'auto' : 'none';
      labelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    }
  }

  _updateHoverAndNodes(elapsedTime, dt, raycaster, isActive) {
    let nextHovered = -1;

    if (isActive && !this._isTransitioning && !this.backButton.hovered) {
      if (this._hoveredLabelIndex !== -1) {
        nextHovered = this._hoveredLabelIndex;
      } else if (raycaster) {
        const hits = raycaster.intersectObjects(this.nodeHitTargets, false);
        if (hits.length > 0) {
          const hitIndex = hits[0].object.userData?.nodeIndex;
          if (Number.isInteger(hitIndex)) {
            nextHovered = hitIndex;
          }
        }
      }
    }

    if (nextHovered !== this.hoveredNodeIndex) {
      this.hoveredNodeIndex = nextHovered;
      if (nextHovered !== -1 && isActive) {
        audioEngine.playNote(this.orbitalNodes[nextHovered].topic.hoverFreq);
      }
      this._syncLabelClasses();
    }

    if (isActive && !this._isTransitioning) {
      document.body.style.cursor =
        this.backButton.hovered || this.hoveredNodeIndex !== -1 ? 'pointer' : 'default';
    }

    const blendStep = Math.min(1, dt * 10);

    for (const node of this.orbitalNodes) {
      const isHovered = node.index === this.hoveredNodeIndex;
      const isSelected = node.index === this.selectedNodeIndex;

      node.hoverBlend += ((isHovered ? 1 : 0) - node.hoverBlend) * blendStep;
      node.activeBlend += ((isSelected ? 1 : 0) - node.activeBlend) * blendStep;

      const emphasis = Math.max(node.hoverBlend * 0.85, node.activeBlend);

      // Gentle core spin + scale boost on hover/selection
      node.coreMesh.rotation.y += dt * (0.9 + emphasis * 1.4);
      node.coreMesh.rotation.x += dt * (0.45 + emphasis * 0.7);
      const coreScale = 1 + node.hoverBlend * 0.25 + node.activeBlend * 0.32;
      node.coreMesh.scale.setScalar(coreScale);

      node.coreMat.emissiveIntensity = 1.1 + node.hoverBlend * 0.75 + node.activeBlend * 1.1;
      node.coreMat.color.copy(COLOR_MAGENTA).lerp(COLOR_PINK_HOT, emphasis * 0.55);

      // Tether and anchor brighten subtly on interaction
      node.tetherMat.color.copy(COLOR_MAGENTA).lerp(COLOR_PINK_HOT, emphasis * 0.65);
      node.tetherMat.opacity = 0.58 + emphasis * 0.42;
      node.anchorMat.opacity = 0.75 + emphasis * 0.25;

      // Pulsing camera-facing halo ring
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 2.6 + node.index * 1.55);
      const haloScale = 1 + pulse * 0.14 + emphasis * 0.26;
      node.haloMesh.scale.setScalar(haloScale);
      node.haloMesh.lookAt(this.camera.position);
      node.haloMat.color.copy(HALO_IDLE_COLOR).lerp(HALO_ACTIVE_COLOR, emphasis);
      node.haloMat.opacity = 0.34 + pulse * 0.24 + emphasis * 0.4;

      // Secondary active/hover focus ring
      const outerScale = 1 + (1 - pulse) * 0.08 + node.activeBlend * 0.16;
      node.activeRingMesh.scale.setScalar(outerScale);
      node.activeRingMesh.lookAt(this.camera.position);
      node.activeRingMat.opacity = emphasis * 0.78;
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive = true) {
    const dt = Math.min(Math.max(deltaTime || 0.016, 0), 0.1);

    // Idle rotation when no node is locked in focus; gently slows when hovering a node
    if (!isActive || this.selectedNodeIndex === -1) {
      const targetSpeed =
        isActive && this.hoveredNodeIndex !== -1 ? HOVER_SPIN_SPEED : IDLE_SPIN_SPEED;
      this.spinState.spinSpeed +=
        (targetSpeed - this.spinState.spinSpeed) * Math.min(1, dt * 6);
      this.spinState.yaw += this.spinState.spinSpeed * dt;

      const idlePitch = Math.sin(elapsedTime * 0.42) * 0.14;
      this.spinState.pitch += (idlePitch - this.spinState.pitch) * Math.min(1, dt * 2.5);
    }

    this.globeSpinGroup.rotation.y = this.spinState.yaw;
    this.globeSpinGroup.rotation.x = this.spinState.pitch;

    if (this.stars) {
      this.stars.rotation.y = elapsedTime * 0.014;
    }

    // Back button updates first so hover priority stays clean
    const canInteractBack = isActive && !this._isTransitioning;
    this.backButton.update(dt, this.camera, raycaster, isActive, canInteractBack);

    this._updateHoverAndNodes(elapsedTime, dt, raycaster, isActive);

    if (isActive) {
      this._updateNodeLabels();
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
