import * as THREE from 'three';
import gsap from 'gsap';
import { audioEngine, NOTE_FREQUENCIES } from '../services/audioEngine.js';
import { visitorStream } from '../services/visitorStream.js';

const PORTAL_EDGE_IDLE_OPACITY = 0.78;
const PORTAL_EDGE_HOVER_OPACITY = 1.0;
const PORTAL_LABEL_OFFSET_Y = -1.72;

export class HomeCube {
  constructor(width, height, foyerScene, contactScene, visitorsScene = null) {
    this.sceneName = 'Home';

    // 1. Store child scenes
    this.foyerScene = foyerScene;
    this.contactScene = contactScene;
    this.visitorsScene = visitorsScene;

    // 2. Initialize scene & camera on deep midnight backdrop
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);

    this.viewportWidth = Math.max(width || window.innerWidth, 1);
    this.viewportHeight = Math.max(height || window.innerHeight, 1);
    this.baseCameraZ = 5.0;
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.viewportWidth / this.viewportHeight,
      0.1,
      100
    );

    // 3. Balanced lighting so textured portals stay legible against #060913
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.72);
    this.scene.add(ambientLight);

    const keyLight = new THREE.PointLight(0xffffff, 1.35);
    keyLight.position.set(5, 5, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rimLight.position.set(-4, -2, -3);
    this.scene.add(rimLight);

    // 4. About Scene Portal (Cube — magenta #ec4899)
    this.foyerRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const cubeGeo = new THREE.BoxGeometry(1.55, 1.55, 1.55);
    const cubeMat = new THREE.MeshStandardMaterial({
      map: this.foyerRenderTarget.texture,
      roughness: 0.45,
      metalness: 0.12,
    });
    this.cube = new THREE.Mesh(cubeGeo, cubeMat);
    this.cube.position.set(-2.7, 0, 0);
    this._setupPortalMeta(this.cube, {
      geometry: cubeGeo,
      targetScene: this.foyerScene,
      name: 'About',
      slug: 'about',
      accentHex: 0xec4899,
      hoverEmissiveHex: 0x3b0c27,
      hoverFreq: NOTE_FREQUENCIES.ABOUT,
    });
    this.scene.add(this.cube);

    // 5. Contact Scene Portal (Icosahedron — indigo/violet #818cf8)
    this.contactRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const icosaGeo = new THREE.IcosahedronGeometry(1.0, 0);
    const icosaMat = new THREE.MeshStandardMaterial({
      map: this.contactRenderTarget.texture,
      roughness: 0.45,
      metalness: 0.12,
    });
    this.icosa = new THREE.Mesh(icosaGeo, icosaMat);
    this.icosa.position.set(0, 0, 0);
    this._setupPortalMeta(this.icosa, {
      geometry: icosaGeo,
      targetScene: this.contactScene,
      name: 'Contact',
      slug: 'contact',
      accentHex: 0x818cf8,
      hoverEmissiveHex: 0x1e1d4b,
      hoverFreq: NOTE_FREQUENCIES.CONTACT,
    });
    this.scene.add(this.icosa);

    // 6. Visitors Scene Portal (Dodecahedron — cyan #22d3ee)
    this.visitorsRenderTarget = new THREE.WebGLRenderTarget(1024, 1024);
    const visitorsGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const visitorsMat = new THREE.MeshStandardMaterial({
      map: this.visitorsRenderTarget.texture,
      roughness: 0.45,
      metalness: 0.12,
    });
    this.visitorsPortal = new THREE.Mesh(visitorsGeo, visitorsMat);
    this.visitorsPortal.position.set(2.7, 0, 0);
    this._setupPortalMeta(this.visitorsPortal, {
      geometry: visitorsGeo,
      targetScene: this.visitorsScene,
      name: 'Visitors',
      slug: 'visitors',
      accentHex: 0x22d3ee,
      hoverEmissiveHex: 0x083344,
      hoverFreq: NOTE_FREQUENCIES.VISITORS,
    });
    this.scene.add(this.visitorsPortal);

    this.interactables = [this.cube, this.icosa, this.visitorsPortal];
    this._isTransitioning = false;
    this._isActive = false;
    this._scaleVec = new THREE.Vector3(1, 1, 1);
    this._projVec = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();

    this._buildPortalLabels();
    this.updateResponsiveFraming();
  }

  _setupPortalMeta(
    mesh,
    { geometry, targetScene, name, slug, accentHex, hoverEmissiveHex, hoverFreq }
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
      isInteractable: true,
      targetScene,
      name,
      slug,
      hoverFreq,
      hoverEmissiveHex,
      isHovered: false,
      targetScale: 1.0,
      hoverBlend: 0,
      edgeMaterial,
      baseEdgeColor,
      hoverEdgeColor,
      labelEl: null,
    };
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
        this._worldPos.y + PORTAL_LABEL_OFFSET_Y,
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

    // Span x=-2.7..+2.7 plus rotated portal radius and comfortable breathing room
    const requiredHalfWidth = 4.45;
    const requiredHalfHeight = 2.65;
    const zForWidth = requiredHalfWidth / (aspect * tanHalfFov);
    const zForHeight = requiredHalfHeight / tanHalfFov;

    this.baseCameraZ = THREE.MathUtils.clamp(
      Math.max(5.0, zForWidth, zForHeight),
      5.0,
      14.0
    );

    if (!this._isTransitioning) {
      this.camera.position.set(0, 0, this.baseCameraZ);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      this._updatePortalLabels();
    }
  }

  _resetHoverState(obj) {
    obj.userData.isHovered = false;
    obj.userData.targetScale = 1.0;
    obj.material.emissive.setHex(0x000000);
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
    const intersects = raycaster.intersectObjects(this.interactables, false);

    if (intersects.length > 0) {
      const clickedObj = intersects[0].object;
      if (!clickedObj.userData.isInteractable || !clickedObj.userData.targetScene) {
        return;
      }

      this._isTransitioning = true;
      document.body.style.cursor = 'default';
      this.interactables.forEach((obj) => {
        obj.userData.isInteractable = false;
        obj.userData.labelEl?.classList.remove('is-hovered');
        if (obj.userData.labelEl) {
          obj.userData.labelEl.style.opacity = '0';
        }
      });

      // Compute the clicked portal's actual world position so camera flies directly into it
      const targetPos = new THREE.Vector3();
      clickedObj.getWorldPosition(targetPos);

      const lookTarget = { x: 0, y: 0, z: 0 };
      gsap.killTweensOf(this.camera.position);

      const timeline = gsap.timeline({
        onComplete: () => {
          navigate(clickedObj.userData.targetScene);
          this.camera.position.set(0, 0, this.baseCameraZ);
          this.camera.lookAt(0, 0, 0);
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
          duration: 0.8,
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
          duration: 0.8,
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
    const dt = Math.min(Math.max(deltaTime || 0.016, 0), 0.1);

    if (isActive) {
      // 1. Render About (Foyer) to its texture
      renderer.setRenderTarget(this.foyerRenderTarget);
      renderer.clear();
      this.foyerScene.update(elapsedTime, deltaTime, renderer, null, false);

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

      // 4. Restore main output (SceneManager renders via EffectComposer)
      renderer.setRenderTarget(null);
    }

    // Continuous idle rotation
    this.cube.rotation.x = elapsedTime * 0.2;
    this.cube.rotation.y = elapsedTime * 0.3;
    this.icosa.rotation.x = elapsedTime * -0.15;
    this.icosa.rotation.y = elapsedTime * -0.25;
    this.visitorsPortal.rotation.x = elapsedTime * 0.18;
    this.visitorsPortal.rotation.y = elapsedTime * -0.22;

    let isAnythingHovered = false;

    if (raycaster && !this._isTransitioning) {
      const intersects = raycaster.intersectObjects(this.interactables, false);

      if (intersects.length > 0) {
        const hoveredObj = intersects[0].object;
        isAnythingHovered = true;

        this.interactables.forEach((obj) => {
          if (obj === hoveredObj) {
            if (!obj.userData.isHovered) {
              obj.userData.isHovered = true;
              obj.userData.targetScale = 1.18;
              obj.material.emissive.setHex(obj.userData.hoverEmissiveHex);
              obj.userData.labelEl?.classList.add('is-hovered');
              audioEngine.playNote(obj.userData.hoverFreq);
            }
          } else if (obj.userData.isHovered) {
            this._resetHoverState(obj);
          }
        });
      }
    }

    if (!isAnythingHovered) {
      this.interactables.forEach((obj) => {
        if (obj.userData.isHovered) {
          this._resetHoverState(obj);
        }
      });
    }

    if (isActive && !this._isTransitioning) {
      document.body.style.cursor = isAnythingHovered ? 'pointer' : 'default';
    }

    // Smooth scale & edge glow transitions
    const blendStep = Math.min(1, dt * 10);
    this.interactables.forEach((obj) => {
      const s = obj.userData.targetScale || 1.0;
      this._scaleVec.set(s, s, s);
      obj.scale.lerp(this._scaleVec, 0.12);

      const targetBlend = obj.userData.isHovered ? 1 : 0;
      obj.userData.hoverBlend += (targetBlend - obj.userData.hoverBlend) * blendStep;

      obj.userData.edgeMaterial.color
        .copy(obj.userData.baseEdgeColor)
        .lerp(obj.userData.hoverEdgeColor, obj.userData.hoverBlend);
      obj.userData.edgeMaterial.opacity =
        PORTAL_EDGE_IDLE_OPACITY +
        (PORTAL_EDGE_HOVER_OPACITY - PORTAL_EDGE_IDLE_OPACITY) * obj.userData.hoverBlend;
    });

    // Keep monospace portal labels pixel-locked beneath each 3D portal
    if (isActive) {
      this._updatePortalLabels();
    }
  }
}
