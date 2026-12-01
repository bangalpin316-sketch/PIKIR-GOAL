import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  applyCharacterPose,
  avatarConfigToCharacterConfig,
  createFootballerRig,
  disposeFootballerRig,
} from '../engine3d/playerModels';
import type { AvatarConfig } from '../types/game';

interface AvatarPreview3DProps {
  avatar: AvatarConfig;
  className?: string;
}

export function AvatarPreview3D({ avatar, className = '' }: AvatarPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    const w = container.clientWidth || 260;
    const h = container.clientHeight || 280;
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 30);
    camera.position.set(0, 1.35, -3.1);
    camera.lookAt(0, 1.15, 0);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x064e3b, 1.15);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(2.5, 4, -3);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.7);
    rim.position.set(-2.5, 2.5, 3);
    scene.add(hemi, key, rim);

    const discGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.1, 24);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x065f46,
      roughness: 0.7,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.05;
    scene.add(disc);

    const rig = createFootballerRig(
      avatarConfigToCharacterConfig(avatar, { isCaptain: false }),
      false
    );
    scene.add(rig.root);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed) return;
      const elapsed = clock.getElapsedTime();
      applyCharacterPose(rig, 'idle', elapsed);
      rig.root.rotation.y = Math.sin(elapsed * 0.65) * 0.35;
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    frameId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 260;
      const nh = container.clientHeight || 280;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      ro.disconnect();
      disposeFootballerRig(rig);
      scene.remove(rig.root);
      discGeo.dispose();
      discMat.dispose();
      renderer.dispose();
    };
  }, [
    avatar.avatarModel,
    avatar.hairStyle,
    avatar.jerseyStyle,
    avatar.jerseyNumber,
    avatar.teamColor,
    avatar.cleatColor,
  ]);

  return (
    <div
      ref={mountRef}
      className={`w-full h-72 rounded-2xl bg-gradient-to-b from-slate-900 via-emerald-950 to-slate-900 overflow-hidden ${className}`}
      aria-label="Pratinjau Avatar 3D"
    />
  );
}
