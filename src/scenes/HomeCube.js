import * as THREE from 'three';
import gsap from 'gsap';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { visitorStream } from '../services/visitorStream.js';

const PORTAL_EDGE_IDLE_OPACITY = 0.78;
const PORTAL_EDGE_HOVER_OPACITY = 1.0;

function createSphereRimGeometry(radius) {
  const segs = 56;
  const pts = [];
  for (let i = 0; i < segs; i += 1) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a0) * radius, Math.sin(a0) * radius, 0));
    pts.push(new THREE.Vector3(Math.cos(a1) * radius, Math.sin(a1) * radius, 0));
    pts.push(new THREE.Vector3(Math.cos(a0) * radius, 0, Math.sin(a0) * radius));
    pts.push(new THREE.Vector3(Math.cos(a1) * radius, 0, Math.sin(a1) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export class HomeCube {
  constructor(
    width,
    height,
    aboutScene,
    contactScene,
    visitorsScene = null,
    hypergraphScene = null
  ) {
    this.sceneName = 'Home';

    // 1. Store child scenes
    this.aboutScene = aboutScene;
    this.contactScene = contactScene;
    this.visitorsScene = visitorsScene;
    this.hypergraphScene = hypergraphScene;

    // 2. Initialize scene & camera on deep midnight backdrop
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.baseCameraZ = 6.2;
    this.camera = new THREE.PerspectiveCamera(
      70,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );

    // 3. Balanced studio lighting so textured portals + translucent Venn spheres pop against #060913
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.76);
    this.scene.add(ambientLight);

    const keyLight = new THREE.PointLight(0xffffff, 1.45);
    keyLight.position.set(5, 6, 7);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.62);
    rimLight.position.set(-4, -2, -3);
    this.scene.add(rimLight);

    // Subtle 3D tetrahedral constellation guide wires linking apex to lower triangle
    this._buildPyramidGuides();

    // 4. About Scene Portal — Lower-Left of 3D Pyramid (Cube, magenta #ec4899)
    this.aboutRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const cubeGeo = new THREE.BoxGeometry(1.42, 1.42, 1.42);
    const cubeMat = new THREE.MeshStandardMaterial({
      map: this.aboutRenderTarget.texture,
      roughness: 0.44,
      metalness: 0.12,
    });
    this.cube = new THREE.Mesh(cubeGeo, cubeMat);
    this.cube.position.set(-2.55, -0.78, 0.25);
    this._setupPolyPortalMeta(this.cube, {
      geometry: cubeGeo,
      targetScene: this.aboutScene,
      name: 'About',
      slug: 'about',
      accentHex: 0xec4899,
      hoverEmissiveHex: 0x3b0c27,
      hoverFreq: NOTE_FREQUENCIES.ABOUT,
      labelOffsetY: -1.42,
    });
    this.scene.add(this.cube);

    // 5. Contact Scene Portal — Lower-Center Forward Vertex (Icosahedron, indigo #818cf8)
    this.contactRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const icosaGeo = new THREE.IcosahedronGeometry(0.92, 0);
    const icosaMat = new THREE.MeshStandardMaterial({
      map: this.contactRenderTarget.texture,
      roughness: 0.44,
      metalness: 0.12,
    });
    this.icosa = new THREE.Mesh(icosaGeo, icosaMat);
    this.icosa.position.set(0, -1.06, 0.62);
    this._setupPolyPortalMeta(this.icosa, {
      geometry: icosaGeo,
      targetScene: this.contactScene,
      name: 'Contact',
      slug: 'contact',
      accentHex: 0x818cf8,
      hoverEmissiveHex: 0x1e1d4b,
      hoverFreq: NOTE_FREQUENCIES.CONTACT,
      labelOffsetY: -1.36,
    });
    this.scene.add(this.icosa);

    // 6. Visitors Scene Portal — Lower-Right of 3D Pyramid (Dodecahedron, cyan #22d3ee)
    this.visitorsRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const visitorsGeo = new THREE.DodecahedronGeometry(0.92, 0);
    const visitorsMat = new THREE.MeshStandardMaterial({
      map: this.visitorsRenderTarget.texture,
      roughness: 0.44,
      metalness: 0.12,
    });
    this.visitorsPortal = new THREE.Mesh(visitorsGeo, visitorsMat);
    this.visitorsPortal.position.set(2.55, -0.78, 0.25);
    this._setupPolyPortalMeta(this.visitorsPortal, {
      geometry: visitorsGeo,
      targetScene: this.visitorsScene,
      name: 'Visitors',
      slug: 'visitors',
      accentHex: 0x22d3ee,
      hoverEmissiveHex: 0x083344,
      hoverFreq: NOTE_FREQUENCIES.VISITORS,
      labelOffsetY: -1.42,
    });
    this.scene.add(this.visitorsPortal);

    // 7. Hypergraphs Scene Portal — Upper Apex of 3D Pyramid (Translucent 2-Sphere Venn!)
    this.hypergraphsRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    this.hypergraphsPortal = this._buildHypergraphsVennPortal();
    this.hypergraphsPortal.position.set(0, 1.56, -0.32);
    this.scene.add(this.hypergraphsPortal);

    this.interactables = [
      this.cube,
      this.icosa,
      this.visitorsPortal,
      this.hypergraphsPortal,
    ];
    this._isTransitioning = false;
    this._isActive = false;
    this._scaleVec = new THREE.Vector3(1, 1, 1);
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this._buildPortalLabels();
    this.updateResponsiveFraming();
  }

  _buildPyramidGuides() {
    const apex = new THREE.Vector3(0, 1.56, -0.32);
    const left = new THREE.Vector3(-2.55, -0.78, 0.25);
    const center = new THREE.Vector3(0, -1.06, 0.62);
    const right = new THREE.Vector3(2.55, -0.78, 0.25);

    const pts = [
      apex, left,
      apex, center,
      apex, right,
      left, center,
      center, right,
      left, right,
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0x1e3a5f,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const guides = new THREE.LineSegments(geo, mat);
    guides.raycast = () => {};
    this.scene.add(guides);
  }

  _buildHypergraphsVennPortal() {
    const group = new THREE.Group();
    const sphereGeo = new THREE.SphereGeometry(0.76, 30, 22);
    const rimGeo = createSphereRimGeometry(0.768);

    const redBase = new THREE.Color(0xff2a5f);
    const redHover = redBase.clone().multiplyScalar(1.65);
    const blueBase = new THREE.Color(0x00b4ff);
    const blueHover = blueBase.clone().multiplyScalar(1.65);

    // Fruit-punch red translucent sphere (left) textured with live HypergraphScene preview
    const leftMat = new THREE.MeshPhysicalMaterial({
      map: this.hypergraphsRenderTarget.texture,
      color: 0xff6b8f,
      emissive: new THREE.Color(0x3a0718),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: 0.65,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const leftSphere = new THREE.Mesh(sphereGeo, leftMat);
    leftSphere.position.set(-0.42, 0, 0);
    leftSphere.renderOrder = 3;
    group.add(leftSphere);

    const leftRimMat = new THREE.LineBasicMaterial({
      color: redBase.clone(),
      transparent: true,
      opacity: PORTAL_EDGE_IDLE_OPACITY,
      toneMapped: false,
    });
    const leftRim = new THREE.LineSegments(rimGeo, leftRimMat);
    leftRim.position.copy(leftSphere.position);
    leftRim.raycast = () => {};
    group.add(leftRim);

    // Freeze-pop blue translucent sphere (right) textured with live HypergraphScene preview
    const rightMat = new THREE.MeshPhysicalMaterial({
      map: this.hypergraphsRenderTarget.texture,
      color: 0x5ccdff,
      emissive: new THREE.Color(0x06253b),
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: 0.65,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rightSphere = new THREE.Mesh(sphereGeo, rightMat);
    rightSphere.position.set(0.42, 0, 0);
    rightSphere.renderOrder = 4;
    group.add(rightSphere);

    const rightRimMat = new THREE.LineBasicMaterial({
      color: blueBase.clone(),
      transparent: true,
      opacity: PORTAL_EDGE_IDLE_OPACITY,
      toneMapped: false,
    });
    const rightRim = new THREE.LineSegments(rimGeo, rightRimMat);
    rightRim.position.copy(rightSphere.position);
    rightRim.raycast = () => {};
    group.add(rightRim);

    // Subtle central metallic grey intersection vertex + lens halo
    const centerDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.6,
        metalness: 0.6,
        roughness: 0.28,
      })
    );
    centerDot.raycast = () => {};
    group.add(centerDot);

    group.userData = {
      isPortalRoot: true,
      isInteractable: true,
      targetScene: this.hypergraphScene,
      name: 'Hypergraphs',
      slug: 'hypergraphs',
      hoverFreq: NOTE_FREQUENCIES.HYPERGRAPHS,
      labelOffsetY: -1.24,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      labelEl: null,
      updateHoverVisual: (hovered, blend) => {
        leftMat.emissiveIntensity = 0.55 + blend * 0.95;
        rightMat.emissiveIntensity = 0.55 + blend * 0.95;
        leftMat.opacity = 0.78 + blend * 0.14;
        rightMat.opacity = 0.78 + blend * 0.14;
        leftRimMat.color.copy(redBase).lerp(redHover, blend);
        rightRimMat.color.copy(blueBase).lerp(blueHover, blend);
        leftRimMat.opacity =
          PORTAL_EDGE_IDLE_OPACITY +
          (PORTAL_EDGE_HOVER_OPACITY - PORTAL_EDGE_IDLE_OPACITY) * blend;
        rightRimMat.opacity = leftRimMat.opacity;
      },
    };

    return group;
  }

  _setupPolyPortalMeta(
    mesh,
    {
      geometry,
      targetScene,
      name,
      slug,
      accentHex,
      hoverEmissiveHex,
      hoverFreq,
      labelOffsetY = -1.45,
    }
  ) {
    const baseEdgeColor = new THREE.Color(accentHex);
    const hoverEdgeColor = baseEdgeColor.clone().multiplyScalar(1.65);

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: baseEdgeColor.clone(),
      transparent: true,
      opacity: PORTAL_EDGE_IDLE_OPACITY,
      toneMapped: false,
    });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMaterial);
    edges.scale.setScalar(1.005);
    edges.raycast = () => {};
    mesh.add(edges);

    mesh.userData = {
      isPortalRoot: true,
      isInteractable: true,
      targetScene,
      name,
      slug,
      hoverFreq,
      hoverEmissiveHex,
      labelOffsetY,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      edgeMaterial,
      baseEdgeColor,
      hoverEdgeColor,
      labelEl: null,
      updateHoverVisual: (hovered, blend) => {
        mesh.material.emissive.setHex(hovered ? hoverEmissiveHex : 0x000000);
        edgeMaterial.color.copy(baseEdgeColor).lerp(hoverEdgeColor, blend);
        edgeMaterial.opacity =
          PORTAL_EDGE_IDLE_OPACITY +
          (PORTAL_EDGE_HOVER_OPACITY - PORTAL_EDGE_IDLE_OPACITY) * blend;
      },
    };
  }

  _resolvePortalRoot(object) {
    let cur = object;
    while (cur) {
      if (cur.userData?.isPortalRoot) return cur;
      cur = cur.parent;
    }
    return null;
  }

  _buildPortalLabels() {
    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'scene-labels-layer';
    this.labelsLayer.hidden = true;

    const isLive = visitorStream.getTelemetry().mode === 'live';

    for (const portal of this.interactables) {
      const label = document.createElement('div');
      label.className = `portal-label portal-label--${portal.userData.slug}`;

      if (portal.userData.name === 'Visitors' && isLive) {
        label.innerHTML = `<span class="portal-label__live-dot" aria-hidden="true"></span><span>VISITORS &middot; LIVE</span>`;
      } else {
        label.textContent = portal.userData.name.toUpperCase();
      }

      this.labelsLayer.appendChild(label);
      portal.userData.labelEl = label;
    }

    document.body.appendChild(this.labelsLayer);
  }

  _syncVisitorsLabelMode() {
    const isLive = visitorStream.getTelemetry().mode === 'live';
    const labelEl = this.visitorsPortal?.userData?.labelEl;
    if (!labelEl) return;

    if (isLive) {
      labelEl.innerHTML = `<span class="portal-label__live-dot" aria-hidden="true"></span><span>VISITORS &middot; LIVE</span>`;
    } else {
      labelEl.textContent = 'VISITORS';
    }
  }

  _updatePortalLabels() {
    if (!this._isActive || !this.labelsLayer || this.labelsLayer.hidden) return;

    this.camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;

    for (const portal of this.interactables) {
      const labelEl = portal.userData.labelEl;
      if (!labelEl) continue;

      portal.getWorldPosition(this._worldPos);
      this._projVec.set(
        this._worldPos.x,
        this._worldPos.y + (portal.userData.labelOffsetY ?? -1.42),
        this._worldPos.z
      );
      this._projVec.project(this.camera);

      if (this._projVec.z > 1 || this._isTransitioning) {
        labelEl.style.opacity = '0';
        continue;
      }

      const x = (this._projVec.x * 0.5 + 0.5) * width;
      const y = (-this._projVec.y * 0.5 + 0.5) * height;
      labelEl.style.opacity = '1';
      labelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
    }
  }

  updateResponsiveFraming() {
    const width = Math.max(this.viewportWidth || window.innerWidth, 1);
    const height = Math.max(this.viewportHeight || window.innerHeight, 1);
    const aspect = Math.max(width / height, 0.35);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    // Pyramid spans x=-3.65..+3.65, y=-2.45..+2.55 + breathing room for top header & bottom GlobalNavDock
    const requiredHalfWidth = 4.45;
    const requiredHalfHeight = 3.55;
    const zForWidth = requiredHalfWidth / (aspect * tanHalfFov);
    const zForHeight = requiredHalfHeight / tanHalfFov;

    this.baseCameraZ = THREE.MathUtils.clamp(
      Math.max(5.8, zForWidth, zForHeight),
      5.8,
      15.2
    );

    if (!this._isTransitioning) {
      // Slight upward look-center keeps pyramid comfortably clear of the bottom persistent 3D Nav Dock
      this.camera.position.set(0, -0.05, this.baseCameraZ);
      this.camera.lookAt(0, -0.05, 0);
      this.camera.updateMatrixWorld();
      this._updatePortalLabels();
    }
  }

  _resetHoverState(obj) {
    obj.userData.isHovered = false;
    obj.userData.targetScale = 1.0;
    obj.userData.updateHoverVisual?.(false, 0);
    obj.userData.labelEl?.classList.remove('is-hovered');
  }

  onEnter() {
    this._isActive = true;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);

    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.camera.aspect = this.viewportWidth / Math.max(this.viewportHeight, 1);
    this.camera.updateProjectionMatrix();

    this.interactables.forEach((obj) => {
      obj.userData.isInteractable = true;
      this._resetHoverState(obj);
    });

    this._syncVisitorsLabelMode();
    this.labelsLayer.hidden = false;
    this.updateResponsiveFraming();
    this.visitorsScene?.setPreviewMode?.(true);
  }

  onExit() {
    this._isActive = false;
    this._isTransitioning = false;
    gsap.killTweensOf(this.camera.position);
    this.visitorsScene?.setPreviewMode?.(false);
    document.body.style.cursor = 'default';
    this.labelsLayer.hidden = true;

    this.interactables.forEach((obj) => {
      this._resetHoverState(obj);
    });
  }

  resize(width, height) {
    this.viewportWidth = Math.max(width, 1);
    this.viewportHeight = Math.max(height, 1);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.camera.updateProjectionMatrix();
    this.updateResponsiveFraming();
  }

  onClick(raycaster, navigate) {
    if (!raycaster || this._isTransitioning) return;
    const intersects = raycaster.intersectObjects(this.interactables, true);

    if (intersects.length > 0) {
      const clickedObj = this._resolvePortalRoot(intersects[0].object);
      if (!clickedObj || !clickedObj.userData.isInteractable || !clickedObj.userData.targetScene) {
        return;
      }

      audioEngine.unlock();
      audioEngine.playNote(clickedObj.userData.hoverFreq, { fromGesture: true });

      this._isTransitioning = true;
      document.body.style.cursor = 'default';
      this.interactables.forEach((obj) => {
        obj.userData.isInteractable = false;
        obj.userData.labelEl?.classList.remove('is-hovered');
        if (obj.userData.labelEl) {
          obj.userData.labelEl.style.opacity = '0';
        }
      });

      const targetPos = new THREE.Vector3();
      clickedObj.getWorldPosition(targetPos);

      const lookTarget = { x: 0, y: -0.05, z: 0 };
      gsap.killTweensOf(this.camera.position);

      const timeline = gsap.timeline({
        onComplete: () => {
          navigate(clickedObj.userData.targetScene);
          this.camera.position.set(0, -0.05, this.baseCameraZ);
          this.camera.lookAt(0, -0.05, 0);
          this._isTransitioning = false;
          this.interactables.forEach((obj) => {
            obj.userData.isInteractable = true;
          });
        },
      });

      timeline.to(
        this.camera.position,
        {
          x: targetPos.x,
          y: targetPos.y,
          z: targetPos.z + 1.45,
          duration: 0.78,
          ease: 'power2.inOut',
        },
        0
      );

      timeline.to(
        lookTarget,
        {
          x: targetPos.x,
          y: targetPos.y,
          z: targetPos.z,
          duration: 0.78,
          ease: 'power2.inOut',
          onUpdate: () => {
            this.camera.lookAt(lookTarget.x, lookTarget.y, lookTarget.z);
          },
        },
        0
      );
    }
  }

  update(elapsedTime, deltaTime, renderer, raycaster, isActive) {
    const dt = Number.isFinite(deltaTime) ? THREE.MathUtils.clamp(deltaTime, -0.1, 0.1) : 0.016;
    const uiDt = Math.max(Math.abs(dt), 0.016);

    if (isActive) {
      // 1. Render About to its texture
      renderer.setRenderTarget(this.aboutRenderTarget);
      renderer.clear();
      this.aboutScene.update(elapsedTime, deltaTime, renderer, null, false);

      // 2. Render Contact to its texture
      renderer.setRenderTarget(this.contactRenderTarget);
      renderer.clear();
      this.contactScene.update(elapsedTime, deltaTime, renderer, null, false);

      // 3. Render Visitors to its texture
      if (this.visitorsScene) {
        renderer.setRenderTarget(this.visitorsRenderTarget);
        renderer.clear();
        this.visitorsScene.update(elapsedTime, deltaTime, renderer, null, false);
      }

      // 4. Render Hypergraphs to its live Venn portal texture
      if (this.hypergraphScene) {
        renderer.setRenderTarget(this.hypergraphsRenderTarget);
        renderer.clear();
        this.hypergraphScene.update(elapsedTime, deltaTime, renderer, null, false);
      }

      // 5. Restore main output (SceneManager renders via EffectComposer)
      renderer.setRenderTarget(null);
    }

    // Continuous idle rotation across all 4 tetrahedral portals
    this.cube.rotation.x = elapsedTime * 0.2;
    this.cube.rotation.y = elapsedTime * 0.3;
    this.icosa.rotation.x = elapsedTime * -0.15;
    this.icosa.rotation.y = elapsedTime * -0.25;
    this.visitorsPortal.rotation.x = elapsedTime * 0.18;
    this.visitorsPortal.rotation.y = elapsedTime * -0.22;
    this.hypergraphsPortal.rotation.y = elapsedTime * 0.34;
    this.hypergraphsPortal.rotation.x = Math.sin(elapsedTime * 0.5) * 0.18;

    let isAnythingHovered = false;

    if (raycaster && !this._isTransitioning) {
      const intersects = raycaster.intersectObjects(this.interactables, true);

      if (intersects.length > 0) {
        const hoveredObj = this._resolvePortalRoot(intersects[0].object);
        if (hoveredObj) {
          isAnythingHovered = true;

          this.interactables.forEach((obj) => {
            if (obj === hoveredObj) {
              if (!obj.userData.isHovered) {
                obj.userData.isHovered = true;
                obj.userData.targetScale = 1.18;
                obj.userData.labelEl?.classList.add('is-hovered');
                audioEngine.playNote(obj.userData.hoverFreq);
              }
            } else if (obj.userData.isHovered) {
              this._resetHoverState(obj);
            }
          });
        }
      }
    }

    if (!isAnythingHovered) {
      this.interactables.forEach((obj) => {
        if (obj.userData.isHovered) {
          this._resetHoverState(obj);
        }
      });
    }

    if (isActive && !this._isTransitioning && raycaster) {
      document.body.style.cursor = isAnythingHovered ? 'pointer' : 'default';
    }

    // Smooth scale & edge glow transitions
    const blendStep = Math.min(1, uiDt * 10);
    this.interactables.forEach((obj) => {
      const s = obj.userData.targetScale || 1.0;
      this._scaleVec.set(s, s, s);
      obj.scale.lerp(this._scaleVec, 0.12);

      const targetBlend = obj.userData.isHovered ? 1 : 0;
      obj.userData.hoverBlend += (targetBlend - obj.userData.hoverBlend) * blendStep;
      obj.userData.updateHoverVisual?.(obj.userData.isHovered, obj.userData.hoverBlend);
    });

    if (isActive) {
      this._updatePortalLabels();
    }
  }
}
