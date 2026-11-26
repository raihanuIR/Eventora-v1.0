import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, G, LinearGradient as SvgGrad, Polygon, Rect, Stop, Text as SvgText } from 'react-native-svg';
import * as THREE from 'three';
import { colors, radius, tierColorFor } from '../lib/theme';
import { Icon } from './Icon';
import { Badge } from './ui';

/** Representative layout for hero/showcase usage — illustrative, not tied to one real venue. */
export const DEMO_PREVIEW_SECTIONS: PreviewSection[] = [
  { section: 'Floor', seat_type: 'VIP', seats: 24, rows: 3, seats_per_row: 8 },
  { section: 'Lower Bowl', seat_type: 'PREMIUM', seats: 60, rows: 5, seats_per_row: 12 },
  { section: 'Upper Tier', seat_type: 'REGULAR', seats: 96, rows: 6, seats_per_row: 16 },
];

export interface PreviewSection {
  section: string;
  seat_type: string;
  seats: number;
  rows?: number;
  seats_per_row?: number;
}

type CameraPreset = 'orbit' | 'front' | 'balcony' | 'stage' | 'top';

const PRESET_META: { id: CameraPreset; label: string }[] = [
  { id: 'orbit', label: '3D Orbit' },
  { id: 'front', label: 'Front Row' },
  { id: 'balcony', label: 'Balcony' },
  { id: 'stage', label: 'From Stage' },
  { id: 'top', label: 'Top 2D' },
];

const TIER_RANK: Record<string, number> = { VIP: 0, PREMIUM: 1, REGULAR: 2 };

const CHAIR_LABEL: Record<string, string> = {
  VIP: 'Plush VIP Recliner',
  PREMIUM: 'Comfy Padded Theatre Chair',
  REGULAR: 'Standard Auditorium Seat',
};

function normalizeSections(raw?: PreviewSection[] | null) {
  return [...(raw ?? [])]
    .filter((s) => s && ((s.seats ?? 0) > 0 || ((s.rows ?? 0) > 0 && (s.seats_per_row ?? 0) > 0)))
    .sort((a, b) => (TIER_RANK[a.seat_type] ?? 3) - (TIER_RANK[b.seat_type] ?? 3) || String(a.section).localeCompare(String(b.section)))
    .map((s) => {
      const rows = Math.max(1, s.rows || Math.max(1, Math.round(Math.sqrt((s.seats || 1) / 2))));
      const cols = Math.max(1, s.seats_per_row || Math.max(1, Math.ceil((s.seats || 1) / rows)));
      const seats = s.seats || rows * cols;
      return { ...s, rows, cols, seats };
    });
}

type NormSection = ReturnType<typeof normalizeSections>[number];

class PreviewBoundary extends React.Component<{ children: React.ReactNode; fallback: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

interface SeatInst {
  x: number;
  y: number;
  z: number;
  rotY: number;
  color: string;
  tier: string;
  sectionIdx: number;
}

/** Helper: add an InstancedMesh part positioned in each seat's local coordinate frame. */
function addSeatPart(
  scene: THREE.Scene,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  seats: SeatInst[],
  activeIdx: number | null,
  localOffset: [number, number, number],
  localRotX = 0,
  tintColor: 'tier' | 'accent' | 'fixed' = 'tier',
) {
  if (seats.length === 0) return;
  const mesh = new THREE.InstancedMesh(geo, mat, seats.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const parent = new THREE.Object3D();
  const child = new THREE.Object3D();
  parent.add(child);
  const col = new THREE.Color();

  seats.forEach((s, i) => {
    parent.position.set(s.x, s.y, s.z);
    parent.rotation.set(0, s.rotY, 0);
    child.position.set(localOffset[0], localOffset[1], localOffset[2]);
    child.rotation.set(localRotX, 0, 0);
    parent.updateMatrixWorld(true);
    mesh.setMatrixAt(i, child.matrixWorld);

    if (tintColor !== 'fixed') {
      col.set(s.color);
      if (tintColor === 'accent') col.offsetHSL(0, 0.05, 0.14);
      if (activeIdx != null && s.sectionIdx !== activeIdx) col.multiplyScalar(0.32);
      mesh.setColorAt(i, col);
    }
  });

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
}

/** Real Three.js WebGL 3D Auditorium / Arena Renderer (Web & Electron Desktop). */
function WebGLAuditorium({
  sections,
  venueName,
  preset,
  zoomTick,
  height,
  activeIdx,
  onSelect,
  onFallback,
  autoRotate = false,
}: {
  sections: NormSection[];
  venueName?: string;
  preset: CameraPreset;
  zoomTick: number;
  height: number;
  activeIdx: number | null;
  onSelect: (idx: number | null) => void;
  onFallback: () => void;
  autoRotate?: boolean;
}) {
  const wrapRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraTargetRef = useRef({
    theta: 0.44,
    phi: 0.96,
    dist: 18,
    lookX: 0,
    lookY: 2.0,
    lookZ: 1.5,
  });
  const cameraCurrRef = useRef({ ...cameraTargetRef.current });
  const dragRef = useRef<{ x: number; y: number; theta: number; phi: number; moved: boolean } | null>(null);
  const boundsRef = useRef({ maxZ: 16, maxY: 6, maxW: 16, aspect: 1.5 });
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  useEffect(() => {
    const { maxZ, maxY, maxW, aspect } = boundsRef.current;
    const span = Math.max(maxZ + 6, maxW + 4, 15);
    // A canvas much wider than it is tall reveals more horizontal field of view at the same
    // distance, leaving the auditorium looking small and off to one side; pull the camera in to compensate.
    const wideAspectZoom = Math.min(1, 1.5 / aspect);
    if (preset === 'orbit') {
      cameraTargetRef.current = { theta: 0.44, phi: 0.96, dist: span * 0.88 * wideAspectZoom, lookX: 0, lookY: maxY * 0.32, lookZ: maxZ * 0.22 };
    } else if (preset === 'front') {
      cameraTargetRef.current = { theta: 0.0, phi: 1.44, dist: 5.0, lookX: 0, lookY: 2.1, lookZ: -5.2 };
    } else if (preset === 'balcony') {
      cameraTargetRef.current = { theta: 0.05, phi: 1.18, dist: maxZ + 6.5, lookX: 0, lookY: 1.5, lookZ: -2.2 };
    } else if (preset === 'stage') {
      cameraTargetRef.current = { theta: Math.PI, phi: 1.36, dist: 7.0, lookX: 0, lookY: maxY * 0.42, lookZ: maxZ * 0.52 };
    } else if (preset === 'top') {
      cameraTargetRef.current = { theta: 0.001, phi: 0.07, dist: span * 1.05, lookX: 0, lookY: 0, lookZ: maxZ * 0.22 };
    }
  }, [preset, sections]);

  useEffect(() => {
    if (zoomTick === 0) return;
    const step = zoomTick > 0 ? -3.0 : 3.0;
    cameraTargetRef.current.dist = Math.max(5.5, Math.min(55, cameraTargetRef.current.dist + step));
  }, [zoomTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let screenTex: THREE.CanvasTexture | null = null;
    const cleanupListeners: (() => void)[] = [];

    try {
      const parentWidth = (wrapRef.current && wrapRef.current.clientWidth) || canvas.clientWidth || 860;
      const width = Math.max(320, parentWidth);

      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.28;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c0c12');
      scene.fog = new THREE.FogExp2('#0c0c12', 0.01);

      const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 180);

      // Balanced auditorium lighting so plush chair contours & risers pop clearly
      const hemi = new THREE.HemisphereLight('#e2e8f0', '#272732', 0.95);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#ffffff', 1.15);
      keyLight.position.set(14, 26, 18);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 85;
      keyLight.shadow.camera.left = -30;
      keyLight.shadow.camera.right = 30;
      keyLight.shadow.camera.top = 30;
      keyLight.shadow.camera.bottom = -30;
      scene.add(keyLight);

      const backFill = new THREE.DirectionalLight('#94a3b8', 0.45);
      backFill.position.set(-14, 16, -12);
      scene.add(backFill);

      const stageLightL = new THREE.PointLight('#fb7185', 24, 28, 1.4);
      stageLightL.position.set(-4.5, 6.2, -5.2);
      scene.add(stageLightL);

      const stageLightR = new THREE.PointLight('#f43f5e', 24, 28, 1.4);
      stageLightR.position.set(4.5, 6.2, -5.2);
      scene.add(stageLightR);

      const stageFill = new THREE.PointLight('#fef3c7', 18, 22, 1.5);
      stageFill.position.set(0, 5.5, -3.5);
      scene.add(stageFill);

      // Layout metrics
      const maxCols = Math.max(8, ...sections.map((s) => Math.min(s.cols, 24)));
      const seatSpacingX = 0.92;
      const aisleGap = maxCols >= 6 ? 1.65 : 0;
      const rowDepth = 1.16;
      const rowRise = 0.36;
      const sectionGapZ = 1.45;
      const sectionStepY = 0.48;
      const hallWidth = Math.max(16, maxCols * seatSpacingX + aisleGap + 5.5);

      // ---- STAGE ----
      const stageW = Math.min(hallWidth - 2.0, Math.max(11.5, hallWidth * 0.74));
      const stageD = 5.4;
      const stageH = 1.15;
      const stageZ = -5.6;

      const stageDeck = new THREE.Mesh(
        new THREE.BoxGeometry(stageW, stageH, stageD),
        new THREE.MeshStandardMaterial({ color: '#24242d', roughness: 0.42, metalness: 0.2 }),
      );
      stageDeck.position.set(0, stageH / 2, stageZ);
      stageDeck.receiveShadow = true;
      stageDeck.castShadow = true;
      scene.add(stageDeck);

      const stageLip = new THREE.Mesh(
        new THREE.BoxGeometry(stageW + 0.08, 0.14, 0.12),
        new THREE.MeshBasicMaterial({ color: '#e11d48' }),
      );
      stageLip.position.set(0, stageH - 0.08, stageZ + stageD / 2 + 0.02);
      scene.add(stageLip);

      // Back LED screen
      const screenCanvas = document.createElement('canvas');
      screenCanvas.width = 1024;
      screenCanvas.height = 384;
      const ctx = screenCanvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 1024, 384);
        grad.addColorStop(0, '#18181b');
        grad.addColorStop(0.5, '#4c0519');
        grad.addColorStop(1, '#18181b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1024, 384);
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 10;
        ctx.strokeRect(18, 18, 988, 348);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 88px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('STAGE', 512, venueName ? 160 : 192);
        if (venueName) {
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.font = '700 34px system-ui, -apple-system, sans-serif';
          ctx.fillText(venueName.toUpperCase().slice(0, 32), 512, 248);
        }
      }
      screenTex = new THREE.CanvasTexture(screenCanvas);
      const backScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(stageW * 0.78, 3.2),
        new THREE.MeshBasicMaterial({ map: screenTex }),
      );
      backScreen.position.set(0, stageH + 2.1, stageZ - stageD / 2 + 0.25);
      scene.add(backScreen);

      // Overhead lighting truss + 4 spotlight cones
      const trussMat = new THREE.MeshStandardMaterial({ color: '#52525b', metalness: 0.75, roughness: 0.3 });
      const towerH = 6.2;
      [-stageW / 2 + 0.4, stageW / 2 - 0.4].forEach((tx) => {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.32, towerH, 0.32), trussMat);
        tower.position.set(tx, stageH + towerH / 2, stageZ + stageD / 2 - 0.5);
        scene.add(tower);
      });
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(stageW - 0.4, 0.28, 0.28), trussMat);
      crossbar.position.set(0, stageH + towerH, stageZ + stageD / 2 - 0.5);
      scene.add(crossbar);

      const coneMat = new THREE.MeshBasicMaterial({
        color: '#fb7185',
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      [-stageW * 0.3, -stageW * 0.1, stageW * 0.1, stageW * 0.3].forEach((lx) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.36), new THREE.MeshBasicMaterial({ color: '#fecdd3' }));
        lamp.position.set(lx, stageH + towerH - 0.2, stageZ + stageD / 2 - 0.5);
        scene.add(lamp);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 6.2, 20, 1, true), coneMat);
        cone.position.set(lx * 0.8, stageH + 3.0, stageZ + 0.4);
        cone.rotation.x = 0.22;
        scene.add(cone);
      });

      // ---- TIERED RISERS & GROUPED CHAIR INSTANCES ----
      const vipSeats: SeatInst[] = [];
      const premiumSeats: SeatInst[] = [];
      const regularSeats: SeatInst[] = [];
      const clickableMeshes: THREE.Object3D[] = [];

      let curZ = 0.6;
      let curY = 0.0;
      const riserMat = new THREE.MeshStandardMaterial({ color: '#1b1b24', roughness: 0.82, metalness: 0.1 });

      sections.forEach((sec, sIdx) => {
        const visRows = Math.min(sec.rows, 14);
        const visCols = Math.min(sec.cols, 24);
        const halfCols = Math.floor(visCols / 2);
        const tierSpacing = sec.seat_type === 'VIP' ? seatSpacingX * 1.14 : sec.seat_type === 'PREMIUM' ? seatSpacingX * 1.05 : seatSpacingX;
        const rowSpanW = visCols * tierSpacing + (visCols >= 6 ? aisleGap : 0) + 1.6;
        const tierColor = tierColorFor(sec.seat_type);
        const startZ = curZ;
        const startY = curY;

        for (let r = 0; r < visRows; r++) {
          const y = curY + r * rowRise;
          const z = curZ + r * rowDepth;
          const stepH = y + 0.34;

          const riser = new THREE.Mesh(new THREE.BoxGeometry(rowSpanW, stepH, rowDepth + 0.05), riserMat);
          riser.position.set(0, stepH / 2, z);
          riser.receiveShadow = true;
          riser.userData = { sectionIdx: sIdx };
          scene.add(riser);
          clickableMeshes.push(riser);

          if (visCols >= 6) {
            const strip = new THREE.Mesh(
              new THREE.BoxGeometry(aisleGap * 0.72, 0.03, 0.09),
              new THREE.MeshBasicMaterial({ color: tierColor, transparent: true, opacity: 0.85 }),
            );
            strip.position.set(0, stepH + 0.015, z - rowDepth / 2 + 0.06);
            scene.add(strip);
          }

          for (let c = 0; c < visCols; c++) {
            const centered = c - (visCols - 1) / 2;
            const aisleShift = visCols >= 6 ? (c < halfCols ? -aisleGap / 2 : aisleGap / 2) : 0;
            const x = centered * tierSpacing + aisleShift;
            const curveZ = -Math.min(0.95, x * x * 0.008);
            const rotY = Math.atan2(-x, z - stageZ) * 0.45;
            const inst: SeatInst = { x, y: stepH, z: z + curveZ, rotY, color: tierColor, tier: sec.seat_type, sectionIdx: sIdx };
            if (sec.seat_type === 'VIP') vipSeats.push(inst);
            else if (sec.seat_type === 'PREMIUM') premiumSeats.push(inst);
            else regularSeats.push(inst);
          }
        }

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(rowSpanW, 0.09, 0.09),
          new THREE.MeshBasicMaterial({ color: tierColor }),
        );
        trim.position.set(0, startY + 0.36, startZ - rowDepth / 2);
        scene.add(trim);

        curZ += visRows * rowDepth + sectionGapZ;
        curY += visRows * rowRise + sectionStepY;
      });

      // ---- 1. VIP CHAIRS: Plush wide lounge recliners with armrests, headrest pillow, footrest & gold trim ----
      if (vipSeats.length > 0) {
        const plushMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.08 });
        const leatherTrim = new THREE.MeshStandardMaterial({ color: '#18181f', roughness: 0.45, metalness: 0.25 });
        const goldTrim = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.75 });

        // Solid plush pedestal base
        addSeatPart(scene, new THREE.BoxGeometry(0.76, 0.24, 0.58), leatherTrim, vipSeats, activeIdx, [0, 0.12, 0.02], 0, 'fixed');
        // Deep thick seat cushion
        addSeatPart(scene, new THREE.BoxGeometry(0.68, 0.18, 0.56), plushMat, vipSeats, activeIdx, [0, 0.31, -0.02], 0.04, 'tier');
        // Reclining front footrest lip
        addSeatPart(scene, new THREE.BoxGeometry(0.62, 0.16, 0.10), plushMat, vipSeats, activeIdx, [0, 0.18, -0.32], -0.35, 'accent');
        // Tall sculpted backrest
        addSeatPart(scene, new THREE.BoxGeometry(0.68, 0.64, 0.16), plushMat, vipSeats, activeIdx, [0, 0.64, 0.22], -0.2, 'tier');
        // Plush headrest bolster pillow
        addSeatPart(scene, new THREE.BoxGeometry(0.58, 0.18, 0.14), plushMat, vipSeats, activeIdx, [0, 0.94, 0.24], -0.1, 'accent');
        // Wide padded armrests (left & right) + gold cup-holder rail accent
        addSeatPart(scene, new THREE.BoxGeometry(0.13, 0.28, 0.54), leatherTrim, vipSeats, activeIdx, [-0.39, 0.42, 0.02], 0, 'fixed');
        addSeatPart(scene, new THREE.BoxGeometry(0.13, 0.28, 0.54), leatherTrim, vipSeats, activeIdx, [0.39, 0.42, 0.02], 0, 'fixed');
        addSeatPart(scene, new THREE.BoxGeometry(0.05, 0.04, 0.48), goldTrim, vipSeats, activeIdx, [-0.39, 0.57, 0.02], 0, 'fixed');
        addSeatPart(scene, new THREE.BoxGeometry(0.05, 0.04, 0.48), goldTrim, vipSeats, activeIdx, [0.39, 0.57, 0.02], 0, 'fixed');
      }

      // ---- 2. PREMIUM CHAIRS: Comfy padded cinema chairs with armrests & high backrest ----
      if (premiumSeats.length > 0) {
        const velvetMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.06 });
        const frameMat = new THREE.MeshStandardMaterial({ color: '#1c1c24', roughness: 0.55, metalness: 0.35 });

        // Pedestal
        addSeatPart(scene, new THREE.BoxGeometry(0.62, 0.22, 0.46), frameMat, premiumSeats, activeIdx, [0, 0.11, 0.02], 0, 'fixed');
        // Thick padded cushion
        addSeatPart(scene, new THREE.BoxGeometry(0.58, 0.16, 0.50), velvetMat, premiumSeats, activeIdx, [0, 0.29, -0.02], 0.02, 'tier');
        // High padded backrest
        addSeatPart(scene, new THREE.BoxGeometry(0.58, 0.56, 0.14), velvetMat, premiumSeats, activeIdx, [0, 0.58, 0.20], -0.16, 'tier');
        // Headrest pad
        addSeatPart(scene, new THREE.BoxGeometry(0.48, 0.14, 0.11), velvetMat, premiumSeats, activeIdx, [0, 0.85, 0.22], -0.08, 'accent');
        // Padded armrests (left & right)
        addSeatPart(scene, new THREE.BoxGeometry(0.09, 0.22, 0.44), frameMat, premiumSeats, activeIdx, [-0.33, 0.38, 0.02], 0, 'fixed');
        addSeatPart(scene, new THREE.BoxGeometry(0.09, 0.22, 0.44), frameMat, premiumSeats, activeIdx, [0.33, 0.38, 0.02], 0, 'fixed');
      }

      // ---- 3. REGULAR / NORMAL CHAIRS: Sleek standard auditorium seats (slim frame, no wide armrests) ----
      if (regularSeats.length > 0) {
        const shellMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.1 });
        const legMat = new THREE.MeshStandardMaterial({ color: '#272730', roughness: 0.5, metalness: 0.6 });

        // Slim metal side legs
        addSeatPart(scene, new THREE.BoxGeometry(0.06, 0.26, 0.36), legMat, regularSeats, activeIdx, [-0.24, 0.13, 0.02], 0, 'fixed');
        addSeatPart(scene, new THREE.BoxGeometry(0.06, 0.26, 0.36), legMat, regularSeats, activeIdx, [0.24, 0.13, 0.02], 0, 'fixed');
        // Standard contoured seat pan
        addSeatPart(scene, new THREE.BoxGeometry(0.50, 0.10, 0.42), shellMat, regularSeats, activeIdx, [0, 0.27, -0.02], 0, 'tier');
        // Mid-height backrest
        addSeatPart(scene, new THREE.BoxGeometry(0.48, 0.44, 0.09), shellMat, regularSeats, activeIdx, [0, 0.50, 0.17], -0.14, 'tier');
      }

      // Floor & perimeter walls
      const totalDepth = curZ + 12;
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(hallWidth + 16, totalDepth + 16),
        new THREE.MeshStandardMaterial({ color: '#13131b', roughness: 0.88, metalness: 0.05 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, totalDepth / 2 - 10);
      floor.receiveShadow = true;
      scene.add(floor);

      const wallMat = new THREE.MeshStandardMaterial({ color: '#161620', roughness: 0.92, metalness: 0.05 });
      const wallH = Math.max(8, curY + 5);
      [-hallWidth / 2 - 2.4, hallWidth / 2 + 2.4].forEach((wx) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.4, wallH, totalDepth + 10), wallMat);
        wall.position.set(wx, wallH / 2, totalDepth / 2 - 9);
        scene.add(wall);
      });

      boundsRef.current = { maxZ: curZ, maxY: curY, maxW: hallWidth, aspect: width / height };
      if (preset === 'orbit') {
        const span = Math.max(curZ + 6, hallWidth + 4, 15);
        const wideAspectZoom = Math.min(1, 1.5 / (width / height));
        cameraTargetRef.current = { theta: 0.44, phi: 0.96, dist: span * 0.88 * wideAspectZoom, lookX: 0, lookY: curY * 0.32, lookZ: curZ * 0.22 };
      }

      // Pointer controls + raycasting
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();

      const onDown = (e: PointerEvent) => {
        dragRef.current = {
          x: e.clientX,
          y: e.clientY,
          theta: cameraTargetRef.current.theta,
          phi: cameraTargetRef.current.phi,
          moved: false,
        };
        canvas.style.cursor = 'grabbing';
        canvas.setPointerCapture?.(e.pointerId);
      };

      const onMove = (e: PointerEvent) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) dragRef.current.moved = true;
        cameraTargetRef.current.theta = dragRef.current.theta - dx * 0.0075;
        cameraTargetRef.current.phi = Math.max(0.08, Math.min(1.52, dragRef.current.phi - dy * 0.006));
      };

      const onUp = (e: PointerEvent) => {
        const wasClick = dragRef.current && !dragRef.current.moved;
        dragRef.current = null;
        canvas.style.cursor = 'grab';
        if (wasClick) {
          const rect = canvas.getBoundingClientRect();
          pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(clickableMeshes, false);
          if (hits.length > 0 && typeof hits[0].object.userData?.sectionIdx === 'number') {
            const hitIdx = hits[0].object.userData.sectionIdx as number;
            onSelectRef.current(hitIdx === activeIdx ? null : hitIdx);
          }
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        cameraTargetRef.current.dist = Math.max(5.5, Math.min(55, cameraTargetRef.current.dist + e.deltaY * 0.015));
      };

      const onResize = () => {
        if (disposed || !renderer) return;
        const w = Math.max(320, (wrapRef.current && wrapRef.current.clientWidth) || canvas.clientWidth || 860);
        camera.aspect = w / height;
        camera.updateProjectionMatrix();
        renderer.setSize(w, height, false);
      };

      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('resize', onResize);

      let ro: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined' && wrapRef.current) {
        ro = new ResizeObserver(() => onResize());
        ro.observe(wrapRef.current);
      }

      cleanupListeners.push(() => {
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('wheel', onWheel);
        window.removeEventListener('resize', onResize);
        ro?.disconnect();
      });

      const animate = () => {
        if (disposed || !renderer) return;
        const cur = cameraCurrRef.current;
        const tgt = cameraTargetRef.current;
        if (autoRotate && !dragRef.current) tgt.theta += 0.0012;
        const ease = 0.1;
        cur.theta += (tgt.theta - cur.theta) * ease;
        cur.phi += (tgt.phi - cur.phi) * ease;
        cur.dist += (tgt.dist - cur.dist) * ease;
        cur.lookX += (tgt.lookX - cur.lookX) * ease;
        cur.lookY += (tgt.lookY - cur.lookY) * ease;
        cur.lookZ += (tgt.lookZ - cur.lookZ) * ease;

        const sinPhi = Math.sin(cur.phi);
        camera.position.set(
          cur.lookX + cur.dist * sinPhi * Math.sin(cur.theta),
          cur.lookY + cur.dist * Math.cos(cur.phi),
          cur.lookZ + cur.dist * sinPhi * Math.cos(cur.theta),
        );
        camera.lookAt(cur.lookX, cur.lookY, cur.lookZ);

        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(animate);
      };
      animate();
    } catch {
      onFallbackRef.current();
    }

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      cleanupListeners.forEach((fn) => fn());
      screenTex?.dispose();
      renderer?.dispose();
    };
  }, [sections, venueName, activeIdx, height, autoRotate]);

  return (
    <View ref={wrapRef} style={styles.glWrap}>
      {React.createElement('canvas', {
        ref: canvasRef,
        style: { width: '100%', height: `${height}px`, display: 'block', cursor: 'grab' },
      })}
      <View pointerEvents="none" style={styles.hudBadge}>
        <Icon name="move" size={11} color="rgba(255,255,255,0.85)" />
        <Text style={styles.hudText}>Drag to orbit 360° · Scroll to zoom · Click a section to inspect</Text>
      </View>
    </View>
  );
}

/** Native (Android/iOS) & WebGL-fallback isometric 3D SVG auditorium preview. */
function NativeIsometricView({
  sections,
  is3D,
  activeIdx,
  onSelect,
}: {
  sections: NormSection[];
  is3D: boolean;
  activeIdx: number | null;
  onSelect: (i: number) => void;
}) {
  const W = 360;
  const H = Math.max(260, 120 + sections.length * 64);

  return (
    <View style={styles.nativeCanvas}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <SvgGrad id="stageGlow" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#e11d48" stopOpacity="0.45" />
            <Stop offset="1" stopColor="#e11d48" stopOpacity="0" />
          </SvgGrad>
          <SvgGrad id="stageTop" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#27272a" />
            <Stop offset="0.5" stopColor="#3f3f46" />
            <Stop offset="1" stopColor="#27272a" />
          </SvgGrad>
        </Defs>
        <Polygon points="95,54 265,54 335,230 25,230" fill="url(#stageGlow)" />
        <Polygon
          points={is3D ? '92,26 268,26 280,52 80,52' : '85,22 275,22 275,52 85,52'}
          fill="url(#stageTop)"
          stroke="#e11d48"
          strokeWidth={1.5}
        />
        {is3D && <Polygon points="80,52 280,52 280,62 80,62" fill="#18181b" stroke="#3f3f46" strokeWidth={1} />}
        <SvgText x={180} y={44} fill="#ffffff" fontSize={11} fontWeight="800" textAnchor="middle" letterSpacing={3}>
          STAGE
        </SvgText>
        {sections.map((sec, i) => {
          const y = 78 + i * 58;
          const spread = is3D ? i * 16 : 0;
          const xL = 78 - spread * 0.65;
          const xR = 282 + spread * 0.65;
          const bL = is3D ? xL - 10 : xL;
          const bR = is3D ? xR + 10 : xR;
          const h = 42;
          const depth = is3D ? 8 + i * 2 : 0;
          const tint = tierColorFor(sec.seat_type);
          const selected = activeIdx === i;
          const visRows = Math.min(sec.rows, 4);
          const visCols = Math.min(sec.cols, 14);
          const seatW = sec.seat_type === 'VIP' ? 8 : sec.seat_type === 'PREMIUM' ? 7 : 5.5;
          return (
            <G key={`${sec.section}-${i}`} onPress={() => onSelect(i)}>
              {is3D && (
                <Polygon
                  points={`${bL},${y + h} ${bR},${y + h} ${bR},${y + h + depth} ${bL},${y + h + depth}`}
                  fill="#09090b"
                  stroke={tint}
                  strokeOpacity={0.4}
                  strokeWidth={1}
                />
              )}
              <Polygon
                points={`${xL},${y} ${xR},${y} ${bR},${y + h} ${bL},${y + h}`}
                fill={selected ? '#27272a' : '#18181b'}
                stroke={selected ? '#ffffff' : tint}
                strokeWidth={selected ? 2 : 1.2}
              />
              {Array.from({ length: visRows }).map((_, r) => {
                const fracY = (r + 0.65) / (visRows + 0.35);
                const rowY = y + 6 + fracY * (h - 14);
                const rowLeft = xL + (bL - xL) * fracY + 12;
                const rowRight = xR + (bR - xR) * fracY - 12;
                const step = visCols > 1 ? (rowRight - rowLeft) / (visCols - 1) : 0;
                return Array.from({ length: visCols }).map((__, c) => (
                  <Rect key={`${r}-${c}`} x={rowLeft + c * step - seatW / 2} y={rowY - 2.5} width={seatW} height={5} rx={1.5} fill={tint} opacity={0.9} />
                ));
              })}
              <SvgText x={180} y={y + h - 4} fill="#e4e4e7" fontSize={9.5} fontWeight="700" textAnchor="middle">
                {`${sec.section} · ${sec.seat_type} (${sec.seats})`}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

export function Venue3DPreview({
  sections: rawSections,
  venueName,
  compact = false,
  variant = 'panel',
  height: fixedHeight,
}: {
  sections: PreviewSection[];
  venueName?: string;
  compact?: boolean;
  /** 'hero': bare glass canvas for marketing heroes — no light-themed chrome, gentle ambient auto-orbit. */
  variant?: 'panel' | 'hero';
  height?: number;
}) {
  const { height: winH } = useWindowDimensions();
  const sections = useMemo(() => normalizeSections(rawSections), [rawSections]);
  const [preset, setPreset] = useState<CameraPreset>('orbit');
  const [zoomTick, setZoomTick] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  if (sections.length === 0) return null;

  const active = activeIdx != null ? sections[activeIdx] : null;
  const useWebGL = Platform.OS === 'web' && !webglFailed;
  const presets = useWebGL ? PRESET_META : PRESET_META.filter((p) => p.id === 'orbit' || p.id === 'top');
  const glHeight = fixedHeight ?? (compact ? 380 : expanded ? Math.max(580, Math.round(winH * 0.78)) : Math.max(520, Math.min(640, Math.round(winH * 0.64))));

  const fallbackSvg = (
    <NativeIsometricView
      sections={sections}
      is3D={preset !== 'top'}
      activeIdx={activeIdx}
      onSelect={(i) => setActiveIdx(activeIdx === i ? null : i)}
    />
  );

  if (variant === 'hero') {
    return (
      <View style={styles.heroWrap}>
        {useWebGL ? (
          <PreviewBoundary fallback={fallbackSvg}>
            <WebGLAuditorium
              sections={sections}
              venueName={venueName}
              preset={preset}
              zoomTick={zoomTick}
              height={glHeight}
              activeIdx={activeIdx}
              onSelect={setActiveIdx}
              onFallback={() => setWebglFailed(true)}
              autoRotate
            />
          </PreviewBoundary>
        ) : (
          fallbackSvg
        )}
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.topBar}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="box" size={16} color={colors.primary} />
            <Text style={styles.heading}>3D Venue & Seat Orientation</Text>
          </View>
          <Text style={styles.sub}>
            {useWebGL
              ? 'Plush VIP recliners, padded Premium chairs, and standard auditorium seats — drag to orbit or pick a view.'
              : 'Toggle 3D / 2D view or tap any section for row details.'}
          </Text>
        </View>
        <View style={styles.presets}>
          {presets.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => setPreset(p.id)}
              style={[styles.presetBtn, preset === p.id && styles.presetBtnActive]}
            >
              <Text style={[styles.presetText, preset === p.id && styles.presetTextActive]}>{p.label}</Text>
            </Pressable>
          ))}
          {useWebGL && (
            <View style={styles.zoomGroup}>
              <Pressable onPress={() => setZoomTick((z) => (z < 0 ? z - 1 : -1))} style={styles.zoomBtn} hitSlop={4}>
                <Icon name="minus" size={13} color={colors.textSoft} />
              </Pressable>
              <Pressable onPress={() => setZoomTick((z) => (z > 0 ? z + 1 : 1))} style={styles.zoomBtn} hitSlop={4}>
                <Icon name="plus" size={13} color={colors.textSoft} />
              </Pressable>
              {!compact && (
                <Pressable onPress={() => setExpanded((e) => !e)} style={[styles.zoomBtn, { borderLeftWidth: 1, borderLeftColor: colors.border }]} hitSlop={4}>
                  <Icon name={expanded ? 'minimize-2' : 'maximize-2'} size={13} color={colors.textSoft} />
                </Pressable>
              )}
            </View>
          )}
        </View>
      </View>

      {useWebGL ? (
        <PreviewBoundary fallback={fallbackSvg}>
          <WebGLAuditorium
            sections={sections}
            venueName={venueName}
            preset={preset}
            zoomTick={zoomTick}
            height={glHeight}
            activeIdx={activeIdx}
            onSelect={setActiveIdx}
            onFallback={() => setWebglFailed(true)}
          />
        </PreviewBoundary>
      ) : (
        fallbackSvg
      )}

      <View style={styles.footer}>
        <View style={styles.legend}>
          {sections.map((s, idx) => {
            const on = activeIdx === idx;
            return (
              <Pressable
                key={`${s.section}-${idx}`}
                onPress={() => setActiveIdx(on ? null : idx)}
                style={[styles.legChip, on && styles.legChipActive]}
              >
                <View style={[styles.tierDot, { backgroundColor: tierColorFor(s.seat_type) }]} />
                <Text style={[styles.legText, on && { color: colors.text }]}>
                  {s.section} · {CHAIR_LABEL[s.seat_type] ?? s.seat_type}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {active ? (
          <Badge
            label={`Section ${active.section} (${CHAIR_LABEL[active.seat_type] ?? active.seat_type}) · ${active.rows} rows × ${active.cols} = ${active.seats} seats`}
            tone="primary"
          />
        ) : (
          <Text style={styles.footHint}>Click any section chip or riser to highlight its seats.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  heading: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  presets: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  presetBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  presetBtnActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  presetText: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  presetTextActive: { color: '#ffffff' },
  zoomGroup: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, overflow: 'hidden', marginLeft: 4 },
  zoomBtn: { paddingHorizontal: 8, paddingVertical: 6, backgroundColor: colors.surfaceAlt },

  glWrap: { position: 'relative', backgroundColor: '#0c0c12', overflow: 'hidden' },
  heroWrap: { position: 'relative', backgroundColor: '#0c0c12', overflow: 'hidden', width: '100%', height: '100%' },
  hudBadge: { position: 'absolute', left: 12, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(12,12,18,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  hudText: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '700' },

  nativeCanvas: { backgroundColor: '#0f0f12', paddingVertical: 10, paddingHorizontal: 8 },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surfaceAlt, borderTopWidth: 1, borderTopColor: colors.border },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  legChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  legChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tierDot: { width: 10, height: 10, borderRadius: 3 },
  legText: { fontSize: 12, fontWeight: '700', color: colors.textSoft },
  footHint: { fontSize: 12, color: colors.muted },
});
