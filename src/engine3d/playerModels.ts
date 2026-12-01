import * as THREE from 'three';
import type {
  AvatarConfig,
  AvatarModelType,
  HairStyleType,
  JerseyStyleType,
} from '../types/game';

export type CharacterPose =
  | 'idle'
  | 'running'
  | 'kick'
  | 'power_shot'
  | 'celebrate'
  | 'dive_save'
  | 'stumble';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Mesh;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  activeRing: THREE.Mesh;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

export interface CharacterConfig {
  jerseyColor: number;
  shortsColor: number;
  accentColor: number;
  skinColor: number;
  hairColor: number;
  cleatColor?: number;
  numberLabel: string;
  avatarModel?: AvatarModelType;
  hairStyle?: HairStyleType;
  jerseyStyle?: JerseyStyleType;
  isGoalkeeper?: boolean;
  isCaptain?: boolean;
  isOpponent?: boolean;
}

export function hexStringToInt(hex: string, fallback = 0x059669): number {
  const clean = hex.replace('#', '').trim();
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function avatarConfigToCharacterConfig(
  avatar: AvatarConfig,
  options?: { isCaptain?: boolean; isOpponent?: boolean; overrideNumber?: string }
): CharacterConfig {
  const jerseyHex = hexStringToInt(avatar.teamColor, 0x059669);
  const cleatHex = hexStringToInt(avatar.cleatColor, 0xf59e0b);
  return {
    jerseyColor: jerseyHex,
    shortsColor: options?.isOpponent ? 0x0f172a : 0xffffff,
    accentColor: cleatHex,
    cleatColor: cleatHex,
    skinColor: 0xf1c27d,
    hairColor: avatar.avatarModel === 'female' ? 0x3b2314 : 0x1e293b,
    numberLabel: options?.overrideNumber ?? String(avatar.jerseyNumber || 10),
    avatarModel: avatar.avatarModel,
    hairStyle: avatar.hairStyle,
    jerseyStyle: avatar.jerseyStyle,
    isCaptain: options?.isCaptain,
    isOpponent: options?.isOpponent,
  };
}

function createJerseyTexture(
  baseHex: number,
  accentHex: number,
  numberLabel: string,
  jerseyStyle: JerseyStyleType = 'classic'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const baseColor = new THREE.Color(baseHex);
  const accentColor = new THREE.Color(accentHex);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = `#${accentColor.getHexString()}`;
  if (jerseyStyle === 'stripes') {
    for (let x = 24; x < 256; x += 56) {
      ctx.fillRect(x, 0, 22, 256);
    }
  } else if (jerseyStyle === 'sash') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 210);
    ctx.lineTo(256, 15);
    ctx.lineTo(256, 65);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (jerseyStyle === 'halves') {
    ctx.fillRect(128, 0, 128, 256);
  } else {
    // Classic collar + center band
    ctx.fillRect(0, 0, 256, 26);
    ctx.fillRect(104, 0, 48, 256);
  }

  // Back number (visible prominently to third-person camera behind player)
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(15,23,42,0.75)';
  ctx.lineWidth = 8;
  ctx.font = 'bold 116px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(numberLabel, 128, 146);
  ctx.fillText(numberLabel, 128, 146);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;

function getShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  return sharedShadowTex;
}

/**
 * Creates a stylized 2.5D anime-inspired articulated 3D footballer (12+ composite parts).
 * Supports male/female body silhouettes, customizable hair styles, jersey styles, colors, and cleats.
 */
export function createFootballerRig(
  config: CharacterConfig,
  isSoftwareGl: boolean
): PlayerRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const isFemale = config.avatarModel === 'female';
  const hairStyle: HairStyleType =
    config.hairStyle || (isFemale ? 'ponytail' : 'spiky');
  const jerseyStyle: JerseyStyleType = config.jerseyStyle || 'classic';

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jerseyTex = createJerseyTexture(
    config.jerseyColor,
    config.accentColor,
    config.numberLabel,
    jerseyStyle
  );
  textures.push(jerseyTex);

  const jerseyMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: jerseyTex,
      roughness: 0.65,
      metalness: 0.05,
    })
  );
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.jerseyColor,
      roughness: 0.65,
      metalness: 0.05,
    })
  );
  const shortsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.shortsColor,
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.skinColor,
      roughness: 0.55,
      metalness: 0.02,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.hairColor,
      roughness: 0.45,
      metalness: 0.12,
    })
  );
  const sockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.accentColor,
      roughness: 0.78,
    })
  );
  const cleatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        config.cleatColor !== undefined
          ? config.cleatColor
          : config.isOpponent
            ? 0x1e293b
            : 0xf8fafc,
      roughness: 0.3,
      metalness: 0.25,
    })
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.isGoalkeeper ? 0xfde047 : config.skinColor,
      roughness: 0.45,
    })
  );

  // 1. Torso & Pelvis (slimmer waist/shoulder ratio for female model)
  const torsoWidth = isFemale ? 0.48 : 0.56;
  const torsoDepth = isFemale ? 0.3 : 0.34;
  const torsoGeo = trackGeo(new THREE.BoxGeometry(torsoWidth, 0.62, torsoDepth));
  const torso = new THREE.Mesh(torsoGeo, jerseyMat);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = !isSoftwareGl;
  bodyPivot.add(torso);

  const pelvisGeo = trackGeo(
    new THREE.BoxGeometry(isFemale ? 0.48 : 0.52, 0.24, torsoDepth)
  );
  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.position.set(0, 0.86, 0);
  pelvis.castShadow = !isSoftwareGl;
  bodyPivot.add(pelvis);

  // 2. Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.088, 0.14, 8)),
    skinMat
  );
  neck.position.y = 0.04;
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.24, 14, 12)),
    skinMat
  );
  headMesh.position.y = 0.24;
  headMesh.castShadow = !isSoftwareGl;
  headGroup.add(headMesh);

  const hairCap = new THREE.Mesh(
    trackGeo(
      new THREE.SphereGeometry(
        0.255,
        12,
        10,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.62
      )
    ),
    hairMat
  );
  hairCap.position.set(0, 0.27, 0.02);
  hairCap.rotation.x = 0.22;
  headGroup.add(hairCap);

  if (hairStyle === 'spiky') {
    const spikeGeo = trackGeo(new THREE.ConeGeometry(0.09, 0.24, 5));
    const spikeAngles: [number, number, number, number][] = [
      [0, 0.48, 0.04, -0.35],
      [-0.14, 0.43, 0.08, -0.5],
      [0.14, 0.43, 0.08, -0.5],
      [-0.16, 0.34, 0.18, -0.9],
      [0.16, 0.34, 0.18, -0.9],
    ];
    spikeAngles.forEach(([sx, sy, sz, rx]) => {
      const spike = new THREE.Mesh(spikeGeo, hairMat);
      spike.position.set(sx, sy, sz);
      spike.rotation.x = rx;
      headGroup.add(spike);
    });
  } else if (hairStyle === 'ponytail') {
    const tie = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.06, 0.018, 6, 12)),
      sockMat
    );
    tie.position.set(0, 0.27, 0.25);
    headGroup.add(tie);

    const tail = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.09, 0.36, 7)),
      hairMat
    );
    tail.position.set(0, 0.14, 0.34);
    tail.rotation.x = 2.45;
    headGroup.add(tail);
  } else if (hairStyle === 'bob') {
    const bobBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.28, 0.22)),
      hairMat
    );
    bobBack.position.set(0, 0.18, 0.12);
    headGroup.add(bobBack);
  } else if (hairStyle === 'swept') {
    const sweep = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.32)),
      hairMat
    );
    sweep.position.set(0.05, 0.44, 0.02);
    sweep.rotation.z = -0.2;
    headGroup.add(sweep);
  } else if (hairStyle === 'fade') {
    const topFade = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.11, 12)),
      hairMat
    );
    topFade.position.set(0, 0.44, 0.01);
    headGroup.add(topFade);
  }

  // Eyes facing -Z
  const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  const eyeGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.055, 0.03));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.085, 0.24, -0.22);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.085, 0.24, -0.22);
  headGroup.add(leftEye, rightEye);

  if (config.isCaptain) {
    const band = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.248, 0.028, 6, 18)),
      trackMat(
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
      )
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.33;
    headGroup.add(band);
  }
  if (config.isGoalkeeper) {
    const visor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.04, 0.22)),
      trackMat(
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
      )
    );
    visor.position.set(0, 0.37, -0.21);
    headGroup.add(visor);
  }

  bodyPivot.add(headGroup);

  // 3. Arms
  const armOffset = isFemale ? 0.31 : 0.36;
  const buildArm = (side: -1 | 1): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * armOffset, 1.48, 0);

    const sleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.072, 0.24, 8)),
      sleeveMat
    );
    sleeve.position.y = -0.1;
    sleeve.castShadow = !isSoftwareGl;
    armPivot.add(sleeve);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.064, 0.055, 0.26, 8)),
      skinMat
    );
    forearm.position.y = -0.32;
    armPivot.add(forearm);

    const hand = new THREE.Mesh(
      trackGeo(
        new THREE.SphereGeometry(config.isGoalkeeper ? 0.085 : 0.062, 8, 8)
      ),
      gloveMat
    );
    hand.position.y = -0.47;
    armPivot.add(hand);

    return armPivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  // 4. Legs
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.145, 0.82, 0);

    const shortLeg = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.105, 0.092, 0.28, 8)),
      shortsMat
    );
    shortLeg.position.y = -0.14;
    shortLeg.castShadow = !isSoftwareGl;
    legPivot.add(shortLeg);

    const kneeSkin = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.075, 0.16, 8)),
      skinMat
    );
    kneeSkin.position.y = -0.34;
    legPivot.add(kneeSkin);

    const sock = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.076, 0.066, 0.26, 8)),
      sockMat
    );
    sock.position.y = -0.54;
    sock.castShadow = !isSoftwareGl;
    legPivot.add(sock);

    const boot = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.12, 0.26)),
      cleatMat
    );
    boot.position.set(0, -0.74, -0.04);
    boot.castShadow = !isSoftwareGl;
    legPivot.add(boot);

    return legPivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // 5. Grounded Contact Shadow
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    })
  );
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.15, 1.15)),
    shadowMat
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  // 6. Active Highlight Ring
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: config.isOpponent ? 0xef4444 : 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const activeRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.55, 0.72, 24)),
    ringMat
  );
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.025;
  activeRing.visible = false;
  root.add(activeRing);

  return {
    root,
    bodyPivot,
    torso,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    activeRing,
    disposables: { geometries, materials, textures },
  };
}

export function applyCharacterPose(
  rig: PlayerRig,
  pose: CharacterPose,
  elapsed: number,
  actionProgress = 0
): void {
  rig.bodyPivot.position.set(0, 0, 0);
  rig.bodyPivot.rotation.set(0, 0, 0);
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);

  if (pose === 'idle') {
    const breathe = Math.sin(elapsed * 3.2) * 0.025;
    rig.bodyPivot.position.y = breathe;
    rig.leftLeg.rotation.x = 0.08;
    rig.rightLeg.rotation.x = -0.1;
    rig.leftArm.rotation.z = -0.18;
    rig.rightArm.rotation.z = 0.18;
    rig.leftArm.rotation.x = Math.sin(elapsed * 2.1) * 0.08;
    rig.rightArm.rotation.x = -Math.sin(elapsed * 2.1) * 0.08;
  } else if (pose === 'running') {
    const stride = Math.sin(elapsed * 12);
    rig.bodyPivot.position.y = Math.abs(Math.cos(elapsed * 12)) * 0.08;
    rig.bodyPivot.rotation.x = -0.16;
    rig.leftLeg.rotation.x = stride * 0.75;
    rig.rightLeg.rotation.x = -stride * 0.75;
    rig.leftArm.rotation.x = -stride * 0.65;
    rig.rightArm.rotation.x = stride * 0.65;
    rig.leftArm.rotation.z = -0.18;
    rig.rightArm.rotation.z = 0.18;
  } else if (pose === 'kick' || pose === 'power_shot') {
    const isPower = pose === 'power_shot';
    const powerScale = isPower ? 1.35 : 1.0;
    if (actionProgress < 0.38) {
      const k = actionProgress / 0.38;
      rig.rightLeg.rotation.x = -k * 0.95 * powerScale;
      rig.leftLeg.rotation.x = k * 0.22;
      rig.leftArm.rotation.x = k * 0.7;
      rig.leftArm.rotation.z = -0.45;
      rig.rightArm.rotation.x = -k * 0.55;
      rig.bodyPivot.rotation.x = k * 0.15;
      rig.bodyPivot.rotation.y = -k * 0.25;
    } else {
      const k = Math.min(1, (actionProgress - 0.38) / 0.45);
      rig.rightLeg.rotation.x = THREE.MathUtils.lerp(
        -0.95 * powerScale,
        1.1 * powerScale,
        k
      );
      rig.leftLeg.rotation.x = 0.22;
      rig.leftArm.rotation.x = -k * 0.75;
      rig.leftArm.rotation.z = -0.55;
      rig.rightArm.rotation.x = k * 0.6;
      rig.rightArm.rotation.z = 0.35;
      rig.bodyPivot.rotation.x = -0.22 * k * powerScale;
      rig.bodyPivot.rotation.y = 0.28 * k;
      if (isPower) {
        rig.bodyPivot.position.y = Math.sin(k * Math.PI) * 0.35;
      }
    }
  } else if (pose === 'celebrate') {
    const jump = Math.abs(Math.sin(elapsed * 8.5)) * 0.42;
    rig.bodyPivot.position.y = jump;
    rig.leftArm.rotation.z = -2.45;
    rig.rightArm.rotation.z = 2.45;
    rig.leftLeg.rotation.x = Math.sin(elapsed * 8.5) * 0.28;
    rig.rightLeg.rotation.x = -Math.sin(elapsed * 8.5) * 0.28;
  } else if (pose === 'dive_save') {
    const k = Math.min(1, actionProgress * 1.4);
    rig.bodyPivot.rotation.z = -1.25 * k;
    rig.bodyPivot.position.y = Math.sin(k * Math.PI) * 0.55 + 0.35;
    rig.leftArm.rotation.z = -2.3;
    rig.rightArm.rotation.z = 2.2;
    rig.leftLeg.rotation.z = -0.25;
    rig.rightLeg.rotation.z = 0.15;
  } else if (pose === 'stumble') {
    rig.bodyPivot.rotation.x = 0.28;
    rig.headGroup.rotation.x = 0.35;
    rig.leftArm.rotation.z = -0.55;
    rig.rightArm.rotation.z = 0.55;
    rig.leftLeg.rotation.x = -0.25;
    rig.rightLeg.rotation.x = 0.35;
  }
}

export function disposeFootballerRig(rig: PlayerRig): void {
  rig.disposables.geometries.forEach((g) => g.dispose());
  rig.disposables.materials.forEach((m) => m.dispose());
  rig.disposables.textures.forEach((t) => t.dispose());
}

export interface SoccerBallRig {
  group: THREE.Group;
  sphere: THREE.Mesh;
  shadow: THREE.Mesh;
  trailMesh: THREE.Mesh;
  dispose: () => void;
}

export function createSoccerBall(isSoftwareGl: boolean): SoccerBallRig {
  const group = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0f172a';
  for (let x = 16; x < 256; x += 48) {
    for (let y = 18; y < 128; y += 44) {
      ctx.beginPath();
      ctx.arc(x + ((y / 44) % 2) * 20, y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const ballTex = new THREE.CanvasTexture(canvas);
  ballTex.colorSpace = THREE.SRGBColorSpace;

  const sphereGeo = new THREE.SphereGeometry(0.24, 18, 16);
  const sphereMat = new THREE.MeshStandardMaterial({
    map: ballTex,
    roughness: 0.32,
    metalness: 0.08,
  });
  const sphere = new THREE.Mesh(sphereGeo, sphereMat);
  sphere.position.y = 0.24;
  sphere.castShadow = !isSoftwareGl;
  group.add(sphere);

  const shadowGeo = new THREE.PlaneGeometry(0.7, 0.7);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const trailGeo = new THREE.SphereGeometry(0.32, 12, 10);
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.position.y = 0.24;
  group.add(trailMesh);

  const dispose = () => {
    ballTex.dispose();
    sphereGeo.dispose();
    sphereMat.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    trailGeo.dispose();
    trailMat.dispose();
  };

  return { group, sphere, shadow, trailMesh, dispose };
}
