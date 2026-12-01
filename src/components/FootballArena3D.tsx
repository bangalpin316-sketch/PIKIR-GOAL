import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  applyCharacterPose,
  avatarConfigToCharacterConfig,
  createFootballerRig,
  createSoccerBall,
  disposeFootballerRig,
  hexStringToInt,
  PlayerRig,
} from '../engine3d/playerModels';
import { buildStadium } from '../engine3d/stadiumBuilder';
import type { AvatarConfig } from '../types/game';

export type ArenaActionMode =
  | 'idle'
  | 'passing'
  | 'stage10_advance'
  | 'goal'
  | 'intercepted';

export interface FootballArena3DProps {
  currentStage: number; // 1..10
  stage10Index: number; // 0..4
  actionMode: ArenaActionMode;
  /** Increments every time a new pass/shot/intercept action begins */
  actionTrigger: number;
  playerAvatar?: AvatarConfig;
  opponentAvatar?: AvatarConfig;
}

interface PitchNode {
  x: number;
  z: number;
  passType: 'ground' | 'lofted' | 'curved_left' | 'curved_right' | 'driven';
}

const TEAM_NODES: PitchNode[] = [
  { x: -2, z: 30, passType: 'ground' },
  { x: -13, z: 22, passType: 'lofted' },
  { x: 10, z: 16, passType: 'driven' },
  { x: -6, z: 8, passType: 'curved_right' },
  { x: 14, z: 0, passType: 'curved_left' },
  { x: 1, z: -8, passType: 'lofted' },
  { x: -14, z: -15, passType: 'driven' },
  { x: 11, z: -21, passType: 'curved_left' },
  { x: -4, z: -25, passType: 'ground' },
  { x: 0, z: -29, passType: 'driven' }, // Striker #10 at penalty arc
];

const DEFENDER_SPOTS: { x: number; z: number; guardStage: number }[] = [
  { x: -8, z: 24, guardStage: 2 },
  { x: 1, z: 18, guardStage: 3 },
  { x: -1, z: 11, guardStage: 4 },
  { x: 6, z: 3, guardStage: 5 },
  { x: -5, z: -11, guardStage: 7 },
  { x: 4, z: -23, guardStage: 9 },
];

// Module-scope reusable math temporaries (zero per-frame GC allocations)
const _camGoalPos = new THREE.Vector3();
const _lookGoalPos = new THREE.Vector3();
const _currLookAt = new THREE.Vector3(0, 1.2, 10);
const _dirVec = new THREE.Vector3();
const _ballPos = new THREE.Vector3();
const _startPos = new THREE.Vector3();
const _endPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function FootballArena3D({
  currentStage,
  stage10Index,
  actionMode,
  actionTrigger,
  playerAvatar,
  opponentAvatar,
}: FootballArena3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Mutable live state ref read by the WebGL render loop without tearing down canvas
  const gameStateRef = useRef({
    currentStage,
    stage10Index,
    actionMode,
    actionTrigger,
    actionStartTime: 0,
    lastTriggerSeen: 0,
  });

  useEffect(() => {
    gameStateRef.current.currentStage = currentStage;
    gameStateRef.current.stage10Index = stage10Index;
    gameStateRef.current.actionMode = actionMode;
    if (actionTrigger !== gameStateRef.current.lastTriggerSeen) {
      gameStateRef.current.lastTriggerSeen = actionTrigger;
      gameStateRef.current.actionTrigger = actionTrigger;
      gameStateRef.current.actionStartTime = -1; // stamped on next tick
    }
  }, [currentStage, stage10Index, actionMode, actionTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 560;
    renderer.setSize(width, height);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored
    );

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, width / height, 0.2, 260);

    // Procedural Studio Environment Map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Build Stadium
    const stadium = buildStadium(scene, renderer, isSoftwareGl);

    // Build 10 Attacking Team Players (wearing customized team kit + hero avatar on #1/#10)
    const teamColorInt = playerAvatar
      ? hexStringToInt(playerAvatar.teamColor, 0x059669)
      : 0x059669;
    const cleatColorInt = playerAvatar
      ? hexStringToInt(playerAvatar.cleatColor, 0xfacc15)
      : 0xfacc15;

    const attackers: PlayerRig[] = TEAM_NODES.map((node, idx) => {
      const isHero = idx === 0 || idx === 9;
      const charCfg =
        playerAvatar && isHero
          ? avatarConfigToCharacterConfig(playerAvatar, {
              isCaptain: idx === 9,
              overrideNumber: idx === 9 ? String(playerAvatar.jerseyNumber || 10) : String(idx + 1),
            })
          : {
              jerseyColor: teamColorInt,
              shortsColor: 0xffffff,
              accentColor: cleatColorInt,
              cleatColor: cleatColorInt,
              skinColor: 0xf1c27d,
              hairColor: idx % 2 === 0 ? 0x1e293b : 0x451a03,
              jerseyStyle: playerAvatar?.jerseyStyle || 'classic',
              numberLabel: String(idx + 1),
              isCaptain: idx === 9,
            };

      const rig = createFootballerRig(charCfg, isSoftwareGl);
      rig.root.position.set(node.x, 0, node.z);
      if (idx < TEAM_NODES.length - 1) {
        const next = TEAM_NODES[idx + 1];
        rig.root.lookAt(next.x, 0, next.z);
        rig.root.rotateY(Math.PI);
      } else {
        rig.root.rotation.y = 0;
      }
      scene.add(rig.root);
      return rig;
    });

    // Build 6 Opposing Defenders (if multiplayer opponentAvatar provided, reflect opponent kit!)
    const oppTeamColorInt = opponentAvatar
      ? hexStringToInt(opponentAvatar.teamColor, 0xdc2626)
      : 0xdc2626;
    const defenders: PlayerRig[] = DEFENDER_SPOTS.map((spot, idx) => {
      const charCfg =
        opponentAvatar && idx === DEFENDER_SPOTS.length - 1
          ? avatarConfigToCharacterConfig(opponentAvatar, {
              isOpponent: true,
              overrideNumber: String(opponentAvatar.jerseyNumber || 9),
            })
          : {
              jerseyColor: oppTeamColorInt,
              shortsColor: 0x0f172a,
              accentColor: 0xffffff,
              skinColor: 0xe0ac69,
              hairColor: 0x0f172a,
              jerseyStyle: opponentAvatar?.jerseyStyle || 'classic',
              numberLabel: String(idx + 2),
              isOpponent: true,
            };

      const rig = createFootballerRig(charCfg, isSoftwareGl);
      rig.root.position.set(spot.x, 0, spot.z);
      rig.root.rotation.y = Math.PI; // Facing +Z toward approaching attackers
      scene.add(rig.root);
      return rig;
    });

    // Build Opponent Goalkeeper at Goal Line (Z = -40.4)
    const goalkeeper = createFootballerRig(
      {
        jerseyColor: 0xf59e0b,
        shortsColor: 0x0f172a,
        accentColor: 0x0f172a,
        skinColor: 0xf1c27d,
        hairColor: 0x1e293b,
        numberLabel: '1',
        isGoalkeeper: true,
        isOpponent: true,
      },
      isSoftwareGl
    );
    goalkeeper.root.position.set(0, 0, -40.4);
    goalkeeper.root.rotation.y = Math.PI; // Facing attacker
    scene.add(goalkeeper.root);

    // Build Soccer Ball
    const ball = createSoccerBall(isSoftwareGl);
    ball.group.position.set(TEAM_NODES[0].x, 0, TEAM_NODES[0].z - 0.55);
    scene.add(ball.group);

    // Subtle glowing pass guide beam on the pitch
    const guideGeo = new THREE.PlaneGeometry(0.32, 1);
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const passGuide = new THREE.Mesh(guideGeo, guideMat);
    passGuide.rotation.x = -Math.PI / 2;
    passGuide.position.y = 0.03;
    scene.add(passGuide);

    // Confetti particles for Goal celebration
    const confettiCount = 120;
    const confettiGeo = new THREE.BoxGeometry(0.18, 0.18, 0.05);
    const confettiMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const confettiMesh = new THREE.InstancedMesh(
      confettiGeo,
      confettiMat,
      confettiCount
    );
    confettiMesh.visible = false;
    confettiMesh.frustumCulled = false;
    const confettiPalette = [
      new THREE.Color(0xfacc15),
      new THREE.Color(0x10b981),
      new THREE.Color(0x38bdf8),
      new THREE.Color(0xffffff),
      new THREE.Color(0xf97316),
    ];
    const confettiData = Array.from({ length: confettiCount }, (_, i) => {
      confettiMesh.setColorAt(i, confettiPalette[i % confettiPalette.length]);
      return {
        x: (Math.random() - 0.5) * 14,
        y: 1 + Math.random() * 6,
        z: -38 + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 4,
        vy: 3 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 4,
        rot: Math.random() * Math.PI,
      };
    });
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    scene.add(confettiMesh);

    // Initial third-person camera behind Player 1
    camera.position.set(TEAM_NODES[0].x + 1.4, 3.2, TEAM_NODES[0].z + 6.4);
    _currLookAt.set(TEAM_NODES[1].x, 1.3, TEAM_NODES[1].z);
    camera.lookAt(_currLookAt);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastClimaxState = false;
    const _confettiDummy = new THREE.Object3D();

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const gs = gameStateRef.current;

      if (gs.actionStartTime < 0) {
        gs.actionStartTime = elapsed;
      }
      const actionElapsed = Math.max(0, elapsed - gs.actionStartTime);

      const isClimax = gs.currentStage === 10;
      if (isClimax !== lastClimaxState) {
        lastClimaxState = isClimax;
        stadium.setClimaxLighting(isClimax);
      }

      const activeIdx = Math.min(9, Math.max(0, gs.currentStage - 1));
      const activeNode = TEAM_NODES[activeIdx];
      const nextNode = TEAM_NODES[Math.min(9, activeIdx + 1)];

      // Stage 10 striker inches closer with each answered shot (0..4)
      const strikerZ = -29 - gs.stage10Index * 1.5;
      attackers[9].root.position.set(0, 0, strikerZ);

      // Highlight active carrier & target receiver rings
      attackers.forEach((rig, idx) => {
        rig.activeRing.visible =
          idx === activeIdx ||
          (gs.currentStage < 10 && idx === activeIdx + 1);
        if (rig.activeRing.visible) {
          const mat = rig.activeRing.material as THREE.MeshBasicMaterial;
          mat.color.setHex(idx === activeIdx ? 0xfacc15 : 0x38bdf8);
        }
      });

      // Default poses for teammates & defenders
      attackers.forEach((rig, idx) => {
        if (gs.actionMode === 'goal') {
          applyCharacterPose(rig, 'celebrate', elapsed + idx * 0.4);
        } else if (gs.actionMode === 'intercepted' && idx === activeIdx) {
          applyCharacterPose(rig, 'stumble', elapsed);
        } else if (
          gs.actionMode === 'passing' &&
          idx === activeIdx
        ) {
          const kickP = Math.min(1, actionElapsed / 0.45);
          applyCharacterPose(rig, 'kick', elapsed, kickP);
        } else if (
          gs.actionMode === 'stage10_advance' &&
          idx === 9
        ) {
          applyCharacterPose(rig, 'running', elapsed);
        } else {
          applyCharacterPose(rig, 'idle', elapsed + idx * 0.55);
        }
      });

      // Defender animations & positioning
      defenders.forEach((defRig, idx) => {
        const base = DEFENDER_SPOTS[idx];
        const isGuardingCurrent =
          gs.actionMode === 'intercepted' &&
          gs.currentStage < 10 &&
          (DEFENDER_SPOTS.find((d) => d.guardStage >= gs.currentStage) ||
            DEFENDER_SPOTS[0]) === base;

        if (isGuardingCurrent) {
          const p = Math.min(1, actionElapsed / 0.65);
          const midX = (activeNode.x + nextNode.x) * 0.5;
          const midZ = (activeNode.z + nextNode.z) * 0.5;
          defRig.root.position.set(
            THREE.MathUtils.lerp(base.x, midX, p),
            0,
            THREE.MathUtils.lerp(base.z, midZ, p)
          );
          defRig.root.lookAt(activeNode.x, 0, activeNode.z);
          defRig.root.rotateY(Math.PI);
          applyCharacterPose(
            defRig,
            p < 0.85 ? 'running' : 'celebrate',
            elapsed
          );
        } else {
          // Subtle lateral patrol sway
          const sway = Math.sin(elapsed * 1.4 + idx) * 1.1;
          defRig.root.position.set(base.x + sway, 0, base.z);
          defRig.root.rotation.y = Math.PI;
          applyCharacterPose(defRig, 'idle', elapsed + idx);
        }
      });

      // Goalkeeper animations
      if (gs.actionMode === 'goal') {
        const diveP = Math.min(1, actionElapsed / 0.85);
        goalkeeper.root.position.set(-diveP * 2.8, 0, -40.4);
        applyCharacterPose(goalkeeper, 'dive_save', elapsed, diveP);
      } else if (gs.actionMode === 'intercepted' && gs.currentStage === 10) {
        const diveP = Math.min(1, actionElapsed / 0.75);
        goalkeeper.root.position.set(diveP * 1.6, 0, -39.5);
        applyCharacterPose(goalkeeper, 'dive_save', elapsed, diveP);
      } else {
        const gkPatrol = Math.sin(elapsed * (isClimax ? 3.1 : 1.6)) * 1.8;
        goalkeeper.root.position.set(gkPatrol, 0, -40.4);
        applyCharacterPose(goalkeeper, 'idle', elapsed);
      }

      // Pass Guide beam on pitch
      if (gs.actionMode === 'idle' && gs.currentStage < 10) {
        passGuide.visible = true;
        _dirVec.set(nextNode.x - activeNode.x, 0, nextNode.z - activeNode.z);
        const len = _dirVec.length();
        passGuide.position.set(
          (activeNode.x + nextNode.x) * 0.5,
          0.03,
          (activeNode.z + nextNode.z) * 0.5
        );
        passGuide.scale.set(1, len, 1);
        passGuide.rotation.z = Math.atan2(_dirVec.x, _dirVec.z);
      } else {
        passGuide.visible = false;
      }

      // Ball Trajectory & Trail + Camera Target Choreography
      const trailMat = ball.trailMesh.material as THREE.MeshBasicMaterial;
      trailMat.opacity = 0;
      confettiMesh.visible = false;

      if (gs.actionMode === 'passing') {
        // Duration 0.95s: 0..0.22 windup -> 0.22..0.90 ball flight
        const flightP = THREE.MathUtils.clamp((actionElapsed - 0.18) / 0.72, 0, 1);
        _startPos.set(activeNode.x, 0, activeNode.z - 0.45);
        _endPos.set(nextNode.x, 0, nextNode.z + 0.55);

        _ballPos.lerpVectors(_startPos, _endPos, flightP);

        // Varied pass arcs per stage!
        const pType = activeNode.passType;
        let arcHeight = 0.25;
        let curveSide = 0;
        if (pType === 'lofted') {
          arcHeight = Math.sin(flightP * Math.PI) * 3.8;
        } else if (pType === 'curved_left') {
          arcHeight = Math.sin(flightP * Math.PI) * 1.1;
          curveSide = -Math.sin(flightP * Math.PI) * 3.2;
        } else if (pType === 'curved_right') {
          arcHeight = Math.sin(flightP * Math.PI) * 1.1;
          curveSide = Math.sin(flightP * Math.PI) * 3.2;
        } else if (pType === 'driven') {
          arcHeight = Math.sin(flightP * Math.PI) * 0.75;
        } else {
          arcHeight = Math.sin(flightP * Math.PI) * 0.35;
        }

        ball.group.position.set(_ballPos.x + curveSide, 0, _ballPos.z);
        ball.sphere.position.y = 0.24 + arcHeight;
        ball.shadow.scale.setScalar(Math.max(0.45, 1 - arcHeight * 0.12));
        ball.sphere.rotation.x -= dt * 16;
        ball.trailMesh.position.y = ball.sphere.position.y;
        trailMat.color.setHex(0xfacc15);
        trailMat.opacity = flightP > 0 && flightP < 1 ? 0.38 : 0;

        // Smoothly glide camera behind receiver along the pass direction
        const camFollowP = THREE.MathUtils.smoothstep(flightP, 0.05, 1);
        const currTargetX = THREE.MathUtils.lerp(activeNode.x, nextNode.x, camFollowP);
        const currTargetZ = THREE.MathUtils.lerp(activeNode.z, nextNode.z, camFollowP);
        _camGoalPos.set(currTargetX + 1.1, 3.05, currTargetZ + 6.1);
        _lookGoalPos.set(_ballPos.x + curveSide * 0.5, 1.0 + arcHeight * 0.4, _ballPos.z - 5);
      } else if (gs.actionMode === 'goal') {
        // Dramatic Stage 10 Power Shot into Top Right Corner of Net!
        const shotP = THREE.MathUtils.clamp((actionElapsed - 0.2) / 0.65, 0, 1);
        // Striker power-kick pose during first 0.7s, then celebrate
        if (actionElapsed < 0.75) {
          applyCharacterPose(
            attackers[9],
            'power_shot',
            elapsed,
            Math.min(1, actionElapsed / 0.6)
          );
        } else {
          applyCharacterPose(attackers[9], 'celebrate', elapsed);
        }

        _startPos.set(0, 0, strikerZ - 0.5);
        _endPos.set(2.9, 0, -43.0);
        _ballPos.lerpVectors(_startPos, _endPos, shotP);
        const rise = Math.sin(shotP * Math.PI * 0.7) * 2.15;
        const swerve = Math.sin(shotP * Math.PI) * -1.4;

        ball.group.position.set(_ballPos.x + swerve, 0, _ballPos.z);
        ball.sphere.position.y = 0.24 + rise;
        ball.sphere.rotation.x -= dt * 28;
        ball.trailMesh.position.y = ball.sphere.position.y;
        trailMat.color.setHex(0x10b981);
        trailMat.opacity = 0.55;

        // Ripple goal net on impact
        if (shotP > 0.85) {
          stadium.attackGoalNet.position.z =
            -2.6 - Math.sin((elapsed - 0.8) * 22) * 0.28;
        }

        // Launch confetti after impact
        if (shotP > 0.8) {
          confettiMesh.visible = true;
          const tConf = Math.max(0, actionElapsed - 0.72);
          for (let i = 0; i < confettiCount; i++) {
            const c = confettiData[i];
            _confettiDummy.position.set(
              c.x + c.vx * tConf * 0.6,
              Math.max(0.2, c.y + c.vy * tConf * 0.4 - 4.2 * tConf * tConf),
              c.z + c.vz * tConf * 0.6
            );
            _confettiDummy.rotation.set(c.rot + elapsed * 4, elapsed * 3, 0);
            _confettiDummy.updateMatrix();
            confettiMesh.setMatrixAt(i, _confettiDummy.matrix);
          }
          confettiMesh.instanceMatrix.needsUpdate = true;
        }

        _camGoalPos.set(-3.2, 2.55, strikerZ + 4.8);
        _lookGoalPos.set(_ballPos.x * 0.6, 1.6, -42);
      } else if (gs.actionMode === 'intercepted') {
        if (gs.currentStage === 10) {
          const p = Math.min(1, actionElapsed / 0.65);
          _startPos.set(0, 0, strikerZ - 0.5);
          _endPos.set(1.5, 0, -39.5);
          _ballPos.lerpVectors(_startPos, _endPos, p);
          ball.group.position.set(_ballPos.x, 0, _ballPos.z);
          ball.sphere.position.y = 0.24 + Math.sin(p * Math.PI) * 1.1;
          _camGoalPos.set(2.5, 2.4, strikerZ + 4.5);
          _lookGoalPos.set(1.0, 1.3, -40);
        } else {
          const guardDef =
            DEFENDER_SPOTS.find((d) => d.guardStage >= gs.currentStage) ||
            DEFENDER_SPOTS[0];
          const p = Math.min(1, actionElapsed / 0.65);
          const midX = (activeNode.x + nextNode.x) * 0.5;
          const midZ = (activeNode.z + nextNode.z) * 0.5;
          _startPos.set(activeNode.x, 0, activeNode.z - 0.45);
          _endPos.set(midX + (guardDef.x > midX ? 1.2 : -1.2), 0, midZ + 1.5);
          _ballPos.lerpVectors(_startPos, _endPos, p);
          ball.group.position.set(_ballPos.x, 0, _ballPos.z);
          ball.sphere.position.y = 0.24;
          _camGoalPos.set(activeNode.x + 2.5, 3.0, activeNode.z + 5.2);
          _lookGoalPos.set(midX, 1.2, midZ);
        }
      } else {
        // IDLE / QUESTION STATE: Ball sits cleanly at active carrier's feet
        const carrierX = gs.currentStage === 10 ? 0 : activeNode.x;
        const carrierZ = gs.currentStage === 10 ? strikerZ : activeNode.z;
        const targetX = gs.currentStage === 10 ? 0 : nextNode.x;
        const targetZ = gs.currentStage === 10 ? -41.7 : nextNode.z;

        // Subtle ball dribble bob at carrier's feet
        ball.group.position.set(
          carrierX + Math.sin(elapsed * 2.2) * 0.06,
          0,
          carrierZ - 0.58
        );
        ball.sphere.position.y = 0.24;
        ball.shadow.scale.setScalar(1);

        // Third-person over-the-shoulder camera behind the carrier
        _dirVec.set(targetX - carrierX, 0, targetZ - carrierZ).normalize();
        const behindDist = gs.currentStage === 10 ? 5.2 : 6.0;
        const camHeight = gs.currentStage === 10 ? 2.35 : 3.0;
        // Slight over-right-shoulder offset for classic PS2 sports depth
        const shoulderOffset = 1.05;
        _camGoalPos.set(
          carrierX - _dirVec.x * behindDist + _dirVec.z * shoulderOffset,
          camHeight,
          carrierZ - _dirVec.z * behindDist - _dirVec.x * shoulderOffset
        );
        _lookGoalPos.set(
          carrierX + _dirVec.x * 11,
          gs.currentStage === 10 ? 1.5 : 1.15,
          carrierZ + _dirVec.z * 11
        );
      }

      // Frame-rate independent exponential camera damping
      const camSpeed = gs.actionMode === 'idle' ? 4.8 : 6.5;
      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        _camGoalPos.x,
        camSpeed,
        dt
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        _camGoalPos.y,
        camSpeed,
        dt
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        _camGoalPos.z,
        camSpeed,
        dt
      );

      _currLookAt.x = THREE.MathUtils.damp(
        _currLookAt.x,
        _lookGoalPos.x,
        camSpeed + 1.5,
        dt
      );
      _currLookAt.y = THREE.MathUtils.damp(
        _currLookAt.y,
        _lookGoalPos.y,
        camSpeed + 1.5,
        dt
      );
      _currLookAt.z = THREE.MathUtils.damp(
        _currLookAt.z,
        _lookGoalPos.z,
        camSpeed + 1.5,
        dt
      );
      camera.lookAt(_currLookAt);

      // Crowd excitement level
      let excitement = 0.25;
      if (gs.actionMode === 'goal') excitement = 1.0;
      else if (gs.actionMode === 'passing' || gs.actionMode === 'stage10_advance') {
        excitement = 0.72;
      } else if (gs.currentStage === 10) {
        excitement = 0.55;
      } else if (gs.actionMode === 'intercepted') {
        excitement = 0.1;
      }
      stadium.updateCrowd(elapsed, excitement);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );

      attackers.forEach((rig) => {
        disposeFootballerRig(rig);
        scene.remove(rig.root);
      });
      defenders.forEach((rig) => {
        disposeFootballerRig(rig);
        scene.remove(rig.root);
      });
      disposeFootballerRig(goalkeeper);
      scene.remove(goalkeeper.root);
      ball.dispose();
      scene.remove(ball.group);
      guideGeo.dispose();
      guideMat.dispose();
      scene.remove(passGuide);
      confettiGeo.dispose();
      confettiMat.dispose();
      scene.remove(confettiMesh);
      stadium.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [
    playerAvatar?.avatarModel,
    playerAvatar?.hairStyle,
    playerAvatar?.jerseyStyle,
    playerAvatar?.jerseyNumber,
    playerAvatar?.teamColor,
    playerAvatar?.cleatColor,
    opponentAvatar?.avatarModel,
    opponentAvatar?.teamColor,
    opponentAvatar?.jerseyNumber,
  ]);

  if (webglError) {
    return (
      <div className="w-full h-full bg-gradient-to-b from-sky-900 via-emerald-900 to-emerald-950 flex flex-col items-center justify-center p-6 text-center text-white">
        <p className="font-display text-xl font-bold">
          Mode Stadion 3D Tidak Tersedia di Perangkat Ini
        </p>
        <p className="text-sm text-emerald-100 mt-1 max-w-md">
          Anda tetap dapat menjawab kuis dan menyelesaikan seluruh 10 tahapan pertandingan.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative select-none"
      aria-label="Arena Sepak Bola 2,5D Third-Person"
    />
  );
}
