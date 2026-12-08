/**
 * Reusable Live-Camera 3D Droste Strange-Loop Portal Mechanic (v2)
 *
 * Inspired by HomeCube.js's affine self-similarity (`P_rec + s * C` with
 * exponential trajectory `u(t) = (1 - s^t) / (1 - s)`), upgraded with:
 *  - Live offscreen `WebGLRenderTarget` portal cameras showing the actual real-time
 *    basin, caustics, and active entities inside each portal lens (always restores
 *    `renderer.setRenderTarget(null)` so SceneManager remains sole EffectComposer owner).
 *  - Droste Momentum Buff (6.5s) empowering Plunge Slams to shatter Sentinel armor.
 *  - Depth-2 Strange-Loop Resonance Cache unlocked by chaining two loops back-to-back.
 *  - Hostile Portal Lure: lunging ShardStalkers that enter the ring are folded through
 *    and ejected staggered out the paired upper aperture!
 */

import * as THREE from 'three';

export class DrosteFluidPortal {
  constructor({
    entryPos = new THREE.Vector3(-7.6, -2.4, 3.2),
    exitPos = new THREE.Vector3(0.0, 9.2, -8.2),
    radius = 2.35,
    scaleFactor = 0.14,
    onTraverse = null,
    onEnemyLured = null,
    onCacheUnlocked = null,
  } = {}) {
    this.entryPos = entryPos.clone();
    this.exitPos = exitPos.clone();
    this.radius = radius;
    this.scaleFactor = scaleFactor;
    this.onTraverse = typeof onTraverse === 'function' ? onTraverse : null;
    this.onEnemyLured = typeof onEnemyLured === 'function' ? onEnemyLured : null;
    this.onCacheUnlocked = typeof onCacheUnlocked === 'function' ? onCacheUnlocked : null;

    this.group = new THREE.Group();
    this.loopDepth = 0;
    this.chainCount = 0;
    this.momentumTimer = 0;
    this.momentumDuration = 6.5;
    this.cacheUnlocked = false;
    this.cacheCollected = false;

    this.cooldown = 0;
    this.foldActive = false;
    this.foldT = 0;
    this.foldDuration = 0.5;
    this.foldDirection = 'up'; // 'up' | 'down'

    this._foldStartPos = new THREE.Vector3();
    this._foldEndPos = new THREE.Vector3();
    this._foldExitVelocity = new THREE.Vector3();
    this._enemyCooldowns = new Map();

    // Live offscreen RenderTargets & virtual portal cameras
    this.entryRT = new THREE.WebGLRenderTarget(512, 512);
    this.exitRT = new THREE.WebGLRenderTarget(512, 512);
    this.portalCam = new THREE.PerspectiveCamera(68, 1, 0.25, 110);

    this._buildPortalAperture(this.entryPos, true, this.entryRT.texture);
    this._buildPortalAperture(this.exitPos, false, this.exitRT.texture);
    this._buildRecursiveLinkCurve();
    this._buildResonanceCache();
  }

  _buildPortalAperture(pos, isEntry, liveTexture) {
    const holder = new THREE.Group();
    holder.position.copy(pos);

    const primaryColor = isEntry ? 0x22f3e8 : 0xa78bfa;
    const secondaryColor = isEntry ? 0x38bdf8 : 0xf472b6;

    // Outer bioluminescent silicate torus
    const outerMat = new THREE.MeshBasicMaterial({
      color: primaryColor,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(this.radius, 0.09, 12, 64),
      outerMat
    );
    holder.add(outerRing);

    // Inner counter-rotating harmonic ring
    const innerMat = new THREE.MeshBasicMaterial({
      color: secondaryColor,
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
    });
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(this.radius * 0.87, 0.04, 10, 56),
      innerMat
    );
    holder.add(innerRing);

    // Live camera-fed circular portal lens!
    const lensMat = new THREE.MeshBasicMaterial({
      map: liveTexture,
      color: isEntry ? 0xdffeff : 0xf3e8ff,
      side: THREE.DoubleSide,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(this.radius * 0.93, 48), lensMat);
    holder.add(lens);

    // Subtle recursive inner frame ring inside the live lens (Droste depth cue)
    const recursiveFrame = new THREE.Mesh(
      new THREE.TorusGeometry(this.radius * 0.34, 0.024, 8, 36),
      new THREE.MeshBasicMaterial({
        color: secondaryColor,
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
      })
    );
    recursiveFrame.position.z = 0.06;
    holder.add(recursiveFrame);

    if (isEntry) {
      this.entryGroup = holder;
      this.entryOuterRing = outerRing;
      this.entryInnerRing = innerRing;
      this.entryLens = lens;
      this.entryFrame = recursiveFrame;
    } else {
      this.exitGroup = holder;
      this.exitOuterRing = outerRing;
      this.exitInnerRing = innerRing;
      this.exitLens = lens;
      this.exitFrame = recursiveFrame;
    }

    this.group.add(holder);
  }

  _buildRecursiveLinkCurve() {
    const mid = this.entryPos
      .clone()
      .add(this.exitPos)
      .multiplyScalar(0.5)
      .add(new THREE.Vector3(-3.5, 4.2, 2.0));
    const curve = new THREE.QuadraticBezierCurve3(this.entryPos, mid, this.exitPos);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(44));
    const mat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.45,
      gapSize: 0.35,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    this.group.add(line);
  }

  _buildResonanceCache() {
    // Strange-Loop Depth-2 Cache floating above the elevated sanctuary
    this.cachePos = new THREE.Vector3(0, 11.4, -13.5);
    this.cacheGroup = new THREE.Group();
    this.cacheGroup.position.copy(this.cachePos);

    this.cacheCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.25,
      wireframe: true,
      toneMapped: false,
    });
    this.cacheCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), this.cacheCoreMat);
    this.cacheGroup.add(this.cacheCore);

    this.cacheRingMat = new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.35,
      toneMapped: false,
    });
    this.cacheRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.04, 8, 40), this.cacheRingMat);
    this.cacheGroup.add(this.cacheRing);
    this.group.add(this.cacheGroup);
  }

  hasDrosteMomentum() {
    return this.momentumTimer > 0;
  }

  grantDrosteMomentum(duration = this.momentumDuration) {
    this.momentumTimer = Math.max(this.momentumTimer, duration);
  }

  consumeDrosteMomentum() {
    if (this.momentumTimer <= 0) return false;
    this.momentumTimer = 0;
    return true;
  }

  /**
   * Renders live views into both portal apertures without interfering with SceneManager's EffectComposer.
   */
  renderLivePortals(renderer, scene, mainCamera) {
    if (!renderer || !scene || !mainCamera) return;

    // Hide portal lenses while capturing so we get clean infinite views without Z-fighting
    this.entryLens.visible = false;
    this.exitLens.visible = false;

    const prevRT = renderer.getRenderTarget();

    // 1. Entry portal lens looks out from Exit portal toward the elevated sanctuary / Sentinel!
    this.portalCam.position.copy(this.exitPos);
    this.portalCam.lookAt(0, 7.6, -13.5);
    renderer.setRenderTarget(this.entryRT);
    renderer.clear();
    renderer.render(scene, this.portalCam);

    // 2. Exit portal lens looks out from Entry portal into the lower trench basin!
    this.portalCam.position.copy(this.entryPos);
    this.portalCam.lookAt(0, -2.0, 10.0);
    renderer.setRenderTarget(this.exitRT);
    renderer.clear();
    renderer.render(scene, this.portalCam);

    renderer.setRenderTarget(prevRT);
    this.entryLens.visible = true;
    this.exitLens.visible = true;
  }

  checkTraversal(playerPos, playerVel) {
    if (this.cooldown > 0 || this.foldActive) return false;

    const distEntry = playerPos.distanceTo(this.entryPos);
    const distExit = playerPos.distanceTo(this.exitPos);

    if (distEntry < this.radius * 0.86) {
      this._startFold(playerPos, this.entryPos, this.exitPos, playerVel, 'up');
      return true;
    }
    if (distExit < this.radius * 0.86) {
      this._startFold(playerPos, this.exitPos, this.entryPos, playerVel, 'down');
      return true;
    }
    return false;
  }

  /**
   * Luring a lunging ShardStalker into the entry portal folds it through the Droste ring
   * and ejects it staggered out of the upper sanctuary aperture!
   */
  checkEnemyTraversal(enemies) {
    for (const enemy of enemies) {
      if (!enemy.alive || enemy.name !== 'Shard Stalker') continue;
      if (enemy.state !== 'LUNGE') continue;
      const cd = this._enemyCooldowns.get(enemy.id) || 0;
      if (cd > 0) continue;

      if (enemy.position.distanceTo(this.entryPos) < this.radius * 0.98) {
        this._enemyCooldowns.set(enemy.id, 4.0);
        enemy.position.copy(this.exitPos).add(new THREE.Vector3(0, 0.8, -1.6));
        enemy.velocity.set(0, -3.5, -10.5);
        enemy.group.position.copy(enemy.position);
        enemy.enterStagger?.(2.6);
        this.onEnemyLured?.(enemy);
      }
    }
  }

  _startFold(playerPos, fromPortal, toPortal, playerVel, direction) {
    this.foldActive = true;
    this.foldT = 0;
    this.cooldown = 1.15;
    this.foldDirection = direction;
    this.loopDepth += 1;

    // Chain Depth-2 detection if player loops again while Droste Momentum is still active
    if (this.momentumTimer > 0) {
      this.chainCount += 1;
      if (this.chainCount >= 1 && !this.cacheUnlocked) {
        this.cacheUnlocked = true;
        this.cacheCoreMat.wireframe = false;
        this.cacheCoreMat.opacity = 0.95;
        this.cacheRingMat.opacity = 0.9;
        this.onCacheUnlocked?.();
      }
    } else {
      this.chainCount = 0;
    }

    this.momentumTimer = this.momentumDuration;
    this._foldStartPos.copy(playerPos);

    const exitSpeed = Math.max(9.5, Math.min(19.0, playerVel.length() * 1.18));
    // Emerging from upper portal launches toward the Sentinel; emerging lower launches into the trench
    const exitDir =
      direction === 'up'
        ? new THREE.Vector3(0, 0.16, -1).normalize()
        : new THREE.Vector3(0.35, 0.12, 0.92).normalize();

    this._foldEndPos.copy(toPortal).addScaledVector(exitDir, this.radius * 1.18);
    this._foldExitVelocity.copy(exitDir).multiplyScalar(exitSpeed);

    this.onTraverse?.({
      depth: this.loopDepth,
      chainCount: this.chainCount,
      direction,
      fromPortal,
      toPortal,
    });
  }

  checkCachePickup(playerPos) {
    if (!this.cacheUnlocked || this.cacheCollected) return false;
    if (playerPos.distanceTo(this.cachePos) < 2.6) {
      this.cacheCollected = true;
      this.cacheGroup.visible = false;
      return true;
    }
    return false;
  }

  update(dt, elapsedTime, playerPhysics) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.momentumTimer = Math.max(0, this.momentumTimer - dt);

    for (const [id, cd] of this._enemyCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) this._enemyCooldowns.delete(id);
      else this._enemyCooldowns.set(id, next);
    }

    // Animate portal rings & recursive depth frames
    this.entryOuterRing.rotation.z = elapsedTime * 0.52;
    this.entryInnerRing.rotation.z = -elapsedTime * 0.78;
    this.entryFrame.rotation.z = elapsedTime * 0.95;

    this.exitOuterRing.rotation.z = -elapsedTime * 0.48;
    this.exitInnerRing.rotation.z = elapsedTime * 0.74;
    this.exitFrame.rotation.z = -elapsedTime * 0.92;

    if (this.cacheGroup.visible) {
      this.cacheCore.rotation.y = elapsedTime * (this.cacheUnlocked ? 1.8 : 0.4);
      this.cacheCore.rotation.x = elapsedTime * 0.7;
      this.cacheRing.rotation.x = Math.PI * 0.35 + Math.sin(elapsedTime) * 0.25;
      this.cacheRing.rotation.z = elapsedTime * 0.9;
    }

    if (!this.foldActive) return false;

    this.foldT = Math.min(1, this.foldT + dt / this.foldDuration);
    const s = this.scaleFactor;
    const u = (1 - Math.pow(s, this.foldT)) / (1 - s);

    playerPhysics.position.lerpVectors(this._foldStartPos, this._foldEndPos, u);
    playerPhysics.iframeTimer = Math.max(playerPhysics.iframeTimer, 0.28);

    if (this.foldT >= 1) {
      this.foldActive = false;
      playerPhysics.position.copy(this._foldEndPos);
      playerPhysics.velocity.copy(this._foldExitVelocity);
    }
    return true;
  }

  dispose() {
    this.entryRT?.dispose();
    this.exitRT?.dispose();
  }
}
