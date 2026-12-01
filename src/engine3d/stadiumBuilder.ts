import * as THREE from 'three';

export interface StadiumRig {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseTransforms: { x: number; y: number; z: number; rotY: number; phase: number; scale: number }[];
  attackGoalNet: THREE.Mesh;
  floodLightBulbsMat: THREE.MeshStandardMaterial;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  updateCrowd: (elapsed: number, excitement: number) => void;
  setClimaxLighting: (isClimax: boolean) => void;
  dispose: () => void;
}

function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1536;
  const ctx = canvas.getContext('2d')!;

  // Base mowed grass stripes (14 alternating bands along pitch length)
  const stripeCount = 14;
  const stripeH = canvas.height / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1b823c' : '#166e32';
    ctx.fillRect(0, i * stripeH, canvas.width, stripeH + 1);
  }

  // Subtle turf grain texture
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 3200; i++) {
    const rx = Math.random() * canvas.width;
    const ry = Math.random() * canvas.height;
    ctx.fillRect(rx, ry, 2, 4);
  }

  // White chalk lines
  const padX = 48;
  const padY = 56;
  const fieldW = canvas.width - padX * 2;
  const fieldH = canvas.height - padY * 2;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 8;

  // Outer touchlines & goal lines
  ctx.strokeRect(padX, padY, fieldW, fieldH);

  // Halfway line
  const midY = canvas.height / 2;
  ctx.beginPath();
  ctx.moveTo(padX, midY);
  ctx.lineTo(padX + fieldW, midY);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(canvas.width / 2, midY, 118, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(canvas.width / 2, midY, 9, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes (Top = opponent goal at -Z, Bottom = own goal at +Z)
  const boxW = fieldW * 0.58;
  const boxH = fieldH * 0.16;
  const boxX = (canvas.width - boxW) / 2;
  const sixW = fieldW * 0.28;
  const sixH = fieldH * 0.06;
  const sixX = (canvas.width - sixW) / 2;

  // Top penalty area (Opponent goal)
  ctx.strokeRect(boxX, padY, boxW, boxH);
  ctx.strokeRect(sixX, padY, sixW, sixH);
  // Top penalty spot & arc
  const topSpotY = padY + fieldH * 0.11;
  ctx.beginPath();
  ctx.arc(canvas.width / 2, topSpotY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(canvas.width / 2, topSpotY, 105, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();

  // Bottom penalty area (Own goal)
  ctx.strokeRect(boxX, padY + fieldH - boxH, boxW, boxH);
  ctx.strokeRect(sixX, padY + fieldH - sixH, sixW, sixH);
  const botSpotY = padY + fieldH - fieldH * 0.11;
  ctx.beginPath();
  ctx.arc(canvas.width / 2, botSpotY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(canvas.width / 2, botSpotY, 105, 1.22 * Math.PI, 1.78 * Math.PI);
  ctx.stroke();

  // Corner arcs
  const cr = 26;
  const corners: [number, number, number, number][] = [
    [padX, padY, 0, Math.PI / 2],
    [padX + fieldW, padY, Math.PI / 2, Math.PI],
    [padX + fieldW, padY + fieldH, Math.PI, Math.PI * 1.5],
    [padX, padY + fieldH, Math.PI * 1.5, Math.PI * 2],
  ];
  corners.forEach(([cx, cy, a0, a1]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, a0, a1);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 4;
  const step = 24;
  for (let x = 0; x <= 256; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.5);
  return tex;
}

function createBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 116, 1024, 12);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIKIRGOAL   ·   ARENA SEPAK BOLA EDUKATIF', 512, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildGoalAssembly(
  netTex: THREE.CanvasTexture,
  isSoftwareGl: boolean
): { group: THREE.Group; backNet: THREE.Mesh } {
  const goalGroup = new THREE.Group();
  const goalWidth = 8.4;
  const goalHeight = 2.9;
  const goalDepth = 2.6;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.35,
  });

  const postGeo = new THREE.CylinderGeometry(0.08, 0.08, goalHeight, 12);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-goalWidth / 2, goalHeight / 2, 0);
  leftPost.castShadow = !isSoftwareGl;

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(goalWidth / 2, goalHeight / 2, 0);
  rightPost.castShadow = !isSoftwareGl;

  const crossbarGeo = new THREE.CylinderGeometry(0.08, 0.08, goalWidth + 0.16, 12);
  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, goalHeight, 0);
  crossbar.castShadow = !isSoftwareGl;

  // Back support stanchions
  const braceGeo = new THREE.CylinderGeometry(0.055, 0.055, goalDepth, 8);
  const topLeftBrace = new THREE.Mesh(braceGeo, postMat);
  topLeftBrace.rotation.x = Math.PI / 2;
  topLeftBrace.position.set(-goalWidth / 2, goalHeight, -goalDepth / 2);

  const topRightBrace = new THREE.Mesh(braceGeo, postMat);
  topRightBrace.rotation.x = Math.PI / 2;
  topRightBrace.position.set(goalWidth / 2, goalHeight, -goalDepth / 2);

  const backLeftPost = new THREE.Mesh(postGeo, postMat);
  backLeftPost.position.set(-goalWidth / 2, goalHeight / 2, -goalDepth);

  const backRightPost = new THREE.Mesh(postGeo, postMat);
  backRightPost.position.set(goalWidth / 2, goalHeight / 2, -goalDepth);

  const backCross = new THREE.Mesh(crossbarGeo, postMat);
  backCross.rotation.z = Math.PI / 2;
  backCross.position.set(0, goalHeight, -goalDepth);

  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.8,
  });

  const backNet = new THREE.Mesh(
    new THREE.PlaneGeometry(goalWidth, goalHeight, 8, 4),
    netMat
  );
  backNet.position.set(0, goalHeight / 2, -goalDepth);

  const topNet = new THREE.Mesh(
    new THREE.PlaneGeometry(goalWidth, goalDepth),
    netMat
  );
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set(0, goalHeight, -goalDepth / 2);

  const leftNet = new THREE.Mesh(
    new THREE.PlaneGeometry(goalDepth, goalHeight),
    netMat
  );
  leftNet.rotation.y = Math.PI / 2;
  leftNet.position.set(-goalWidth / 2, goalHeight / 2, -goalDepth / 2);

  const rightNet = new THREE.Mesh(
    new THREE.PlaneGeometry(goalDepth, goalHeight),
    netMat
  );
  rightNet.rotation.y = -Math.PI / 2;
  rightNet.position.set(goalWidth / 2, goalHeight / 2, -goalDepth / 2);

  goalGroup.add(
    leftPost,
    rightPost,
    crossbar,
    topLeftBrace,
    topRightBrace,
    backLeftPost,
    backRightPost,
    backCross,
    backNet,
    topNet,
    leftNet,
    rightNet
  );

  return { group: goalGroup, backNet };
}

export function buildStadium(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): StadiumRig {
  const group = new THREE.Group();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Warm sunlight + cool sky/turf hemisphere fill
  const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x14532d, 0.85);
  hemiLight.position.set(0, 45, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.65);
  keyLight.position.set(34, 52, 28);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 160;
    const d = 56;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
  rimLight.position.set(-36, 26, -42);
  scene.add(rimLight);

  // Outer Stadium Ground & Perimeter Apron (no floating box void)
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.92,
    metalness: 0.05,
  });
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 360),
    outerGroundMat
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.06;
  outerGround.receiveShadow = !isSoftwareGl;
  group.add(outerGround);

  // Athletic track / emerald turf surround
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x0f5132,
    roughness: 0.88,
    metalness: 0.02,
  });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(82, 112), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  apron.receiveShadow = !isSoftwareGl;
  group.add(apron);

  // Main Football Pitch (60m x 90m texture mapped cleanly)
  const pitchTex = createPitchTexture(maxAniso);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchTex,
    roughness: 0.82,
    metalness: 0.0,
  });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(60, 90), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0;
  pitch.receiveShadow = !isSoftwareGl;
  group.add(pitch);

  // Opponent Goal at Z = -42 (attacking target)
  const netTex = createNetTexture();
  const attackGoal = buildGoalAssembly(netTex, isSoftwareGl);
  attackGoal.group.position.set(0, 0, -41.7);
  group.add(attackGoal.group);

  // Own Goal at Z = +42
  const ownGoal = buildGoalAssembly(netTex, isSoftwareGl);
  ownGoal.group.rotation.y = Math.PI;
  ownGoal.group.position.set(0, 0, 41.7);
  group.add(ownGoal.group);

  // Perimeter Ad Boards around pitch
  const bannerTex = createBannerTexture(maxAniso);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.45,
    metalness: 0.1,
  });

  const sideBannerGeo = new THREE.BoxGeometry(0.4, 1.25, 86);
  const leftBanner = new THREE.Mesh(sideBannerGeo, bannerMat);
  leftBanner.position.set(-32.5, 0.625, 0);
  const rightBanner = new THREE.Mesh(sideBannerGeo, bannerMat);
  rightBanner.position.set(32.5, 0.625, 0);

  const endBannerGeo = new THREE.BoxGeometry(64, 1.25, 0.4);
  const northBanner = new THREE.Mesh(endBannerGeo, bannerMat);
  northBanner.position.set(0, 0.625, -47.5);
  const southBanner = new THREE.Mesh(endBannerGeo, bannerMat);
  southBanner.position.set(0, 0.625, 47.5);
  group.add(leftBanner, rightBanner, northBanner, southBanner);

  // 4 Tiered Stadium Grandstands
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.85,
    metalness: 0.08,
  });
  const tierTopMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.75,
    metalness: 0.15,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.4,
    metalness: 0.35,
  });

  const crowdBaseTransforms: StadiumRig['crowdBaseTransforms'] = [];

  const addStand = (
    w: number,
    d: number,
    posX: number,
    posZ: number,
    rotY: number,
    rows: number,
    cols: number
  ) => {
    const stand = new THREE.Group();
    for (let r = 0; r < rows; r++) {
      const stepY = 1.4 + r * 1.15;
      const stepZ = r * 1.65;
      const tier = new THREE.Mesh(
        new THREE.BoxGeometry(w, 1.2, 1.8),
        r % 2 === 0 ? concreteMat : tierTopMat
      );
      tier.position.set(0, stepY, stepZ);
      tier.receiveShadow = !isSoftwareGl;
      stand.add(tier);

      for (let c = 0; c < cols; c++) {
        const lx = -w / 2 + 1.5 + (c / (cols - 1)) * (w - 3) + (Math.random() - 0.5) * 0.4;
        const ly = stepY + 0.65;
        const lz = stepZ;
        // Convert local stand coord to world coord
        const cos = Math.cos(rotY);
        const sin = Math.sin(rotY);
        const wx = posX + lx * cos + lz * sin;
        const wz = posZ - lx * sin + lz * cos;
        crowdBaseTransforms.push({
          x: wx,
          y: ly,
          z: wz,
          rotY,
          phase: Math.random() * Math.PI * 2,
          scale: 0.9 + Math.random() * 0.22,
        });
      }
    }

    // Sleek cantilever roof over upper tier
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 0.45, d + 4), roofMat);
    roof.position.set(0, 1.4 + rows * 1.15 + 3.2, (rows * 1.65) / 2 + 1.5);
    roof.rotation.x = 0.1;
    stand.add(roof);

    // Roof support pillars
    const pillarGeo = new THREE.CylinderGeometry(0.28, 0.32, 10, 8);
    [-w * 0.44, 0, w * 0.44].forEach((px) => {
      const p = new THREE.Mesh(pillarGeo, roofMat);
      p.position.set(px, 6.5, rows * 1.65 + 0.5);
      stand.add(p);
    });

    stand.position.set(posX, 0, posZ);
    stand.rotation.y = rotY;
    group.add(stand);
  };

  // North Stand (behind opponent goal - most visible in third-person!)
  addStand(66, 12, 0, -52, Math.PI, 6, 36);
  // South Stand (behind own goal)
  addStand(66, 12, 0, 52, 0, 5, 28);
  // East & West Touchline Stands
  addStand(88, 12, -37, 0, -Math.PI / 2, 6, 42);
  addStand(88, 12, 37, 0, Math.PI / 2, 6, 42);

  // Instanced Crowd Spectators (capsule-like torso+head silhouette)
  const fanGeo = new THREE.CapsuleGeometry(0.32, 0.52, 4, 6);
  fanGeo.translate(0, 0.55, 0); // Bottom-grounded pivot
  const fanMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.7,
    metalness: 0.05,
  });
  const crowdMesh = new THREE.InstancedMesh(
    fanGeo,
    fanMat,
    crowdBaseTransforms.length
  );
  const fanColors = [
    new THREE.Color(0x10b981),
    new THREE.Color(0xffffff),
    new THREE.Color(0xfacc15),
    new THREE.Color(0x38bdf8),
    new THREE.Color(0xf97316),
    new THREE.Color(0xe11d48),
  ];

  const dummy = new THREE.Object3D();
  crowdBaseTransforms.forEach((spec, idx) => {
    dummy.position.set(spec.x, spec.y, spec.z);
    dummy.rotation.set(0, spec.rotY, 0);
    dummy.scale.setScalar(spec.scale);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);
    crowdMesh.setColorAt(idx, fanColors[idx % fanColors.length]);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  // 4 Towering Stadium Floodlight Pylons
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.7,
  });
  const floodLightBulbsMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef3c7,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  const corners: [number, number][] = [
    [-40, -54],
    [40, -54],
    [-40, 54],
    [40, 54],
  ];
  corners.forEach(([cx, cz]) => {
    const tower = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.75, 28, 10),
      pylonMat
    );
    pole.position.y = 14;
    tower.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.2, 0.8), pylonMat);
    head.position.y = 28.5;
    tower.add(head);

    const bulbs = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 2.5),
      floodLightBulbsMat
    );
    bulbs.position.set(0, 28.5, 0.45);
    tower.add(bulbs);

    tower.position.set(cx, 0, cz);
    tower.lookAt(0, 0, 0);
    // Re-level pitch rotation after lookAt
    tower.rotation.x = 0;
    tower.rotation.z = 0;
    group.add(tower);
  });

  scene.add(group);

  const _dummy = new THREE.Object3D();

  const updateCrowd = (elapsed: number, excitement: number) => {
    const speed = 3.2 + excitement * 7.5;
    const amp = 0.08 + excitement * 0.42;
    for (let i = 0; i < crowdBaseTransforms.length; i++) {
      const s = crowdBaseTransforms[i];
      const bounce = Math.max(0, Math.sin(elapsed * speed + s.phase)) * amp;
      _dummy.position.set(s.x, s.y + bounce, s.z);
      _dummy.rotation.set(0, s.rotY, 0);
      _dummy.scale.setScalar(s.scale);
      _dummy.updateMatrix();
      crowdMesh.setMatrixAt(i, _dummy.matrix);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;
  };

  const setClimaxLighting = (isClimax: boolean) => {
    if (isClimax) {
      scene.background = new THREE.Color(0x0f172a);
      scene.fog = new THREE.FogExp2(0x0f172a, 0.0068);
      hemiLight.color.setHex(0x60a5fa);
      hemiLight.groundColor.setHex(0x064e3b);
      hemiLight.intensity = 0.75;
      keyLight.color.setHex(0xfef9c3);
      keyLight.intensity = 2.05;
      floodLightBulbsMat.emissiveIntensity = 3.2;
    } else {
      scene.background = new THREE.Color(0x7dd3fc);
      scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0052);
      hemiLight.color.setHex(0xbae6fd);
      hemiLight.groundColor.setHex(0x14532d);
      hemiLight.intensity = 0.95;
      keyLight.color.setHex(0xfff7ed);
      keyLight.intensity = 1.65;
      floodLightBulbsMat.emissiveIntensity = 1.3;
    }
  };

  setClimaxLighting(false);

  const dispose = () => {
    pitchTex.dispose();
    netTex.dispose();
    bannerTex.dispose();
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    scene.remove(group);
  };

  return {
    group,
    crowdMesh,
    crowdBaseTransforms,
    attackGoalNet: attackGoal.backNet,
    floodLightBulbsMat,
    keyLight,
    hemiLight,
    updateCrowd,
    setClimaxLighting,
    dispose,
  };
}
