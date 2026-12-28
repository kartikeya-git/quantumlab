import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { WebGPURenderer, PostProcessing, PMREMGenerator as WebGPUPMREMGenerator } from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  MATS,
  MODELLED_SPECS,
  beamColor,
  createAoTexture,
  createBlockGridTexture,
  createFlareTexture,
  createTableTextures,
  loadModelBank,
  type ModelBank,
} from '../models';
import { useStudio } from '../store';
import { labAudio } from '../audio';
import type { BeamSegment, ComponentItem, FiberItem, ProjectedPoint } from '../types';

const D2R = Math.PI / 180;
const SOURCE_TYPES = new Set(['laser', 'emitter', 'sld', 'fock', 'entangled']);
const DETECTOR_TYPES = new Set(['spad', 'powermeter', 'camera', 'spectrometer', 'polarimeter', 'bhd']);
const MIRROR_TYPES = new Set(['mirror', 'coupler', 'retro', 'grating', 'slm']);
const SPLITTER_TYPES = new Set(['bs', 'pbs', 'dichroic']);
const POLAR_TYPES = new Set(['hwp', 'qwp', 'polarizer', 'faraday', 'isolator', 'pockels', 'birefringent', 'displacer']);
const FIBRE_TYPES = new Set(['collimator', 'fbs', 'fpc', 'fatt', 'fcirc']);
const GHOST_BLOCK_COL = new THREE.Color('#38BDF8');

// Modular 3D Architectural Schematic Block Geometry (replaces the old 2D editor with a tactile 3D Block Mode!)
function BlockOpticGeometry({
  type,
  z,
  isDark,
  sourceCol,
  detectorRate,
  ghostMat,
}: {
  type: string;
  z: number;
  isDark: boolean;
  sourceCol: THREE.Color;
  detectorRate?: number;
  ghostMat?: THREE.Material;
}) {
  const isSource = SOURCE_TYPES.has(type);
  const isDetector = DETECTOR_TYPES.has(type);
  const isMirror = MIRROR_TYPES.has(type);
  const isSplitter = SPLITTER_TYPES.has(type);
  const isPolar = POLAR_TYPES.has(type);
  const isFibre = FIBRE_TYPES.has(type);

  const familyColor = isSource
    ? '#D94356'
    : isDetector
      ? '#279B67'
      : isMirror
        ? '#456B96'
        : isSplitter
          ? '#3B82F6'
          : isPolar
            ? '#D28F2E'
            : isFibre
              ? '#2B859C'
              : '#6F5FD6';

  const plinthColor = isDark ? '#1A1F28' : '#D5DBE6';
  const pillarLen = Math.max(8, z - 20);
  const detGlow = detectorRate !== undefined && detectorRate > 25;

  const boxDims: [number, number, number] = isSource
    ? [46, 30, 28]
    : isDetector
      ? [36, 32, 30]
      : isMirror
        ? [12, 42, 34]
        : isSplitter
          ? [34, 34, 34]
          : isPolar
            ? [11, 38, 36]
            : [22, 34, 32];

  return (
    <group>
      {/* Main color-coded schematic block at optical beam height */}
      {isSplitter ? (
        <group>
          {/* Translucent crystal-indigo cube + bright 45° internal diagonal splitter plate */}
          <mesh castShadow={!ghostMat}>
            <boxGeometry args={boxDims} />
            {ghostMat ? (
              <primitive object={ghostMat} attach="material" />
            ) : (
              <meshPhysicalMaterial
                color={type === 'pbs' ? '#60A5FA' : '#38BDF8'}
                metalness={0.12}
                roughness={0.1}
                clearcoat={0.9}
                transparent
                opacity={0.34}
              />
            )}
          </mesh>
          {/* Top & bottom architectural frame caps */}
          {[-16.5, 16.5].map((zOff, idx) => (
            <mesh key={idx} position={[0, 0, zOff]}>
              <boxGeometry args={[35.5, 35.5, 2.2]} />
              {ghostMat ? (
                <primitive object={ghostMat} attach="material" />
              ) : (
                <meshStandardMaterial color={isDark ? '#273142' : '#4E6280'} metalness={0.55} roughness={0.38} />
              )}
            </mesh>
          ))}
          {/* Unmistakable 45° internal diagonal beam-splitter plane */}
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[42, 1.8, 30]} />
            <meshBasicMaterial color={type === 'pbs' ? '#A8D1FF' : '#7CE4FF'} toneMapped={false} transparent opacity={0.85} />
          </mesh>
        </group>
      ) : (
        <group>
          <mesh castShadow={!ghostMat} receiveShadow={!ghostMat}>
            <boxGeometry args={boxDims} />
            {ghostMat ? (
              <primitive object={ghostMat} attach="material" />
            ) : (
              <meshPhysicalMaterial
                color={familyColor}
                metalness={0.22}
                roughness={0.42}
                clearcoat={0.35}
                clearcoatRoughness={0.3}
              />
            )}
          </mesh>

          {/* Crisp top accent band / optical-symbol engraving so every block reads at a glance from overhead */}
          {!ghostMat && (
            <mesh position={[0, 0, boxDims[2] / 2 + 0.45]}>
              <boxGeometry args={[boxDims[0] * 0.82, boxDims[1] * 0.82, 0.9]} />
              <meshStandardMaterial color={isDark ? '#181C24' : '#F4F6FA'} roughness={0.6} metalness={0.15} />
            </mesh>
          )}

          {/* Source emitter aperture + forward top chevron */}
          {isSource && (
            <>
              <mesh position={[boxDims[0] / 2 + 1.2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                <cylinderGeometry args={[5.5, 6.2, 2.8, 20]} />
                <meshBasicMaterial color={sourceCol} toneMapped={false} />
              </mesh>
              <mesh position={[4, 0, boxDims[2] / 2 + 1.3]} rotation={[0, 0, -Math.PI / 2]}>
                <coneGeometry args={[5.5, 11, 3]} />
                <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
              </mesh>
            </>
          )}

          {/* Mirror silver front face + cyan reflective plane bar on top */}
          {isMirror && (
            <>
              <mesh position={[boxDims[0] / 2 + 0.6, 0, 0]} material={ghostMat || MATS.mirror} dispose={null}>
                <boxGeometry args={[1.4, 38, 30]} />
              </mesh>
              <mesh position={[boxDims[0] / 2 - 0.5, 0, boxDims[2] / 2 + 1.2]}>
                <boxGeometry args={[2.6, 36, 1.2]} />
                <meshBasicMaterial color="#7CE4FF" toneMapped={false} />
              </mesh>
            </>
          )}

          {/* Polariser / Waveplate crystal ring & rotating optical axis bar */}
          {isPolar && (
            <>
              <mesh rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[11, 1.6, 10, 28]} />
                <meshBasicMaterial color="#FFD17A" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0, boxDims[2] / 2 + 1.2]}>
                <boxGeometry args={[3.2, 28, 1.2]} />
                <meshBasicMaterial color="#FFD17A" toneMapped={false} />
              </mesh>
            </>
          )}

          {/* Detector recessed sensor aperture + glowing count-rate status beacon on top */}
          {isDetector && (
            <>
              <mesh position={[-boxDims[0] / 2 - 0.6, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
                <circleGeometry args={[9.5, 24]} />
                <meshStandardMaterial color="#0A0E14" metalness={0.8} roughness={0.15} />
              </mesh>
              <mesh position={[-boxDims[0] / 2 - 0.9, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
                <ringGeometry args={[5.5, 8.8, 24]} />
                <meshBasicMaterial color={detGlow ? '#34C37A' : '#3C5449'} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0, boxDims[2] / 2 + 1.6]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[5.2, 5.2, 1.8, 20]} />
                <meshBasicMaterial color={detGlow ? (detectorRate! > 5e5 ? '#FF5D6C' : '#34C37A') : '#44545E'} toneMapped={false} />
              </mesh>
            </>
          )}

          {/* Phase / Lens / Filter translucent optical disc */}
          {!isSource && !isDetector && !isMirror && !isPolar && (
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[10.5, 1.5, 10, 28]} />
              <meshBasicMaterial color="#B5A6FF" toneMapped={false} />
            </mesh>
          )}
        </group>
      )}

      {/* Clean architectural riser pillar + 42x42mm grid footprint plinth */}
      {z > 24 && (
        <group position={[0, 0, -z]}>
          <mesh position={[0, 0, pillarLen / 2 + 3]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[3.2, 3.2, pillarLen, 14]} />
            {ghostMat ? (
              <primitive object={ghostMat} attach="material" />
            ) : (
              <meshStandardMaterial color={isDark ? '#4E5A6C' : '#8E99AA'} metalness={0.55} roughness={0.4} />
            )}
          </mesh>
          <mesh position={[0, 0, 2.2]} castShadow={!ghostMat} receiveShadow={!ghostMat}>
            <boxGeometry args={[42, 42, 4.4]} />
            {ghostMat ? (
              <primitive object={ghostMat} attach="material" />
            ) : (
              <meshStandardMaterial color={plinthColor} metalness={0.25} roughness={0.55} />
            )}
          </mesh>
          {!ghostMat && (
            <mesh position={[0, 0, 4.55]}>
              <boxGeometry args={[42.4, 42.4, 0.7]} />
              <meshBasicMaterial color={familyColor} transparent opacity={0.55} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}

// Procedural HDR Laboratory Softbox IBL Environment (WebGPURenderer native PMREMGenerator!)
function LabEnvironment({ isDark }: { isDark: boolean }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new WebGPUPMREMGenerator(gl as unknown as WebGPURenderer);
    const envScene = new RoomEnvironment();
    const rt = pmrem.fromScene(envScene, 0.04);
    scene.environment = rt.texture;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = isDark ? 0.45 : 0.82;
    envScene.dispose();
    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isDark]);
  return null;
}

// Native Three.js WebGPU / TSL Selective HDR Bloom Post-Processing Node Pipeline
function BloomRig() {
  const { gl, scene, camera } = useThree();
  const ppRef = useRef<PostProcessing | null>(null);

  useEffect(() => {
    const pp = new PostProcessing(gl as unknown as WebGPURenderer);
    const scenePass = pass(scene, camera);
    const scenePassColor = scenePass.getTextureNode('output');
    const bloomPass = bloom(scenePassColor, 0.32, 0.38, 1.38);
    pp.outputNode = scenePassColor.add(bloomPass);
    ppRef.current = pp;
    return () => {
      ppRef.current = null;
      (scenePass as unknown as { dispose?: () => void }).dispose?.();
    };
  }, [gl, scene, camera]);

  useFrame(() => {
    ppRef.current?.render();
  }, 1);

  return null;
}

function physicalPortOffsets(type: string, rawPorts?: [number, number, number][]): [number, number, number][] {
  if (!rawPorts || rawPorts.length === 0) return [];
  if (type === 'collimator') return [[-29, 0, 0]];
  if (type === 'spad') return [[39, 0, 0]];
  if (type === 'fpc') return [[-57, 0, -4], [57, 0, -4]];
  if (type === 'fatt') return [[-21, 0, 0], [21, 0, 0]];
  if (type === 'fbs') return [[-25, -5, 0], [-25, 5, 0], [25, -5, 0], [25, 5, 0]];
  if (type === 'fcirc') return [[-25, 0, 0], [25, -5, 0], [25, 5, 0]];
  return rawPorts;
}

function worldPortPos(comp: ComponentItem, portIdx: number, rawPorts?: [number, number, number][]): THREE.Vector3 {
  const offs = physicalPortOffsets(comp.type, rawPorts);
  const local = offs[portIdx] || [0, 0, 0];
  const rad = comp.yaw * D2R;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return new THREE.Vector3(
    comp.pos[0] + local[0] * c - local[1] * s,
    comp.pos[1] + local[0] * s + local[1] * c,
    comp.pos[2] + local[2],
  );
}

function FallbackHead() {
  return (
    <group>
      <mesh castShadow material={MATS.black} dispose={null}><boxGeometry args={[28, 32, 32]} /></mesh>
      <mesh position={[0, 0, 17]} material={MATS.steel} dispose={null}><boxGeometry args={[18, 18, 2]} /></mesh>
    </group>
  );
}

// Precision CAD-style Optomechanical Selection Reticle (4 corner L-brackets + yaw chevron + hairline compass)
function SelectionReticle({ comp }: { comp: ComponentItem }) {
  const bracketsRef = useRef<THREE.Group | null>(null);
  const pulseMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const spec = MODELLED_SPECS[comp.type];
  const radius = spec && spec.legs.length > 1 ? 46 : 31;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const breath = 1 + Math.sin(t * 2.6) * 0.032;
    if (bracketsRef.current) bracketsRef.current.scale.set(breath, breath, 1);
    if (pulseMatRef.current) pulseMatRef.current.opacity = 0.78 + Math.sin(t * 2.6) * 0.16;
  });

  const corners: Array<[number, number, number]> = [
    [1, 1, 0],
    [-1, 1, Math.PI / 2],
    [-1, -1, Math.PI],
    [1, -1, -Math.PI / 2],
  ];
  const armLen = 11.5;
  const armThick = 1.85;
  const offset = radius * 0.78;

  return (
    <group position={[comp.pos[0], comp.pos[1], 1.35]} rotation={[0, 0, comp.yaw * D2R]}>
      {/* Soft radial floor pad */}
      <mesh position={[0, 0, -0.15]}>
        <circleGeometry args={[radius * 0.96, 48]} />
        <meshBasicMaterial color="#3B82F6" transparent opacity={0.14} depthWrite={false} />
      </mesh>

      {/* Ultra-thin hairline circular compass */}
      <mesh>
        <ringGeometry args={[radius - 0.85, radius, 64]} />
        <meshBasicMaterial color="#6EA8FE" side={THREE.DoubleSide} transparent opacity={0.58} depthWrite={false} />
      </mesh>

      {/* 4 Precision CAD Corner L-Brackets (gently breathe radially, never spin!) */}
      <group ref={bracketsRef}>
        {corners.map(([sx, sy, rot], idx) => (
          <group key={idx} position={[sx * offset, sy * offset, 0.2]} rotation={[0, 0, rot]}>
            <mesh position={[-armLen / 2 + armThick / 2, 0, 0]}>
              <planeGeometry args={[armLen, armThick]} />
              <meshBasicMaterial ref={idx === 0 ? pulseMatRef : undefined} color="#60B3FF" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0.95} depthWrite={false} />
            </mesh>
            <mesh position={[0, -armLen / 2 + armThick / 2, 0]}>
              <planeGeometry args={[armThick, armLen]} />
              <meshBasicMaterial color="#60B3FF" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0.95} depthWrite={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Forward optical-axis yaw indicator chevron */}
      <group position={[radius + 7, 0, 0.25]}>
        <mesh position={[-1.8, 2.8, 0]} rotation={[0, 0, -Math.PI / 4]}>
          <planeGeometry args={[7.8, 1.75]} />
          <meshBasicMaterial color="#96CEFF" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0.96} depthWrite={false} />
        </mesh>
        <mesh position={[-1.8, -2.8, 0]} rotation={[0, 0, Math.PI / 4]}>
          <planeGeometry args={[7.8, 1.75]} />
          <meshBasicMaterial color="#96CEFF" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0.96} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

// Live 3D Translucent Holographic Cutout Ghost Preview while placing or dragging any optic onto the bench!
function PlacementGhost3D({
  partType,
  yawDeg,
  blockMode,
  isDark,
  bank,
  ghostRef,
  snapPtRef,
}: {
  partType: string;
  yawDeg: number;
  blockMode: boolean;
  isDark: boolean;
  bank: ModelBank | null;
  ghostRef: React.MutableRefObject<{ visible: boolean; x: number; y: number; z: number }>;
  snapPtRef: React.MutableRefObject<[number, number, number] | null>;
}) {
  const rootRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const snapMeshRef = useRef<THREE.Mesh | null>(null);
  const loaded = bank ? bank[partType] || null : null;
  const standModel = bank?.stand || null;
  const spec = MODELLED_SPECS[partType] || null;
  const catalog = useStudio((s) => s.catalog);
  const group = catalog?.components[partType]?.group;

  const ghostMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        toneMapped: false,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  const ghostWireMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#A5E4FF',
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      }),
    [],
  );

  const lineGeo = useMemo(() => {
    if (!loaded || loaded.lines.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(loaded.lines, 3));
    return g;
  }, [loaded]);

  const standLineGeo = useMemo(() => {
    if (!standModel || standModel.lines.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(standModel.lines, 3));
    return g;
  }, [standModel]);

  useEffect(() => () => {
    ghostMat.dispose();
    ghostWireMat.dispose();
    lineGeo?.dispose();
    standLineGeo?.dispose();
  }, [ghostMat, ghostWireMat, lineGeo, standLineGeo]);

  const z = group === 'Fibre optics' && partType !== 'collimator' ? 20 : 100;
  const under = spec ? spec.under : group === 'Fibre optics' && partType !== 'collimator' ? 8 : 20;
  const legLen = Math.max(z - under, 0.1);
  const xOff = spec ? spec.x : 0;
  const legs = spec ? spec.legs : [0];
  const standTurn = spec ? spec.turn : 0;
  const flipZ = spec?.flipZ ? Math.PI : 0;

  useFrame(({ clock }) => {
    const g = ghostRef.current;
    if (!rootRef.current) return;
    rootRef.current.visible = g.visible;
    if (!g.visible) return;
    const t = clock.getElapsedTime();
    const hoverFloat = Math.sin(t * 4.2) * 1.4;
    rootRef.current.position.set(g.x, g.y, z + hoverFloat);
    rootRef.current.rotation.set(0, 0, yawDeg * D2R);
    ghostMat.opacity = 0.22 + 0.08 * Math.sin(t * 4.8);
    if (ringRef.current) {
      const sc = 1 + 0.05 * Math.sin(t * 5.0);
      ringRef.current.scale.set(sc, sc, 1);
    }
    if (snapMeshRef.current) {
      const sp = snapPtRef.current;
      snapMeshRef.current.visible = Boolean(sp);
    }
  });

  return (
    <group ref={rootRef} visible={false}>
      {/* Both Block and CAD ghosts stay mounted (visible toggle only) — zero WebGPU disposal on mode switch */}
      <group visible={blockMode}>
        <BlockOpticGeometry
          type={partType}
          z={z}
          isDark={isDark}
          sourceCol={GHOST_BLOCK_COL}
          ghostMat={ghostMat}
        />
      </group>
      <group visible={!blockMode}>
        {/* Translucent holographic cutout CAD head + technical blueprint edges */}
        <group rotation={[0, 0, flipZ]}>
          {loaded ? (
            <>
              {loaded.meshes.map((m, i) => (
                <mesh key={i} geometry={m.geometry} material={ghostMat} position={m.at} dispose={null} />
              ))}
              {lineGeo && <lineSegments geometry={lineGeo} material={ghostWireMat} dispose={null} />}
            </>
          ) : (
            <mesh material={ghostMat} dispose={null}><boxGeometry args={[28, 32, 32]} /></mesh>
          )}
        </group>

        {/* Holographic pedestal silhouette */}
        {legLen > 8 && (
          <group position={[xOff, 0, -z]}>
            {legs.map((lx, idx) => (
              <group key={idx} position={[lx, 0, 0]}>
                <mesh position={[0, 0, z - under - legLen / 2]} rotation={[Math.PI / 2, 0, 0]} material={ghostMat} dispose={null}>
                  <cylinderGeometry args={[6.35, 6.35, legLen, 16]} />
                </mesh>
                {standModel && (
                  <group rotation={[0, 0, standTurn * D2R]} scale={[1, 1, Math.min(1, legLen / 40)]}>
                    {standModel.meshes.map((sm, si) => (
                      <mesh key={si} geometry={sm.geometry} material={ghostMat} position={sm.at} dispose={null} />
                    ))}
                    {standLineGeo && <lineSegments geometry={standLineGeo} material={ghostWireMat} dispose={null} />}
                  </group>
                )}
              </group>
            ))}
          </group>
        )}
      </group>

      {/* Breadboard M6 snap reticle + crosshairs + optical-axis arrow */}
      <group position={[0, 0, -z + 1.1]}>
        <mesh ref={ringRef}>
          <ringGeometry args={[24, 26.2, 48]} />
          <meshBasicMaterial color="#60B3FF" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0.85} depthWrite={false} />
        </mesh>
        <mesh>
          <circleGeometry args={[24, 48]} />
          <meshBasicMaterial color="#3B82F6" transparent opacity={0.14} depthWrite={false} />
        </mesh>
        <mesh>
          <planeGeometry args={[64, 1.1]} />
          <meshBasicMaterial color="#9AD0FF" side={THREE.DoubleSide} transparent opacity={0.5} depthWrite={false} />
        </mesh>
        <mesh>
          <planeGeometry args={[1.1, 64]} />
          <meshBasicMaterial color="#9AD0FF" side={THREE.DoubleSide} transparent opacity={0.5} depthWrite={false} />
        </mesh>
        {/* Forward optical axis indicator */}
        <mesh position={[33, 0, 0.2]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[4.2, 9, 3]} />
          <meshBasicMaterial color="#9AD0FF" toneMapped={false} transparent opacity={0.92} depthWrite={false} />
        </mesh>
      </group>

      {/* Magnetic beam-snap halo indicator */}
      <mesh ref={snapMeshRef} visible={false} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[14, 17.5, 32]} />
        <meshBasicMaterial color="#34C37A" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0.92} depthWrite={false} />
      </mesh>
    </group>
  );
}

// WebGPU-native Multi-Layered Placement VFX (dual shockwave rings + vertical lock pillar + 16 radial micro-sparks!)
function PlacementBurstVFX({ burst }: { burst: { id: number; pos: [number, number, number]; color: string } | null }) {
  const clockRef = useRef(99);
  const lastIdRef = useRef<number | null>(null);
  const ring1Ref = useRef<THREE.Mesh | null>(null);
  const ring1Mat = useRef<THREE.MeshBasicMaterial | null>(null);
  const ring2Ref = useRef<THREE.Mesh | null>(null);
  const ring2Mat = useRef<THREE.MeshBasicMaterial | null>(null);
  const pillarRef = useRef<THREE.Mesh | null>(null);
  const pillarMat = useRef<THREE.MeshBasicMaterial | null>(null);
  const sparkRefs = useRef<Array<THREE.Mesh | null>>([]);
  const sparkMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const sparks = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const ang = (i / 16) * Math.PI * 2 + (i % 2) * 0.14;
        const speed = 58 + (i % 4) * 20;
        const lift = 68 + (i % 3) * 26;
        return { vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, vz: lift, r: 1.35 + (i % 3) * 0.45 };
      }),
    [],
  );

  useEffect(() => {
    if (burst && burst.id !== lastIdRef.current) {
      lastIdRef.current = burst.id;
      clockRef.current = 0;
    }
  }, [burst]);

  useFrame((_, delta) => {
    if (!burst || clockRef.current > 1.25) return;
    clockRef.current += Math.min(delta, 0.05);
    const t = clockRef.current;
    const ease = (u: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);

    // Primary shockwave ring
    if (ring1Ref.current && ring1Mat.current) {
      const p = ease(t / 0.72);
      const fade = 1 - ease((t - 0.12) / 0.62);
      const s = 0.25 + p * 3.1;
      ring1Ref.current.scale.set(s, s, 1);
      ring1Mat.current.opacity = Math.max(0, fade * 0.92);
      ring1Ref.current.visible = fade > 0.01;
    }
    // Secondary crisp calibration wave
    if (ring2Ref.current && ring2Mat.current) {
      const p = ease((t - 0.1) / 0.85);
      const fade = 1 - ease((t - 0.2) / 0.75);
      const s = 0.2 + p * 4.2;
      ring2Ref.current.scale.set(s, s, 1);
      ring2Mat.current.opacity = t > 0.1 ? Math.max(0, fade * 0.58) : 0;
      ring2Ref.current.visible = t > 0.1 && fade > 0.01;
    }
    // Collapsing optical-axis lock pillar
    if (pillarRef.current && pillarMat.current) {
      const p = ease(t / 0.42);
      const fade = 1 - ease(t / 0.48);
      const rx = Math.max(0.05, 1 - p * 0.92);
      pillarRef.current.scale.set(rx, 1 + p * 0.4, rx);
      pillarMat.current.opacity = Math.max(0, fade * 0.48);
      pillarRef.current.visible = fade > 0.01;
    }
    // 16 radial metallic clamp micro-sparks
    sparks.forEach((sp, i) => {
      const m = sparkRefs.current[i];
      const mat = sparkMats.current[i];
      if (!m || !mat) return;
      const u = t / 0.78;
      if (u >= 1) {
        m.visible = false;
        return;
      }
      m.visible = true;
      const drag = 1 - 0.42 * u;
      const x = sp.vx * t * drag;
      const y = sp.vy * t * drag;
      const z = Math.max(1.5, sp.vz * t - 140 * t * t);
      m.position.set(x, y, z);
      const sc = Math.max(0.05, 1 - u * 0.85);
      m.scale.setScalar(sc);
      mat.opacity = Math.max(0, (1 - u) * 0.95);
    });
  });

  if (!burst) return null;
  const col = new THREE.Color(burst.color);
  const brightCol = col.clone().lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(2.6);

  return (
    <group position={[burst.pos[0], burst.pos[1], 1.1]}>
      <mesh ref={ring1Ref} visible={false}>
        <ringGeometry args={[18, 22.5, 56]} />
        <meshBasicMaterial ref={ring1Mat} color={brightCol} toneMapped={false} side={THREE.DoubleSide} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={ring2Ref} visible={false}>
        <ringGeometry args={[19, 20.6, 56]} />
        <meshBasicMaterial ref={ring2Mat} color={col} toneMapped={false} side={THREE.DoubleSide} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={pillarRef} position={[0, 0, 72]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <cylinderGeometry args={[20, 20, 144, 24, 1, true]} />
        <meshBasicMaterial ref={pillarMat} color={col} toneMapped={false} side={THREE.DoubleSide} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {sparks.map((sp, i) => (
        <mesh key={i} ref={(el) => { sparkRefs.current[i] = el; }} visible={false}>
          <sphereGeometry args={[sp.r, 8, 6]} />
          <meshBasicMaterial
            ref={(el) => { sparkMats.current[i] = el; }}
            color={brightCol}
            toneMapped={false}
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

interface OpticProps {
  item: ComponentItem;
  index: number;
  buildEpoch: number;
  isRecent: boolean;
  isHovered: boolean;
  blockMode: boolean;
  isDark: boolean;
  bank: ModelBank | null;
  aoTex: THREE.CanvasTexture;
  detectorRate?: number;
  onStartDrag: (id: string, z: number, hit: THREE.Vector3) => void;
}

function OpticPart({ item, index, buildEpoch, isRecent, isHovered, blockMode, isDark, bank, aoTex, detectorRate, onStartDrag }: OpticProps) {
  const selectPart = useStudio((s) => s.selectPart);
  const setHoveredId = useStudio((s) => s.setHoveredId);
  const openInWorldCutaway = useStudio((s) => s.openInWorldCutaway);
  const aimingFromId = useStudio((s) => s.aimingFromId);
  const placingPartType = useStudio((s) => s.placingPartType);
  const aimAtTarget = useStudio((s) => s.aimAtTarget);
  const wiringFrom = useStudio((s) => s.wiringFrom);
  const connectFiberPort = useStudio((s) => s.connectFiberPort);
  const catalog = useStudio((s) => s.catalog);

  const modelSpec = MODELLED_SPECS[item.type] || null;
  const loaded = bank ? bank[item.type] || null : null;
  const standModel = bank?.stand || null;

  // 3-Stage Anatomy Blueprint Draw-In -> Staggered Mechanical Assembly Animation (~1.35s on place, cascaded on preset load)
  const animClock = useRef(-index * 0.055);
  const headGroupRef = useRef<THREE.Group | null>(null);
  const standGroupRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lineObjRef = useRef<THREE.LineSegments | null>(null);
  const lineMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const standLineObjRefs = useRef<Array<THREE.LineSegments | null>>([]);
  const standLineMatRefs = useRef<Array<THREE.LineBasicMaterial | null>>([]);
  const apertureMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const lineGeo = useMemo(() => {
    if (!loaded || loaded.lines.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(loaded.lines, 3));
    return g;
  }, [loaded]);

  const standLineGeo = useMemo(() => {
    if (!standModel || standModel.lines.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(standModel.lines, 3));
    return g;
  }, [standModel]);

  useEffect(() => {
    animClock.current = isRecent ? 0 : -index * 0.055;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildEpoch, loaded]);

  useEffect(() => () => { lineGeo?.dispose(); }, [lineGeo]);
  useEffect(() => () => { standLineGeo?.dispose(); }, [standLineGeo]);

  // Dynamic glowing detector activity LED material synced to real detector count rate
  const ledMat = useMemo(() => {
    if (!DETECTOR_TYPES.has(item.type)) return null;
    return new THREE.MeshStandardMaterial({
      color: '#1b3526',
      emissive: new THREE.Color('#3ddc97'),
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.1,
    });
  }, [item.type]);

  useEffect(() => () => { ledMat?.dispose(); }, [ledMat]);

  const easeOutCubic = (u: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
  const isSource = SOURCE_TYPES.has(item.type);
  const isDetector = DETECTOR_TYPES.has(item.type);
  const isCubeSplitter = item.type === 'bs' || item.type === 'pbs';
  const sourceCol = useMemo(
    () => beamColor(Number(item.params?.wavelength_nm ?? 810)).clone().multiplyScalar(2.4),
    [item.params?.wavelength_nm],
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const totalDur = isRecent ? 1.35 : 1.0;
    if (animClock.current < totalDur + 0.1) {
      animClock.current += dt;
      const t = animClock.current;

      const drawProg = easeOutCubic(t / (isRecent ? 0.52 : 0.4));
      const fadeOut = 1 - easeOutCubic((t - (isRecent ? 0.85 : 0.65)) / 0.42);
      const showBuildLines = t >= 0 && fadeOut > 0.015;
      if (lineGeo && lineMatRef.current && lineObjRef.current) {
        const vertCount = lineGeo.attributes.position.count;
        lineGeo.setDrawRange(0, Math.floor(vertCount * drawProg));
        lineMatRef.current.opacity = showBuildLines ? Math.max(0, fadeOut * 0.88) : 0;
        lineMatRef.current.visible = showBuildLines;
        lineObjRef.current.visible = showBuildLines;
      }
      if (standLineGeo) {
        const sCount = standLineGeo.attributes.position.count;
        standLineGeo.setDrawRange(0, Math.floor(sCount * drawProg));
        standLineMatRefs.current.forEach((mat, i) => {
          const obj = standLineObjRefs.current[i];
          if (mat) {
            mat.opacity = showBuildLines ? Math.max(0, fadeOut * 0.8) : 0;
            mat.visible = showBuildLines;
          }
          if (obj) obj.visible = showBuildLines;
        });
      }

      if (ringRef.current && ringMatRef.current) {
        const rProg = easeOutCubic(t / 0.7);
        const rFade = 1 - easeOutCubic((t - 0.5) / 0.5);
        const sc = 0.25 + rProg * 1.15;
        ringRef.current.scale.set(sc, sc, 1);
        ringMatRef.current.opacity = t < 0 ? 0 : Math.max(0, rFade * 0.75);
        ringRef.current.visible = t >= 0 && rFade > 0.01;
      }

      if (standGroupRef.current) {
        const sProg = easeOutCubic((t - (isRecent ? 0.14 : 0.09)) / (isRecent ? 0.42 : 0.32));
        const scZ = Math.max(0.001, sProg);
        standGroupRef.current.scale.set(1, 1, scZ);
        standGroupRef.current.visible = t >= (isRecent ? 0.12 : 0.07);
      }

      if (loaded) {
        const startT = isRecent ? 0.32 : 0.2;
        const dur = isRecent ? 0.52 : 0.4;
        loaded.meshes.forEach((m, idx) => {
          const obj = meshRefs.current[idx];
          if (!obj) return;
          const mStagger = Math.min(idx * (isRecent ? 0.022 : 0.012), 0.3);
          const u = easeOutCubic((t - startT - mStagger) / dur);
          obj.visible = t >= startT + mStagger;
          const liftZ = (1 - u) * (isRecent ? 34 : 20);
          const spread = (1 - u) * (isRecent ? 0.24 : 0.12);
          obj.position.set(m.at[0] * (1 + spread), m.at[1] * (1 + spread), m.at[2] + liftZ);
          const s = 0.76 + 0.24 * u;
          obj.scale.setScalar(s);
        });
      }
      if (headGroupRef.current) {
        headGroupRef.current.visible = t >= 0;
      }
    } else {
      // Restrained Anatomy Hover Blueprint Rim: crisp, delicate, never washes out the PBR optics
      const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 4.4);
      const targetOp = isHovered ? 0.22 + pulse * 0.12 : 0;
      if (lineGeo && lineMatRef.current && lineObjRef.current) {
        const vertCount = lineGeo.attributes.position.count;
        lineGeo.setDrawRange(0, vertCount);
        const cur = lineMatRef.current.opacity;
        const next = isHovered ? cur + (targetOp - cur) * Math.min(1, dt * 16) : Math.max(0, cur - dt * 6);
        const vis = next > 0.015;
        lineMatRef.current.opacity = vis ? next : 0;
        lineMatRef.current.color.set('#6EA8FE');
        lineMatRef.current.visible = vis;
        lineObjRef.current.visible = vis;
      }
      if (standLineGeo) {
        const sCount = standLineGeo.attributes.position.count;
        standLineGeo.setDrawRange(0, sCount);
        const targetStand = isHovered ? 0.18 + pulse * 0.08 : 0;
        standLineMatRefs.current.forEach((mat, i) => {
          const obj = standLineObjRefs.current[i];
          if (!mat || !obj) return;
          const cur = mat.opacity;
          const next = isHovered ? cur + (targetStand - cur) * Math.min(1, dt * 16) : Math.max(0, cur - dt * 6);
          const vis = next > 0.015;
          mat.opacity = vis ? next : 0;
          mat.color.set('#60B3FF');
          mat.visible = vis;
          obj.visible = vis;
        });
      }
      if (ringRef.current && ringMatRef.current) {
        ringRef.current.visible = false;
        ringMatRef.current.opacity = 0;
      }
    }

    if (apertureMatRef.current) {
      apertureMatRef.current.opacity = 0.78 + 0.18 * Math.sin(clock.getElapsedTime() * 6.5);
    }

    if (ledMat && detectorRate !== undefined) {
      const logLevel = Math.min(1, Math.max(0, Math.log10(Math.max(detectorRate, 1)) / 6.5));
      const flicker = 0.85 + 0.15 * Math.sin(clock.getElapsedTime() * (8 + logLevel * 20));
      ledMat.emissive.set(logLevel > 0.75 ? '#ff5263' : '#3ddc97');
      ledMat.emissiveIntensity = (0.3 + logLevel * 3.8) * flicker;
    }
  });

  const group = catalog?.components[item.type]?.group;
  const rawPorts = catalog?.components[item.type]?.ports;
  const portOffsets = useMemo(() => physicalPortOffsets(item.type, rawPorts), [item.type, rawPorts]);

  const under = modelSpec ? modelSpec.under : group === 'Fibre optics' && item.type !== 'collimator' ? 8 : 20;
  const z = item.pos[2];
  const legLen = Math.max(z - under, 0.1);
  const xOff = modelSpec ? modelSpec.x : 0;
  const legs = modelSpec ? modelSpec.legs : [0];
  const standTurn = modelSpec ? modelSpec.turn : 0;
  const flipZ = modelSpec?.flipZ ? Math.PI : 0;

  const opticRollRad = ['hwp', 'qwp', 'polarizer', 'birefringent', 'qplate', 'cylens', 'modeconv'].includes(item.type)
    ? Number(item.params?.angle_deg ?? item.params?.axis_deg ?? 0) * D2R
    : 0;
  const stageSlideMm = item.type === 'retro' ? Math.max(-28, Math.min(28, Number(item.params?.shift_um ?? 0) / 1000)) : 0;

  return (
    <group
      position={item.pos}
      rotation={[0, 0, item.yaw * D2R]}
      onPointerOver={(e) => {
        if (placingPartType) return;
        e.stopPropagation();
        setHoveredId(item.id);
        document.body.style.cursor = aimingFromId ? 'crosshair' : 'grab';
      }}
      onPointerOut={(e) => {
        if (placingPartType) return;
        e.stopPropagation();
        if (useStudio.getState().hoveredId === item.id) setHoveredId(null);
        document.body.style.cursor = '';
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || placingPartType) return;
        e.stopPropagation();
        if (aimingFromId) {
          aimAtTarget(item.id);
          return;
        }
        selectPart(item.id);
        onStartDrag(item.id, e.point.z, e.point.clone());
      }}
      onDoubleClick={(e) => {
        if (placingPartType) return;
        e.stopPropagation();
        if (!aimingFromId) openInWorldCutaway(item.id);
      }}
    >
      {/* Generous invisible hover/pick volume */}
      <mesh position={[0, 0, -10]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[22, 22, 74, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Breadboard Construction Target Ring (during assembly only) */}
      <mesh ref={ringRef} position={[0, 0, -z + 1.2]} visible={false}>
        <ringGeometry args={[20, 23, 48]} />
        <meshBasicMaterial ref={ringMatRef} color="#4D8EF7" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Head geometry — BOTH 3D Schematic Block Mode & 47 Blender CAD Optomechanics stay mounted (visible toggle only = zero WebGPU disposal!) */}
      <group ref={headGroupRef} position={[stageSlideMm, 0, 0]} rotation={[opticRollRad, -(item.pitch || 0) * D2R, 0]}>
        <group visible={blockMode}>
          <BlockOpticGeometry
            type={item.type}
            z={z}
            isDark={isDark}
            sourceCol={sourceCol}
            detectorRate={detectorRate}
          />
        </group>

        <group visible={!blockMode}>
          {loaded ? (
            <group rotation={[0, 0, flipZ]}>
              {loaded.meshes.map((m, idx) => (
                <mesh
                  key={idx}
                  ref={(el) => { meshRefs.current[idx] = el; }}
                  geometry={m.geometry}
                  material={(m.mat === 'led' || m.mat === 'lamp') && ledMat ? ledMat : MATS[m.mat] || MATS.black}
                  position={m.at}
                  castShadow={m.mat !== 'glass' && m.mat !== 'coat'}
                  receiveShadow
                  dispose={null}
                />
              ))}
              {lineGeo && (
                <lineSegments ref={lineObjRef} geometry={lineGeo} visible={false} dispose={null}>
                  <lineBasicMaterial ref={lineMatRef} color="#6EA8FE" transparent opacity={0} depthWrite={false} />
                </lineSegments>
              )}
            </group>
          ) : (
            <FallbackHead />
          )}

          {/* Precision Hardware Accent 1: Glowing Laser / Photon-Source Aperture Bezel & Core */}
          {isSource && (
            <group position={[2.2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <mesh material={MATS.brass} dispose={null}>
                <torusGeometry args={[5.4, 0.9, 10, 28]} />
              </mesh>
              <mesh position={[0, 0, 0.4]}>
                <circleGeometry args={[3.2, 20]} />
                <meshBasicMaterial ref={apertureMatRef} color={sourceCol} toneMapped={false} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
          )}

          {/* Precision Hardware Accent 2: Cube Beam-Splitter 45° Internal Dielectric Hypotenuse Coating Sheen */}
          {isCubeSplitter && (
            <mesh rotation={[0, 0, Math.PI / 4]}>
              <planeGeometry args={[28, 22]} />
              <meshPhysicalMaterial
                color={item.type === 'pbs' ? '#a6c8ff' : '#7fe0ff'}
                metalness={0.85}
                roughness={0.05}
                iridescence={0.9}
                transparent
                opacity={0.28}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}

          {/* Precision Hardware Accent 3: Detector Active Photovoltaic Sensor Bezel Ring */}
          {isDetector && (
            <group position={[-1.5, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <mesh material={MATS.brass} dispose={null}>
                <torusGeometry args={[7.2, 0.75, 10, 28]} />
              </mesh>
              {detectorRate !== undefined && detectorRate > 25 && (
                <mesh position={[0, 0, 0.35]}>
                  <ringGeometry args={[3.2, 5.8, 28]} />
                  <meshBasicMaterial
                    color={detectorRate > 5e5 ? '#ff5d6c' : '#34c37a'}
                    toneMapped={false}
                    transparent
                    opacity={Math.min(0.85, 0.25 + Math.log10(detectorRate) * 0.09)}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          )}
        </group>

        {/* Interactive Clickable 3D FC/APC Fibre Ports */}
        {portOffsets.map((po, pIdx) => {
          const isSourcePort = wiringFrom?.id === item.id && wiringFrom?.port === pIdx;
          const isWiring = wiringFrom !== null;
          return (
            <mesh
              key={pIdx}
              position={po}
              onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
              onPointerOut={(e) => { e.stopPropagation(); document.body.style.cursor = ''; }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                connectFiberPort(item.id, pIdx);
              }}
            >
              <sphereGeometry args={[isSourcePort || isWiring ? 4.4 : 3.2, 14, 12]} />
              <meshStandardMaterial
                color={isSourcePort ? '#3ddc97' : isWiring ? '#7fb2e5' : '#d6aa4f'}
                emissive={isSourcePort ? '#3ddc97' : isWiring ? '#4a90d9' : '#000000'}
                emissiveIntensity={isSourcePort ? 2.2 : isWiring ? 1.1 : 0}
                metalness={0.85}
                roughness={0.25}
              />
            </mesh>
          );
        })}
      </group>

      {/* Pedestal post, machined brass knurled locking collar & thumbscrew (stays mounted, visible={!blockMode}) */}
      {legLen > 8 && (
        <group position={[xOff, 0, -z]} visible={!blockMode}>
          <group ref={standGroupRef}>
            {legs.map((lx, idx) => (
              <group key={idx} position={[lx, 0, 0]}>
                {/* Precision Ø12.7mm Stainless Steel Optical Post */}
                <mesh position={[0, 0, z - under - legLen / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow material={MATS.steel} dispose={null}>
                  <cylinderGeometry args={[6.35, 6.35, legLen, 24]} />
                </mesh>
                {/* Machined Post-Holder Locking Collar + Knurled Brass Thumbscrew */}
                {legLen > 24 && (
                  <group position={[0, 0, Math.min(34, legLen * 0.44)]}>
                    <mesh rotation={[Math.PI / 2, 0, 0]} material={MATS.black} dispose={null}>
                      <cylinderGeometry args={[9.4, 9.4, 5.5, 24]} />
                    </mesh>
                    <mesh position={[11.2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={MATS.brass} dispose={null}>
                      <cylinderGeometry args={[3.4, 3.4, 5.5, 16]} />
                    </mesh>
                    <mesh position={[8.2, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={MATS.steel} dispose={null}>
                      <cylinderGeometry args={[1.6, 1.6, 4.2, 12]} />
                    </mesh>
                  </group>
                )}
                {/* Clamping Fork / Pedestal Base */}
                {standModel ? (
                  <group rotation={[0, 0, standTurn * D2R]} scale={[1, 1, Math.min(1, legLen / 40)]}>
                    {standModel.meshes.map((sm, si) => (
                      <mesh key={si} geometry={sm.geometry} material={MATS[sm.mat] || MATS.black} position={sm.at} castShadow receiveShadow dispose={null} />
                    ))}
                    {standLineGeo && (
                      <lineSegments ref={(el) => { standLineObjRefs.current[idx] = el; }} geometry={standLineGeo} visible={false} dispose={null}>
                        <lineBasicMaterial ref={(el) => { standLineMatRefs.current[idx] = el; }} color="#60B3FF" transparent opacity={0} depthWrite={false} />
                      </lineSegments>
                    )}
                  </group>
                ) : (
                  <mesh position={[0, 0, 3.5]} rotation={[Math.PI / 2, 0, 0]} castShadow material={MATS.black} dispose={null}>
                    <cylinderGeometry args={[15, 16, 7, 28]} />
                  </mesh>
                )}
                {/* M6 Hex Socket Cap Bolt on Clamp */}
                <mesh position={[0, 14.5, 7.6]} rotation={[Math.PI / 2, 0, 0]} material={MATS.steel} dispose={null}>
                  <cylinderGeometry args={[2.8, 2.8, 3.2, 6]} />
                </mesh>
                <mesh position={[0, 0, 0.35]}>
                  <planeGeometry args={[72, 72]} />
                  <meshBasicMaterial map={aoTex} transparent depthWrite={false} />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      )}
    </group>
  );
}

// Upgraded 4-Layer Coaxial Gaussian Laser Beams + Optical Hit-Spot Caustics + Subtle Directional Photon Flow!
function BeamsLayer({ beams, isDark, flareTex }: { beams: BeamSegment[]; isDark: boolean; flareTex: THREE.CanvasTexture }) {
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);
  const rendered = useMemo(() => {
    return beams
      .map((b, i) => {
        const a = new THREE.Vector3(...b.a);
        const end = new THREE.Vector3(...b.b);
        const dir = end.clone().sub(a);
        const len = dir.length();
        if (len < 0.5) return null;
        const mid = a.clone().addScaledVector(dir, 0.5);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        const strength = Math.min(1, Math.max(0.08, (Math.log10(Math.max(b.flux, 0.1)) + 1) / 8.0));
        const col = beamColor(b.nm);
        return { key: i, a, mid, q, dir, len, strength, col, end, open: b.open };
      })
      .filter(Boolean) as Array<{
        key: number;
        a: THREE.Vector3;
        mid: THREE.Vector3;
        q: THREE.Quaternion;
        dir: THREE.Vector3;
        len: number;
        strength: number;
        col: THREE.Color;
        end: THREE.Vector3;
        open?: boolean;
      }>;
  }, [beams]);

  // Subtle coherent light-flow glints gliding smoothly along each active beam to convey propagation direction
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    rendered.forEach((b, idx) => {
      const m = pulseRefs.current[idx];
      if (!m) return;
      const speed = 260 / Math.max(b.len, 60);
      const u = (t * speed + idx * 0.27) % 1;
      m.position.set(
        b.a.x + b.dir.x * u,
        b.a.y + b.dir.y * u,
        b.a.z + b.dir.z * u,
      );
      const env = Math.sin(u * Math.PI);
      m.scale.set(1, 0.6 + env * 1.4, 1);
    });
  });

  return (
    <group>
      {rendered.map((b, idx) => {
        const filamentColor = isDark
          ? b.col.clone().lerp(new THREE.Color('#ffffff'), 0.72).multiplyScalar(1.8 + 4.8 * b.strength)
          : b.col.clone().lerp(new THREE.Color('#ffffff'), 0.3);
        const coreColor = isDark
          ? b.col.clone().lerp(new THREE.Color('#ffffff'), 0.26).multiplyScalar(1.3 + 2.8 * b.strength)
          : b.col;
        const sheathColor = b.col.clone().multiplyScalar(isDark ? 1.25 + 1.5 * b.strength : 1.0);
        return (
          <group key={b.key}>
            <group position={b.mid} quaternion={b.q}>
              {/* Layer 1: White-hot Gaussian center filament */}
              <mesh>
                <cylinderGeometry args={[0.52, 0.52, b.len, 10, 1, true]} />
                <meshBasicMaterial
                  color={filamentColor}
                  toneMapped={false}
                  transparent={!isDark || b.strength <= 0.35}
                  opacity={isDark ? 0.62 + 0.38 * b.strength : 0.85}
                  blending={isDark && b.strength <= 0.35 ? THREE.AdditiveBlending : THREE.NormalBlending}
                  depthWrite={isDark && b.strength > 0.35}
                />
              </mesh>
              {/* Layer 2: Saturated spectral inner core */}
              <mesh>
                <cylinderGeometry args={[1.25, 1.25, b.len, 12, 1, true]} />
                <meshBasicMaterial
                  color={coreColor}
                  toneMapped={false}
                  transparent
                  opacity={(isDark ? 0.56 : 0.42) * b.strength}
                  blending={isDark ? THREE.AdditiveBlending : THREE.NormalBlending}
                  depthWrite={false}
                />
              </mesh>
              {/* Layer 3: Soft volumetric Gaussian mantle */}
              <mesh>
                <cylinderGeometry args={[2.8, 2.8, b.len, 12, 1, true]} />
                <meshBasicMaterial
                  color={sheathColor}
                  toneMapped={false}
                  transparent
                  opacity={(isDark ? 0.24 : 0.14) * b.strength}
                  blending={isDark ? THREE.AdditiveBlending : THREE.NormalBlending}
                  depthWrite={false}
                />
              </mesh>
              {/* Layer 4: Delicate outer atmospheric optical scatter halo */}
              {isDark && (
                <mesh>
                  <cylinderGeometry args={[6.0, 6.0, b.len, 12, 1, true]} />
                  <meshBasicMaterial color={b.col} toneMapped={false} transparent opacity={0.075 * b.strength} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
              )}
            </group>

            {/* Coherent propagating photon-glint bead gliding smoothly along the beam */}
            {b.strength > 0.14 && b.len > 28 && (
              <mesh ref={(el) => { pulseRefs.current[idx] = el; }} quaternion={b.q}>
                <cylinderGeometry args={[1.45, 1.45, 12, 10]} />
                <meshBasicMaterial
                  color={filamentColor}
                  toneMapped={false}
                  transparent
                  opacity={isDark ? 0.58 * b.strength : 0.38 * b.strength}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            )}

            {/* Optical hit-spot diffraction flare at beam termination */}
            {isDark && !b.open && b.strength > 0.22 && (
              <sprite position={b.end} scale={[18 + 20 * b.strength, 18 + 20 * b.strength, 1]}>
                <spriteMaterial map={flareTex} color={b.col} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.46 + 0.48 * b.strength} />
              </sprite>
            )}
          </group>
        );
      })}
    </group>
  );
}

// Detailed 3D Electromagnetic Waves: Dual Orthogonal E-Field (Amber-Coral) + B-Field (Cyan) + Transverse E-Field Vector Comb!
function EFieldWaves({ beams, visible, phaseDeg }: { beams: BeamSegment[]; visible: boolean; phaseDeg: number }) {
  const segs = useMemo(() => beams.filter((b) => !b.open && b.flux > 1).slice(0, 8), [beams]);
  const waveObjs = useMemo(() => {
    return segs.map((b, idx) => {
      const N = 64;
      const combN = 28;
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      const combGeo = new THREE.BufferGeometry();
      combGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(combN * 2 * 3), 3));

      const eMat = new THREE.LineBasicMaterial({ color: idx % 2 === 0 ? '#ff9466' : '#f7b267', transparent: true, opacity: 0.9 });
      const bMat = new THREE.LineBasicMaterial({ color: '#5cc8ff', transparent: true, opacity: 0.62 });
      const combMat = new THREE.LineBasicMaterial({ color: idx % 2 === 0 ? '#ff9466' : '#f7b267', transparent: true, opacity: 0.42 });

      return {
        seg: b,
        eObj: new THREE.Line(eGeo, eMat),
        bObj: new THREE.Line(bGeo, bMat),
        combObj: new THREE.LineSegments(combGeo, combMat),
        N,
        combN,
        shift: idx % 2 === 0 ? 1 : 0,
      };
    });
  }, [segs]);

  useEffect(() => () => {
    waveObjs.forEach((w) => {
      w.eObj.geometry.dispose();
      (w.eObj.material as THREE.Material).dispose();
      w.bObj.geometry.dispose();
      (w.bObj.material as THREE.Material).dispose();
      w.combObj.geometry.dispose();
      (w.combObj.material as THREE.Material).dispose();
    });
  }, [waveObjs]);

  useFrame(({ clock }) => {
    if (!visible) return;
    const t = clock.getElapsedTime();
    const phiRad = phaseDeg * D2R;
    for (const item of waveObjs) {
      const { seg, eObj, bObj, combObj, N, combN, shift } = item;
      const eArr = eObj.geometry.attributes.position.array as Float32Array;
      const bArr = bObj.geometry.attributes.position.array as Float32Array;
      const cArr = combObj.geometry.attributes.position.array as Float32Array;

      const dx = seg.b[0] - seg.a[0];
      const dy = seg.b[1] - seg.a[1];
      const dz = seg.b[2] - seg.a[2];
      const L = Math.hypot(dx, dy, dz) || 1;
      // Transverse horizontal unit vector perpendicular to propagation in XY plane (for orthogonal B-field!)
      const hLen = Math.hypot(dx, dy) || 1;
      const perpX = -dy / hLen;
      const perpY = dx / hLen;
      const amp = 13.5;

      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        const bx = seg.a[0] + dx * u;
        const by = seg.a[1] + dy * u;
        const bz = seg.a[2] + dz * u;
        const env = Math.pow(Math.sin(u * Math.PI), 0.32);
        const s = Math.sin(u * L * 0.145 - t * 7.6 + shift * phiRad);
        const eVal = amp * env * s;
        const bVal = amp * 0.78 * env * s;

        eArr[i * 3] = bx;
        eArr[i * 3 + 1] = by;
        eArr[i * 3 + 2] = bz + eVal;

        bArr[i * 3] = bx + perpX * bVal;
        bArr[i * 3 + 1] = by + perpY * bVal;
        bArr[i * 3 + 2] = bz;
      }

      for (let k = 0; k < combN; k++) {
        const u = (k + 0.5) / combN;
        const bx = seg.a[0] + dx * u;
        const by = seg.a[1] + dy * u;
        const bz = seg.a[2] + dz * u;
        const env = Math.pow(Math.sin(u * Math.PI), 0.32);
        const eVal = amp * env * Math.sin(u * L * 0.145 - t * 7.6 + shift * phiRad);
        const o = k * 6;
        cArr[o] = bx; cArr[o + 1] = by; cArr[o + 2] = bz;
        cArr[o + 3] = bx; cArr[o + 4] = by; cArr[o + 5] = bz + eVal;
      }

      eObj.geometry.attributes.position.needsUpdate = true;
      bObj.geometry.attributes.position.needsUpdate = true;
      combObj.geometry.attributes.position.needsUpdate = true;
    }
  });

  if (!visible) return null;
  return (
    <group>
      {waveObjs.map((w, i) => (
        <React.Fragment key={i}>
          <primitive object={w.eObj} />
          <primitive object={w.bObj} />
          <primitive object={w.combObj} />
        </React.Fragment>
      ))}
    </group>
  );
}

function FiberCables({ fibers, components }: { fibers: FiberItem[]; components: ComponentItem[] }) {
  const catalog = useStudio((s) => s.catalog);
  const deleteFiber = useStudio((s) => s.deleteFiber);
  const byId = useMemo(() => Object.fromEntries(components.map((c) => [c.id, c])), [components]);

  const tubes = useMemo(() => {
    return fibers
      .map((f, fIdx) => {
        const a = byId[f.a[0]];
        const b = byId[f.b[0]];
        if (!a || !b) return null;
        const pA = worldPortPos(a, f.a[1], catalog?.components[a.type]?.ports);
        const pB = worldPortPos(b, f.b[1], catalog?.components[b.type]?.ports);
        const mid = pA.clone().add(pB).multiplyScalar(0.5);
        const lenM = Number(f.params?.length_m ?? 1);
        const pts: THREE.Vector3[] = [pA];

        if (lenM >= 1.2) {
          const perp = new THREE.Vector3(-(pB.y - pA.y), pB.x - pA.x, 0);
          if (perp.lengthSq() < 1) perp.set(0, 1, 0);
          perp.normalize().multiplyScalar((fIdx % 2 === 0 ? 1 : -1) * 44);
          const center = new THREE.Vector3(mid.x + perp.x, mid.y + perp.y, 7);
          const r = Math.min(34, 18 + Math.log2(lenM) * 5);
          for (let k = 0; k <= 6; k++) {
            const ang = (k / 6) * Math.PI * 2;
            pts.push(new THREE.Vector3(center.x + Math.cos(ang) * r, center.y + Math.sin(ang) * r, 7 + (k % 2) * 1.4));
          }
        } else {
          pts.push(new THREE.Vector3(mid.x, mid.y, Math.min(pA.z, pB.z, 14)));
        }
        pts.push(pB);

        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, lenM >= 1.2 ? 64 : 32, 1.8, 8, false);
        const isSM = String(f.params?.kind || 'Pol').startsWith('S');
        return { id: f.id, geo, color: isSM ? '#e9c21b' : '#2f78c4' };
      })
      .filter(Boolean) as Array<{ id: string; geo: THREE.TubeGeometry; color: string }>;
  }, [fibers, byId, catalog]);

  return (
    <group>
      {tubes.map((t) => (
        <mesh
          key={t.id}
          geometry={t.geo}
          castShadow
          onClick={(e) => {
            if (e.altKey || e.shiftKey) {
              e.stopPropagation();
              deleteFiber(t.id);
            }
          }}
        >
          <meshStandardMaterial color={t.color} roughness={0.42} metalness={0.26} />
        </mesh>
      ))}
    </group>
  );
}

// Sculpted Gaussian Quantum Wavepacket Pulse (elongated photon core + 3 harmonic phase-envelope rings + glowing wake!)
function WavepacketBeads({ beams }: { beams: BeamSegment[] }) {
  const wavePlaying = useStudio((s) => s.wavePlaying);
  const setWavePlaying = useStudio((s) => s.setWavePlaying);
  const progressRef = useRef(0);
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const activeBeams = useMemo(() => {
    return beams
      .filter((b) => !b.open && b.flux > 1)
      .slice(0, 10)
      .map((b) => {
        const a = new THREE.Vector3(...b.a);
        const end = new THREE.Vector3(...b.b);
        const dir = end.clone().sub(a);
        const len = dir.length() || 1;
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        return { seg: b, a, dir, len, quat, col: beamColor(b.nm) };
      });
  }, [beams]);

  useFrame(({ clock }, delta) => {
    if (!wavePlaying) { progressRef.current = 0; return; }
    progressRef.current += Math.min(delta, 0.05) * 0.54;
    if (progressRef.current >= 1) {
      progressRef.current = 0;
      setWavePlaying(false);
      labAudio.spadTick(true);
      return;
    }
    const u = progressRef.current;
    const t = clock.getElapsedTime();
    activeBeams.forEach((b, i) => {
      const g = groupRefs.current[i];
      if (!g) return;
      g.position.set(b.a.x + b.dir.x * u, b.a.y + b.dir.y * u, b.a.z + b.dir.z * u);
      const env = 0.65 + 0.45 * Math.sin(u * Math.PI);
      const breath = 1 + 0.14 * Math.sin(t * 28 + i);
      g.scale.set(env * breath, env, env * breath);
    });
  });

  if (!wavePlaying) return null;
  return (
    <group>
      {activeBeams.map((b, i) => {
        const hotCol = b.col.clone().lerp(new THREE.Color('#ffffff'), 0.65).multiplyScalar(4.8);
        const ringCol = b.col.clone().multiplyScalar(3.4);
        return (
          <group key={i} ref={(el) => { groupRefs.current[i] = el; }} quaternion={b.quat}>
            {/* White-hot elongated Gaussian photon core */}
            <mesh scale={[0.75, 2.4, 0.75]}>
              <sphereGeometry args={[4.4, 16, 12]} />
              <meshBasicMaterial color={hotCol} toneMapped={false} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
            {/* Outer Gaussian wavepacket envelope shell */}
            <mesh scale={[1.1, 3.2, 1.1]}>
              <sphereGeometry args={[5.4, 16, 12]} />
              <meshBasicMaterial color={ringCol} toneMapped={false} transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
            {/* 3 Harmonic phase-front rings along propagation axis */}
            {[-9.5, 0, 9.5].map((yOff, ri) => (
              <mesh key={ri} position={[0, yOff, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[ri === 1 ? 8.2 : 5.4, 0.75, 8, 28]} />
                <meshBasicMaterial color={hotCol} toneMapped={false} transparent opacity={ri === 1 ? 0.85 : 0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

// Upgraded Optical Breadboard Table (supports both tapped M6 optical steel & crisp 3D Block Mode drafting grid!)
function OpticalTable({
  tableW,
  tableD,
  isDark,
  blockMode,
  tableTex,
  blockGridTex,
}: {
  tableW: number;
  tableD: number;
  isDark: boolean;
  blockMode: boolean;
  tableTex: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  blockGridTex: THREE.CanvasTexture;
}) {
  const hw = tableW / 2;
  const hd = tableD / 2;
  const corners: Array<[number, number]> = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return (
    <group>
      {/* Top breadboard surfaces (separate WebGPU-safe meshes so material never swaps transiently to undefined!) */}
      <mesh position={[0, 0, 0]} receiveShadow visible={!blockMode}>
        <planeGeometry args={[tableW, tableD]} />
        <meshStandardMaterial
          map={tableTex.map}
          bumpMap={tableTex.bump}
          bumpScale={3.6}
          metalness={isDark ? 0.32 : 0.36}
          roughness={isDark ? 0.72 : 0.6}
          envMapIntensity={isDark ? 0.38 : 0.55}
          color={isDark ? '#8a95a3' : '#d2d8e0'}
        />
      </mesh>
      <mesh position={[0, 0, 0.05]} receiveShadow visible={blockMode}>
        <planeGeometry args={[tableW, tableD]} />
        <meshStandardMaterial
          map={blockGridTex}
          metalness={0.05}
          roughness={0.92}
          envMapIntensity={0.18}
        />
      </mesh>
      {/* Honeycomb steel core slab */}
      <mesh position={[0, 0, -29.5]}>
        <boxGeometry args={[tableW, tableD, 56]} />
        <meshStandardMaterial color={isDark ? '#12161c' : '#7b838a'} metalness={0.52} roughness={0.55} envMapIntensity={0.35} />
      </mesh>
      {/* Upper beveled brushed-stainless perimeter bezel (top face at z = -0.5, strictly below z = 0!) */}
      <mesh position={[0, 0, -3.0]}>
        <boxGeometry args={[tableW + 8, tableD + 8, 5]} />
        <meshStandardMaterial color={isDark ? '#6c7988' : '#9aa5b0'} metalness={0.82} roughness={0.32} envMapIntensity={0.48} />
      </mesh>
      {/* Lower machined structural trim band */}
      <mesh position={[0, 0, -54]}>
        <boxGeometry args={[tableW + 6, tableD + 6, 4.5]} />
        <meshStandardMaterial color={isDark ? '#2c333d' : '#656e78'} metalness={0.82} roughness={0.32} />
      </mesh>
      {/* 4 Machined Corner Vibration-Isolator Bumper Blocks + Brass Cap Bolts */}
      {corners.map(([cx, cy], i) => (
        <group key={i} position={[cx, cy, -24]}>
          <mesh material={MATS.black} castShadow>
            <boxGeometry args={[28, 28, 58]} />
          </mesh>
          <mesh position={[0, 0, 29.8]} rotation={[Math.PI / 2, 0, 0]} material={MATS.brass}>
            <cylinderGeometry args={[5.5, 5.5, 2.2, 6]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// Inner R3F Scene Controller: handles HDR IBL, 3-click Orbit/Pan, live 3D placement ghost, placement VFX, magnetic beam-snap, and Aim sightline
function SceneContent({
  bank,
  dropRef,
  dragOverRef,
}: {
  bank: ModelBank | null;
  dropRef: React.MutableRefObject<((e: React.DragEvent) => void) | null>;
  dragOverRef: React.MutableRefObject<((e: React.DragEvent) => void) | null>;
}) {
  const { camera, size, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const scene = useStudio((s) => s.scene);
  const beams = useStudio((s) => s.beams);
  const theme = useStudio((s) => s.theme);
  const navTool = useStudio((s) => s.navTool);
  const cameraPreset = useStudio((s) => s.cameraPreset);
  const inspectorOpen = useStudio((s) => s.inspectorOpen);
  const partsDrawerOpen = useStudio((s) => s.partsDrawerOpen);
  const wavesOn = useStudio((s) => s.wavesOn);
  const bloomOn = useStudio((s) => s.bloomOn);
  const tableSize = useStudio((s) => s.tableSize);
  const selectedId = useStudio((s) => s.selectedId);
  const hoveredId = useStudio((s) => s.hoveredId);
  const aimingFromId = useStudio((s) => s.aimingFromId);
  const placingPartType = useStudio((s) => s.placingPartType);
  const placingYaw = useStudio((s) => s.placingYaw);
  const placementBurst = useStudio((s) => s.placementBurst);
  const buildEpoch = useStudio((s) => s.buildEpoch);
  const recentPartId = useStudio((s) => s.recentPartId);
  const stepIdx = useStudio((s) => s.stepIdx);
  const inspTab = useStudio((s) => s.inspTab);
  const equations = useStudio((s) => s.equations);
  const snapMm = useStudio((s) => s.snapMm);
  const audioOn = useStudio((s) => s.audioOn);
  const sim = useStudio((s) => s.sim);
  const cameraResetTick = useStudio((s) => s.cameraResetTick);
  const movePart = useStudio((s) => s.movePart);
  const addComponent = useStudio((s) => s.addComponent);
  const setProjected = useStudio((s) => s.setProjected);

  const [tableW, tableD] = tableSize;
  const isDark = theme === 'dark';
  const blockMode = cameraPreset === 'block';
  const tableTex = useMemo(() => createTableTextures(1800, 1200), []);
  const blockGridTex = useMemo(() => createBlockGridTexture(1800, 1200, isDark), [isDark]);
  const aoTex = useMemo(() => createAoTexture(), []);
  const flareTex = useMemo(() => createFlareTexture(), []);
  const [beamSnapPt, setBeamSnapPt] = useState<[number, number, number] | null>(null);

  // Live 60fps ref-driven placement ghost coordinates (zero React re-renders while moving cursor!)
  const ghostPosRef = useRef<{ visible: boolean; x: number; y: number; z: number }>({ visible: false, x: 0, y: 0, z: 100 });
  const ghostSnapRef = useRef<[number, number, number] | null>(null);

  useEffect(() => {
    if (!placingPartType) {
      ghostPosRef.current.visible = false;
      ghostSnapRef.current = null;
    }
  }, [placingPartType]);

  useEffect(() => {
    tableTex.map.repeat.set(tableW / 25, tableD / 25);
    tableTex.bump.repeat.set(tableW / 25, tableD / 25);
    tableTex.map.needsUpdate = true;
    tableTex.bump.needsUpdate = true;
    blockGridTex.repeat.set(tableW / 100, tableD / 100);
    blockGridTex.needsUpdate = true;
  }, [tableTex, blockGridTex, tableW, tableD]);

  const dustGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 1400;
      pts[i * 3 + 1] = (Math.random() - 0.5) * 900;
      pts[i * 3 + 2] = 20 + Math.random() * 210;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    return g;
  }, []);
  const dustRef = useRef<THREE.Points>(null);
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const camInitRef = useRef(false);

  const dragRef = useRef<{ id: string; z: number; dx: number; dy: number; moved: boolean } | null>(null);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const clickAudioTimer = useRef(0);
  const projTick = useRef(0);
  const lastProjRef = useRef<Record<string, ProjectedPoint>>({});

  // Shared helper: project screen (clientX, clientY) onto optical plane z = 100 with grid & magnetic beam snap
  const computeTablePlacement = (clientX: number, clientY: number, partType: string, freeSnap = false) => {
    const r = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2);
    raycaster.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -100), hit)) return null;
    const snap = (v: number) => (!freeSnap && snapMm ? Math.round(v / snapMm) * snapMm : Math.round(v));
    let nx = Math.max(-1920, Math.min(1920, snap(hit.x)));
    let ny = Math.max(-1220, Math.min(1220, snap(hit.y)));
    let snappedBeam: [number, number, number] | null = null;

    if (!freeSnap && !SOURCE_TYPES.has(partType)) {
      const st = useStudio.getState();
      let bestDist = 18;
      for (const seg of st.beams) {
        const ax = seg.a[0], ay = seg.a[1], bx = seg.b[0], by = seg.b[1];
        const vx = bx - ax, vy = by - ay;
        const len2 = vx * vx + vy * vy;
        if (len2 < 25) continue;
        const t = Math.max(0.05, Math.min(0.95, ((nx - ax) * vx + (ny - ay) * vy) / len2));
        const px = ax + vx * t;
        const py = ay + vy * t;
        const dist = Math.hypot(nx - px, ny - py);
        if (dist < bestDist) {
          bestDist = dist;
          nx = Math.round(px);
          ny = Math.round(py);
          snappedBeam = [nx, ny, 100];
        }
      }
    }
    return { x: nx, y: ny, snappedBeam };
  };

  // Native all-3-click + touch Orbit/Pan (Left=Orbit, Middle/Right=Pan, 2-finger touch=Pan+Zoom)
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    ctrl.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    ctrl.screenSpacePanning = false;
  }, [navTool]);

  // Register HTML5 Drag-Over (live 3D cutout ghost!) & Drop-on-Table handlers
  useEffect(() => {
    dragOverRef.current = (e: React.DragEvent) => {
      const pType = useStudio.getState().placingPartType;
      if (!pType) return;
      const res = computeTablePlacement(e.clientX, e.clientY, pType, e.shiftKey);
      if (res) {
        ghostPosRef.current = { visible: true, x: res.x, y: res.y, z: 100 };
        ghostSnapRef.current = res.snappedBeam;
      }
    };
    dropRef.current = (e: React.DragEvent) => {
      const partType = e.dataTransfer.getData('application/x-quantumlab-part') || useStudio.getState().placingPartType;
      if (!partType) return;
      const yaw = useStudio.getState().placingYaw;
      const res = computeTablePlacement(e.clientX, e.clientY, partType, e.shiftKey);
      ghostPosRef.current.visible = false;
      ghostSnapRef.current = null;
      if (res) {
        addComponent(partType, [res.x, res.y, 100], yaw);
      } else {
        addComponent(partType, undefined, yaw);
      }
    };
    return () => {
      dropRef.current = null;
      dragOverRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, raycaster, snapMm, addComponent, dropRef, dragOverRef]);

  // Interactive Click-to-Place mode: track cursor live on the optical table & quick-click to seat the cutout model (drag still orbits!)
  useEffect(() => {
    if (!placingPartType) return;
    const dom = gl.domElement;
    let downPos: { x: number; y: number } | null = null;
    const onMove = (e: PointerEvent) => {
      const res = computeTablePlacement(e.clientX, e.clientY, placingPartType, e.shiftKey);
      if (res) {
        ghostPosRef.current = { visible: true, x: res.x, y: res.y, z: 100 };
        ghostSnapRef.current = res.snappedBeam;
      }
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (e.button !== 0 || !downPos) return;
      const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      downPos = null;
      if (moved >= 6) return;
      const res = computeTablePlacement(e.clientX, e.clientY, placingPartType, e.shiftKey);
      if (!res) return;
      const yaw = useStudio.getState().placingYaw;
      ghostPosRef.current.visible = false;
      ghostSnapRef.current = null;
      addComponent(placingPartType, [res.x, res.y, 100], yaw);
    };
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointerup', onUp);
    return () => {
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointerup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placingPartType, camera, gl, snapMm, addComponent]);

  // Auto-frame camera according to active Camera Preset with buttery smooth Three.js flight
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const box = new THREE.Box3();
    for (const c of scene.components) box.expandByPoint(new THREE.Vector3(...c.pos));
    if (box.isEmpty()) box.set(new THREE.Vector3(-300, -150, 0), new THREE.Vector3(300, 150, 100));
    const center = box.getCenter(new THREE.Vector3());
    const span = box.getSize(new THREE.Vector3());
    const dist = Math.max(span.x + 440, span.y + 400, 760) * 1.12;
    const rightBias = (inspectorOpen ? 100 : 0) - (partsDrawerOpen ? 80 : 0);

    const nextTarget = new THREE.Vector3();
    const nextPos = new THREE.Vector3();
    if (cameraPreset === 'top') {
      nextTarget.set(center.x + rightBias * 0.7, center.y, 80);
      nextPos.set(center.x + rightBias * 0.7, center.y - 12, dist * 1.32);
    } else if (cameraPreset === 'block') {
      nextTarget.set(center.x + rightBias * 0.75, center.y + 10, 60);
      nextPos.set(center.x + rightBias * 0.55 - dist * 0.14, center.y - dist * 0.52, 60 + dist * 0.98);
    } else {
      nextTarget.set(center.x + rightBias, center.y + 20, 75);
      nextPos.set(center.x + 40 - dist * 0.18, center.y - dist * 0.8, 75 + dist * 0.76);
    }

    if (!camInitRef.current) {
      camInitRef.current = true;
      ctrl.target.copy(nextTarget);
      camera.position.copy(nextPos);
      ctrl.update();
    } else {
      camGoalRef.current = { pos: nextPos, target: nextTarget };
    }
  }, [cameraResetTick, cameraPreset, camera]);

  // Global pointer listeners for drag-on-table + Magnetic Beam-Snapping + Auto-Expanding Table
  useEffect(() => {
    const dom = gl.domElement;
    const snap = (v: number, free: boolean) => (!free && snapMm ? Math.round(v / snapMm) * snapMm : Math.round(v));
    const projectPlane = (e: PointerEvent, zPlane: number) => {
      const r = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
      raycaster.setFromCamera(ndc, camera);
      const out = new THREE.Vector3();
      return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -zPlane), out) ? out : null;
    };
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const p = projectPlane(e, d.z);
      if (!p) return;
      const st = useStudio.getState();
      const comp = st.scene.components.find((c) => c.id === d.id);
      if (!comp) return;
      let nx = Math.max(-1920, Math.min(1920, snap(p.x + d.dx, e.shiftKey)));
      let ny = Math.max(-1220, Math.min(1220, snap(p.y + d.dy, e.shiftKey)));

      let snappedBeam: [number, number, number] | null = null;
      if (!e.altKey && !SOURCE_TYPES.has(comp.type)) {
        let bestDist = 18;
        for (const seg of st.beams) {
          const ax = seg.a[0], ay = seg.a[1], bx = seg.b[0], by = seg.b[1];
          const vx = bx - ax, vy = by - ay;
          const len2 = vx * vx + vy * vy;
          if (len2 < 25) continue;
          if (Math.hypot(ax - comp.pos[0], ay - comp.pos[1]) < 15) continue;
          const t = Math.max(0.05, Math.min(0.95, ((nx - ax) * vx + (ny - ay) * vy) / len2));
          const px = ax + vx * t;
          const py = ay + vy * t;
          const dist = Math.hypot(nx - px, ny - py);
          if (dist < bestDist) {
            bestDist = dist;
            nx = Math.round(px);
            ny = Math.round(py);
            snappedBeam = [nx, ny, comp.pos[2]];
          }
        }
      }
      setBeamSnapPt(snappedBeam);

      if (nx !== comp.pos[0] || ny !== comp.pos[1]) {
        d.moved = true;
        movePart(d.id, [nx, ny, comp.pos[2]], false);
      }
    };
    const onUp = () => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      setBeamSnapPt(null);
      if (controlsRef.current) controlsRef.current.enabled = true;
      if (d.moved) {
        const comp = useStudio.getState().scene.components.find((c) => c.id === d.id);
        if (comp) movePart(d.id, comp.pos, true);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [camera, gl, movePart, raycaster, snapMm]);

  const handleStartDrag = (id: string, zHit: number, hitPt: THREE.Vector3) => {
    const comp = scene.components.find((c) => c.id === id);
    if (!comp) return;
    if (controlsRef.current) controlsRef.current.enabled = false;
    dragRef.current = { id, z: zHit, dx: comp.pos[0] - hitPt.x, dy: comp.pos[1] - hitPt.y, moved: false };
  };

  const aimFromComp = aimingFromId ? scene.components.find((c) => c.id === aimingFromId) : null;
  const aimHoverComp = aimingFromId && hoveredId && hoveredId !== aimingFromId ? scene.components.find((c) => c.id === hoveredId) : null;

  // 100% WebGPU-safe dashed aim guide using instanced cylinder dashes
  const aimGuideDashes = useMemo(() => {
    if (!aimFromComp || !aimHoverComp) return [];
    const a = new THREE.Vector3(...aimFromComp.pos);
    const b = new THREE.Vector3(...aimHoverComp.pos);
    const diff = new THREE.Vector3().subVectors(b, a);
    const len = diff.length();
    if (len < 6) return [];
    const dir = diff.clone().normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const stride = 22;
    const dashLen = 11;
    const count = Math.min(48, Math.max(1, Math.floor(len / stride)));
    const out: Array<{ pos: [number, number, number]; quat: THREE.Quaternion; len: number }> = [];
    for (let i = 0; i < count; i++) {
      const distAlong = (i + 0.5) * (len / count);
      const pt = a.clone().addScaledVector(dir, distAlong);
      out.push({ pos: [pt.x, pt.y, pt.z], quat, len: Math.min(dashLen, len / count - 4) });
    }
    return out;
  }, [aimFromComp, aimHoverComp]);

  const eqStepPart = equations?.steps?.[stepIdx]?.part || scene.components[stepIdx]?.id || null;
  const phaseComp = scene.components.find((c) => c.type === 'phase');
  const phaseDeg = Number(phaseComp?.params?.phase_deg ?? 0);

  useFrame((_, delta) => {
    if (dustRef.current) dustRef.current.rotation.z += delta * 0.012;

    if (camGoalRef.current && controlsRef.current) {
      const k = 1 - Math.exp(-Math.min(delta, 0.05) * 7.8);
      camera.position.lerp(camGoalRef.current.pos, k);
      controlsRef.current.target.lerp(camGoalRef.current.target, k);
      controlsRef.current.update();
      if (
        camera.position.distanceTo(camGoalRef.current.pos) < 1.2 &&
        controlsRef.current.target.distanceTo(camGoalRef.current.target) < 1.2
      ) {
        camera.position.copy(camGoalRef.current.pos);
        controlsRef.current.target.copy(camGoalRef.current.target);
        controlsRef.current.update();
        camGoalRef.current = null;
      }
    }

    if (audioOn && sim?.detectors) {
      clickAudioTimer.current -= delta;
      if (clickAudioTimer.current <= 0) {
        const rates = Object.values(sim.detectors).map((d) => d.rate ?? 0);
        const maxR = Math.max(0, ...rates);
        if (maxR > 50) labAudio.spadTick(Math.random() > 0.3);
        clickAudioTimer.current = 0.065 + Math.random() * 0.2;
      }
    }

    projTick.current++;
    if (projTick.current % 3 === 0) {
      const prev = lastProjRef.current;
      const next: Record<string, ProjectedPoint> = {};
      const tmp = new THREE.Vector3();
      let changed = Object.keys(prev).length !== scene.components.length;
      for (const c of scene.components) {
        tmp.set(c.pos[0], c.pos[1], c.pos[2] + 40).project(camera);
        const nx = Math.round(((tmp.x + 1) / 2) * size.width * 2) / 2;
        const ny = Math.round(((1 - tmp.y) / 2) * size.height * 2) / 2;
        const nb = tmp.z > 1;
        next[c.id] = { x: nx, y: ny, behind: nb };
        const p = prev[c.id];
        if (!p || p.behind !== nb || Math.abs(p.x - nx) > 0.75 || Math.abs(p.y - ny) > 0.75) {
          changed = true;
        }
      }
      if (changed) {
        lastProjRef.current = next;
        setProjected(next);
      }
    }
  });

  const selComp = scene.components.find((c) => c.id === selectedId);
  const hovComp = scene.components.find((c) => c.id === hoveredId && c.id !== selectedId);
  const stepComp = inspTab === 'derivation' ? scene.components.find((c) => c.id === eqStepPart) : null;

  return (
    <>
      <color attach="background" args={[isDark ? '#0B0B0D' : '#EEF0F5']} />
      <LabEnvironment isDark={isDark} />
      <ambientLight intensity={isDark ? 0.34 : 0.75} />
      <hemisphereLight args={[isDark ? '#b8d0f8' : '#ffffff', isDark ? '#14171e' : '#8d929c', isDark ? 0.48 : 0.72]} />
      <directionalLight
        position={[-480, -680, 1280]}
        intensity={isDark ? 1.48 : 2.35}
        color="#fff6ec"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-tableW * 0.6}
        shadow-camera-right={tableW * 0.6}
        shadow-camera-top={tableD * 0.65}
        shadow-camera-bottom={-tableD * 0.65}
        shadow-camera-near={100}
        shadow-camera-far={3800}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[820, 900, 520]} intensity={isDark ? 0.68 : 0.35} color="#8bb8ff" />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        onStart={() => { camGoalRef.current = null; }}
        maxPolarAngle={Math.PI * 0.488}
        minDistance={120}
        maxDistance={4200}
        enableDamping
        dampingFactor={0.08}
        panSpeed={1.15}
      />

      {isDark && bloomOn && <BloomRig />}

      {/* Upgraded Optical Breadboard Table (M6 Steel or 3D Block Mode Drafting Grid) */}
      <OpticalTable tableW={tableW} tableD={tableD} isDark={isDark} blockMode={blockMode} tableTex={tableTex} blockGridTex={blockGridTex} />

      {isDark && (
        <points ref={dustRef} geometry={dustGeo}>
          <pointsMaterial color="#9ec5ff" size={2.2} transparent opacity={0.14} depthWrite={false} />
        </points>
      )}

      {/* Precision CAD Selection Reticle + Delicate Hover Ring + WebGPU-Safe Aim Guide */}
      {selComp && <SelectionReticle comp={selComp} />}
      {hovComp && !placingPartType && (
        <mesh position={[hovComp.pos[0], hovComp.pos[1], 0.8]}>
          <ringGeometry args={[26.5, 27.6, 56]} />
          <meshBasicMaterial color={aimingFromId ? '#34C37A' : '#80B4FF'} side={THREE.DoubleSide} transparent opacity={aimingFromId ? 0.85 : 0.52} depthWrite={false} />
        </mesh>
      )}
      {stepComp && (
        <mesh position={[stepComp.pos[0], stepComp.pos[1], 0.85]}>
          <ringGeometry args={[34, 35.4, 56]} />
          <meshBasicMaterial color="#34C37A" side={THREE.DoubleSide} transparent opacity={0.78} depthWrite={false} />
        </mesh>
      )}
      {beamSnapPt && (
        <mesh position={[beamSnapPt[0], beamSnapPt[1], beamSnapPt[2]]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[14, 17, 32]} />
          <meshBasicMaterial color="#4D8EF7" toneMapped={false} side={THREE.DoubleSide} transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
      {aimGuideDashes.length > 0 && (
        <group>
          {aimGuideDashes.map((d, i) => (
            <mesh key={i} position={d.pos} quaternion={d.quat}>
              <cylinderGeometry args={[1.35, 1.35, Math.max(3, d.len), 8]} />
              <meshBasicMaterial color="#34C37A" toneMapped={false} transparent opacity={0.92} />
            </mesh>
          ))}
        </group>
      )}

      {/* Live 3D Cutout Placement Ghost + Multi-Layered Placement VFX */}
      {placingPartType && (
        <PlacementGhost3D
          partType={placingPartType}
          yawDeg={placingYaw}
          blockMode={blockMode}
          isDark={isDark}
          bank={bank}
          ghostRef={ghostPosRef}
          snapPtRef={ghostSnapRef}
        />
      )}
      <PlacementBurstVFX burst={placementBurst} />

      {/* All Optical Bench Components */}
      {scene.components.map((c, idx) => (
        <OpticPart
          key={c.id}
          item={c}
          index={idx}
          buildEpoch={buildEpoch}
          isRecent={c.id === recentPartId}
          isHovered={c.id === hoveredId}
          blockMode={blockMode}
          isDark={isDark}
          bank={bank}
          aoTex={aoTex}
          detectorRate={sim?.detectors?.[c.id]?.rate ?? sim?.detectors?.[c.id]?.photon_flux}
          onStartDrag={handleStartDrag}
        />
      ))}

      <FiberCables fibers={scene.fibers} components={scene.components} />
      <BeamsLayer beams={beams} isDark={isDark} flareTex={flareTex} />
      <EFieldWaves beams={beams} visible={wavesOn} phaseDeg={phaseDeg} />
      <WavepacketBeads beams={beams} />
    </>
  );
}

export const Bench3D: React.FC = () => {
  const [bank, setBank] = useState<ModelBank | null>(null);
  const placingPartType = useStudio((s) => s.placingPartType);
  const setRadialPos = useStudio((s) => s.setRadialPos);
  const selectPart = useStudio((s) => s.selectPart);
  const dropRef = useRef<((e: React.DragEvent) => void) | null>(null);
  const dragOverRef = useRef<((e: React.DragEvent) => void) | null>(null);
  const rightDownRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    loadModelBank('/models.bin').then(setBank).catch(() => setBank(null));
  }, []);

  return (
    <div
      className="fixed inset-0"
      style={{ cursor: placingPartType ? 'crosshair' : 'default' }}
      onPointerDown={(e) => {
        if (e.button === 2) rightDownRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerLeave={() => {
        useStudio.getState().setHoveredId(null);
        document.body.style.cursor = '';
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        // Right-click while placing cancels placement cleanly; otherwise quick right-click pops Radial Wheel
        if (useStudio.getState().placingPartType) {
          useStudio.getState().setPlacingPart(null);
          return;
        }
        const down = rightDownRef.current;
        rightDownRef.current = null;
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
          setRadialPos({ x: e.clientX, y: e.clientY });
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        dragOverRef.current?.(e);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dropRef.current?.(e);
      }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 35, near: 5, far: 10000, up: [0, 0, 1], position: [-140, -640, 580] }}
        gl={async (props) => {
          const renderer = new WebGPURenderer({
            canvas: props.canvas as HTMLCanvasElement,
            antialias: true,
            powerPreference: 'high-performance',
          });
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.08;
          renderer.shadowMap.enabled = true;
          await renderer.init();
          const isWebGPU = Boolean((renderer.backend as { isWebGPUBackend?: boolean } | undefined)?.isWebGPUBackend);
          useStudio.getState().setGpuBackend(isWebGPU ? 'WebGPU' : 'WebGL2');
          return renderer as unknown as THREE.WebGLRenderer;
        }}
        onPointerMissed={() => {
          if (!useStudio.getState().placingPartType) selectPart(null);
        }}
      >
        <SceneContent bank={bank} dropRef={dropRef} dragOverRef={dragOverRef} />
      </Canvas>
    </div>
  );
};
