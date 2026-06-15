import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { gsap } from 'gsap';
import { Hands, type Results } from '@mediapipe/hands';
import { Camera } from '@mediapipe/camera_utils';

const PARTICLE_COUNT = 12000;
const CAKE_RADIUS = 12;
type GestureName = 'none' | 'one' | 'two' | 'three' | 'four' | 'fist' | 'open';

// Custom Shader Material for glowing golden particles
const particleVertexShader = `
  attribute float size;
  attribute float alpha;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;
  
  void main() {
    vColor = color;
    vAlpha = alpha;
    vSize = size;
    
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (300.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const particleFragmentShader = `
  uniform float time;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;
  
  void main() {
    vec2 center = gl_PointCoord - vec2(0.5);
    float dist = length(center);
    
    float alpha = vAlpha * 0.86 * (1.0 - smoothstep(0.0, 0.62, dist));
    
    // Multiple twinkle frequencies for rich sparkle effect
    float twinkle1 = sin(time * 4.0 + vSize * 15.0) * 0.4 + 0.6;
    float twinkle2 = sin(time * 6.5 + vSize * 8.0) * 0.3 + 0.7;
    float twinkle3 = sin(time * 2.0 + vSize * 20.0) * 0.2 + 0.8;
    float combinedTwinkle = (twinkle1 + twinkle2 + twinkle3) / 3.0;
    
    // Preserve original colors while adding sparkle
    // Only apply golden tint to particles that are already gold/yellow
    float isGold = step(0.5, vColor.r + vColor.g - vColor.b); // Detect gold/yellow colors
    vec3 goldenBoost = vec3(0.95, 0.85, 0.62);
    vec3 colorBoost = mix(vColor, vColor * goldenBoost, isGold * 0.25);
    
    vec3 sparkleColor = colorBoost * (1.34 + combinedTwinkle * 0.35);
    
    // Add inner glow for extra shine (white glow, preserves color)
    float innerGlow = 1.0 - smoothstep(0.0, 0.3, dist);
    sparkleColor += vec3(1.0, 0.92, 0.82) * innerGlow * 0.1;
    
    alpha *= (0.84 + combinedTwinkle * 0.14);
    
    gl_FragColor = vec4(sparkleColor, alpha);
  }
`;

// 3D Noise function for explosion state
function noise3D(x: number, y: number, z: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

const GestureTree: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  
  // UI States
  const [cameraStatus, setCameraStatus] = useState<'LOADING' | 'ACTIVE' | 'ERROR'>('LOADING');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [candleLit, setCandleLit] = useState(false);
  const [showBirthdayCard, setShowBirthdayCard] = useState(false);
  const [showBlessing, setShowBlessing] = useState(false);

  // Logic Refs
  const isPinchingRef = useRef(true);
  const pinchStrengthRef = useRef(1);
  const rotationTargetRef = useRef({ x: 0, y: 0 });
  const rotationCurrentRef = useRef({ x: 0, y: 0 });
  const timeRef = useRef(0);
  const gestureCandidateRef = useRef<{ name: GestureName; frames: number }>({ name: 'none', frames: 0 });
  const activeGestureRef = useRef<GestureName>('none');
  const lastMultiFingerSeenAtRef = useRef(0);
  const lastGestureTriggerRef = useRef<Record<GestureName, number>>({
    none: 0,
    one: 0,
    two: 0,
    three: 0,
    four: 0,
    fist: 0,
    open: 0,
  });
  const candleLitRef = useRef(false);
  const showCardRef = useRef(false);
  
  // Three.js Refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const particlesRef = useRef<THREE.Points | null>(null);
  const cakeOutlineRef = useRef<THREE.Points | null>(null);
  const treeGroupRef = useRef<THREE.Group | null>(null);
  const flameRef = useRef<THREE.Sprite | null>(null);
  const candleFlamesRef = useRef<THREE.Points | null>(null);
  const candleRef = useRef<THREE.Mesh | null>(null);
  const snowParticlesRef = useRef<THREE.Points | null>(null);
  const ambientCakeParticlesRef = useRef<THREE.Points | null>(null);
  const cardParticlesRef = useRef<THREE.Points | null>(null);
  const fireworksRef = useRef<any[]>([]);
  
  // Particle system data
  const positionsRef = useRef<Float32Array | null>(null);
  const velocitiesRef = useRef<Float32Array | null>(null);
  const targetTreeRef = useRef<Float32Array | null>(null);
  const targetExplodedRef = useRef<Float32Array | null>(null);
  const sizesRef = useRef<Float32Array | null>(null);
  const alphasRef = useRef<Float32Array | null>(null);

  // 1. Initialize Three.js with Post-Processing
  useEffect(() => {
    if (!containerRef.current) return;

    // Scene Setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.02);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0, 35); 
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      powerPreference: 'high-performance',
        alpha: false, 
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000);
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Post-Processing Setup (UnrealBloomPass for cinematic glow)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.35,
      0.25,
      0.88
    );
    composer.addPass(bloomPass);
    composerRef.current = composer;

    // Particle System Setup
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const velocities = new Float32Array(PARTICLE_COUNT * 3);
    const targetTree = new Float32Array(PARTICLE_COUNT * 3);
    const targetExploded = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);
    const alphas = new Float32Array(PARTICLE_COUNT);
    
    const colorCake = new THREE.Color(0xff9ec7);
    const colorCakeDeep = new THREE.Color(0xff6fa8);
    const colorCream = new THREE.Color(0xfff2d8);
    const colorIcing = new THREE.Color(0xffffff);
    const colorBerry = new THREE.Color(0xff3f7f);
    const colorBlue = new THREE.Color(0x75ddff);
    const colorMint = new THREE.Color(0x9ff3d5);
    const colorGold = new THREE.Color(0xffd166);
    const colorCandle = new THREE.Color(0x7bdff2);
    const colorFlame = new THREE.Color(0xff8c1a);
    const tempColor = new THREE.Color();

    // Initialize particle positions and targets
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;

      // Birthday cake target: stacked cylinders, frosting rings, candle, and flame sparks.
      const pct = i / PARTICLE_COUNT;
      const angle = i * 2.399963229728653;
      let radius = CAKE_RADIUS;
      let y = 0;
      let r = 0;
      let targetX = 0;
      let targetZ = 0;

      if (pct < 0.64) {
        const tierPick = Math.random();
        const tier =
          tierPick < 0.48
            ? { bottom: -8.8, top: -4.35, radius: 11.8, color: colorCake }
            : tierPick < 0.78
            ? { bottom: -3.9, top: 0.45, radius: 8.9, color: colorCream }
            : { bottom: 0.9, top: 5.05, radius: 6.15, color: colorCakeDeep };
        const surfaceBias = Math.random();
        radius = surfaceBias > 0.72
          ? tier.radius * (0.9 + Math.random() * 0.1)
          : tier.radius * Math.sqrt(Math.random()) * 0.98;
        y = tier.bottom + Math.random() * (tier.top - tier.bottom);
        r = radius;
        targetX = Math.cos(angle) * r + (Math.random() - 0.5) * 0.22;
        targetZ = Math.sin(angle) * r * 0.72 + (Math.random() - 0.5) * 0.22;
        const sideGlow = 0.88 + (targetZ / (tier.radius * 0.72) + 1) * 0.13;
        tempColor.copy(tier.color).lerp(colorIcing, Math.random() * 0.12).multiplyScalar(sideGlow);
      } else if (pct < 0.82) {
        const rings = [
          { y: -4.1, radius: 11.9, waves: 18 },
          { y: 0.65, radius: 8.9, waves: 15 },
          { y: 5.25, radius: 6.15, waves: 12 },
        ];
        const ring = rings[Math.floor(Math.random() * rings.length)];
        const scallop = Math.sin(angle * ring.waves) * 0.42;
        const drip = Math.random() > 0.54 ? -Math.random() * (0.8 + Math.random() * 1.5) : 0;
        radius = ring.radius + scallop + (Math.random() - 0.5) * 0.45;
        y = ring.y + drip + (Math.random() - 0.5) * 0.24;
        r = radius;
        targetX = Math.cos(angle) * r + (Math.random() - 0.5) * 0.18;
        targetZ = Math.sin(angle) * r * 0.72 + (Math.random() - 0.5) * 0.18;
        tempColor.copy(Math.random() > 0.72 ? colorBerry : colorIcing).lerp(colorCream, Math.random() * 0.35).multiplyScalar(1.16 + Math.random() * 0.18);
      } else if (pct < 0.89) {
        const candyAngle = Math.random() * Math.PI * 2;
        const candyRadius = 1.05 * Math.sqrt(Math.random());
        const orbit = 1.2 + Math.random() * 10.6;
        const tierY = Math.random() > 0.45 ? 5.55 : Math.random() > 0.5 ? 0.9 : -4.0;
        targetX = Math.cos(candyAngle) * orbit + Math.cos(angle) * candyRadius;
        y = tierY + Math.random() * 0.65;
        targetZ = Math.sin(candyAngle) * orbit * 0.55 + Math.sin(angle) * candyRadius * 0.4;
        const candyPick = Math.random();
        tempColor.copy(candyPick < 0.34 ? colorBerry : candyPick < 0.67 ? colorGold : colorMint).multiplyScalar(1.2 + Math.random() * 0.3);
      } else if (pct < 0.94) {
        const candleXs = [-4.4, -2.2, 0, 2.2, 4.4];
        const candleX = candleXs[Math.floor(Math.random() * candleXs.length)];
        const candleAngle = Math.random() * Math.PI * 2;
        radius = 0.38 * Math.sqrt(Math.random());
        y = 5.25 + Math.random() * 4.25;
        targetX = candleX + Math.cos(candleAngle) * radius;
        targetZ = 0.42 + Math.sin(candleAngle) * radius * 0.55;
        tempColor.copy(Math.random() > 0.5 ? colorCandle : colorBlue).multiplyScalar(1.25);
      } else if (pct < 0.945) {
        const candleXs = [-4.4, -2.2, 0, 2.2, 4.4];
        const candleX = candleXs[Math.floor(Math.random() * candleXs.length)];
        const wickAngle = Math.random() * Math.PI * 2;
        radius = 0.12 * Math.sqrt(Math.random());
        y = 9.45 + Math.random() * 0.35;
        targetX = candleX + Math.cos(wickAngle) * radius;
        targetZ = 0.5 + Math.sin(wickAngle) * radius * 0.45;
        tempColor.set(0x3a2a24).multiplyScalar(0.75 + Math.random() * 0.25);
      } else if (pct < 0.975) {
        const berryAngle = Math.random() * Math.PI * 2;
        const berryRadius = 1.15 * Math.sqrt(Math.random());
        const orbit = 1.5 + Math.random() * 4.2;
        targetX = Math.cos(berryAngle) * orbit + Math.cos(angle) * berryRadius;
        y = 5.7 + Math.random() * 1.15;
        targetZ = Math.sin(berryAngle) * orbit * 0.55 + Math.sin(angle) * berryRadius * 0.45;
        tempColor.copy(colorBerry).multiplyScalar(1.35 + Math.random() * 0.25);
      } else {
        radius = 12.5 + Math.random() * 5.8;
        y = -6 + Math.random() * 16;
        r = radius;
        targetX = Math.cos(angle) * r;
        targetZ = Math.sin(angle) * r * 0.68;
        tempColor.setHSL(Math.random() > 0.5 ? 0.93 + Math.random() * 0.04 : 0.13 + Math.random() * 0.04, 0.75, 0.68);
      }

      targetTree[i3] = targetX;
      targetTree[i3 + 1] = y + (Math.random() - 0.5) * 0.25;
      targetTree[i3 + 2] = targetZ;

      // Exploded State (3D Noise Distribution)
      const spread = 60;
      const noiseX = noise3D(i, 0, 0);
      const noiseY = noise3D(0, i, 0);
      const noiseZ = noise3D(0, 0, i);
      
      targetExploded[i3] = (noiseX - 0.5) * spread;
      targetExploded[i3 + 1] = (noiseY - 0.5) * spread;
      targetExploded[i3 + 2] = (noiseZ - 0.5) * spread;

      // Open directly as a readable cake; open-palm gesture sends it back to stardust.
      positions[i3] = targetTree[i3];
      positions[i3 + 1] = targetTree[i3 + 1];
      positions[i3 + 2] = targetTree[i3 + 2];

      // Initial velocities (zero)
      velocities[i3] = 0;
      velocities[i3 + 1] = 0;
      velocities[i3 + 2] = 0;

        colors[i3] = tempColor.r;
      colors[i3 + 1] = tempColor.g;
      colors[i3 + 2] = tempColor.b;

      // Sizes and alphas (variation for depth)
      sizes[i] = 0.55 + Math.random() * 0.55;
      alphas[i] = 0.48 + Math.random() * 0.28;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));

    // Custom Shader Material
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
      },
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
        blending: THREE.NormalBlending,
        depthWrite: false,
        transparent: true,
      vertexColors: true,
    });

    const particles = new THREE.Points(geometry, material);
    particlesRef.current = particles;
    
    // Group for rotation
    const treeGroup = new THREE.Group();
    treeGroup.add(particles);
    // 向上移动整棵树，上下都留有空白
    treeGroup.position.y = 2; // 向上移动2个单位，上下平衡
    scene.add(treeGroup);
    treeGroupRef.current = treeGroup;

    const cakeSolidResources: Array<{ geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; baseOpacity: number }> = [];
    const addCakeCylinder = (
      radius: number,
      height: number,
      y: number,
      color: number,
      opacity: number,
      scaleZ = 0.58
    ) => {
      const geometry = new THREE.CylinderGeometry(radius, radius, height, 96, 1, false);
      const material = new THREE.MeshStandardMaterial({
        color,
        transparent: true,
        opacity,
        roughness: 0.72,
        metalness: 0.02,
        emissive: color,
        emissiveIntensity: 0.08,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = y;
      mesh.scale.z = scaleZ;
      treeGroup.add(mesh);
      cakeSolidResources.push({ geometry, material, baseOpacity: opacity });
      return mesh;
    };

    // Subtle solid cake scaffold makes the particle model read as cake immediately.
    addCakeCylinder(12.2, 4.4, -6.6, 0xff8fba, 0.42);
    addCakeCylinder(12.1, 0.62, -4.1, 0xfff7e8, 0.7);
    addCakeCylinder(9.05, 4.1, -1.7, 0xffbfd9, 0.42);
    addCakeCylinder(8.9, 0.62, 0.65, 0xfff7e8, 0.72);
    addCakeCylinder(6.3, 3.7, 3.1, 0xff73a9, 0.46);
    addCakeCylinder(6.15, 0.72, 5.2, 0xfff7e8, 0.78);

    const addRibbon = (y: number, radius: number, color: number, opacity = 0.52) => {
      const geometry = new THREE.TorusGeometry(radius, 0.1, 12, 160);
      const material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.18,
        transparent: true,
        opacity,
        roughness: 0.42,
        metalness: 0.05,
      });
      const ribbon = new THREE.Mesh(geometry, material);
      ribbon.rotation.x = Math.PI / 2;
      ribbon.scale.z = 0.58;
      ribbon.position.y = y;
      treeGroup.add(ribbon);
      cakeSolidResources.push({ geometry, material, baseOpacity: opacity });
    };

    addRibbon(-4.35, 12.15, 0xffe7a8, 0.62);
    addRibbon(0.42, 8.9, 0xff7fb8, 0.58);
    addRibbon(5.0, 6.2, 0xffe7a8, 0.66);

    // Store refs
    positionsRef.current = positions;
    velocitiesRef.current = velocities;
    targetTreeRef.current = targetTree;
    targetExplodedRef.current = targetExploded;
    sizesRef.current = sizes;
    alphasRef.current = alphas;

    const outlinePositions: number[] = [];
    const outlineColors: number[] = [];
    const pushOutlinePoint = (x: number, y: number, z: number, color: THREE.Color, jitter = 0.05) => {
      outlinePositions.push(
        x + (Math.random() - 0.5) * jitter,
        y + (Math.random() - 0.5) * jitter,
        z + (Math.random() - 0.5) * jitter
      );
      outlineColors.push(color.r, color.g, color.b);
    };
    const addEllipseRing = (y: number, rx: number, rz: number, color: THREE.Color, count = 260) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        pushOutlinePoint(Math.cos(a) * rx, y, Math.sin(a) * rz, color, 0.08);
      }
    };
    const addFrostingWave = (y: number, rx: number, z: number, color: THREE.Color, count = 220) => {
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const x = (t - 0.5) * rx * 2;
        const wave = Math.abs(Math.sin(t * Math.PI * 12));
        pushOutlinePoint(x, y - wave * 0.75, z, color, 0.1);
      }
    };
    const addVerticalEdges = (top: number, bottom: number, rx: number, rz: number, color: THREE.Color) => {
      [-1, 1].forEach((side) => {
        for (let i = 0; i < 90; i++) {
          const t = i / 89;
          pushOutlinePoint(side * rx, bottom + (top - bottom) * t, rz * 0.08, color, 0.08);
        }
      });
      for (let i = 0; i < 180; i++) {
        const t = i / 179;
        const x = (t - 0.5) * rx * 2;
        pushOutlinePoint(x, bottom, rz * 0.72, color, 0.08);
      }
    };

    const creamGlow = new THREE.Color(0xe8d5bd);
    const pinkGlow = new THREE.Color(0xd66f9a);
    const blueGlow = new THREE.Color(0x5aa9c0);
    const flameGlow = new THREE.Color(0xffb02e);
    const flamePositions: number[] = [];
    const flameColors: number[] = [];
    const pushFlamePoint = (x: number, y: number, z: number, color: THREE.Color) => {
      flamePositions.push(x, y, z);
      flameColors.push(color.r, color.g, color.b);
    };

    [
      { top: -4.2, bottom: -8.8, rx: 12.2, rz: 7.2, fill: pinkGlow },
      { top: 0.6, bottom: -3.9, rx: 9.0, rz: 5.3, fill: creamGlow },
      { top: 5.2, bottom: 0.9, rx: 6.2, rz: 3.7, fill: pinkGlow },
    ].forEach((tier) => {
      addEllipseRing(tier.top, tier.rx, tier.rz, creamGlow, 300);
      addEllipseRing(tier.bottom, tier.rx, tier.rz * 0.95, tier.fill, 240);
      addFrostingWave(tier.top - 0.1, tier.rx * 0.94, tier.rz * 0.78, creamGlow, 220);
      addVerticalEdges(tier.top, tier.bottom, tier.rx, tier.rz, tier.fill);
    });

    [-4.4, -2.2, 0, 2.2, 4.4].forEach((x, candleIndex) => {
      for (let i = 0; i < 130; i++) {
        const t = i / 129;
        const y = 5.3 + t * 4.1;
        const stripe = Math.sin(t * Math.PI * 11 + candleIndex) > 0;
        pushOutlinePoint(x + Math.sin(t * Math.PI * 2) * 0.24, y, 0.45, stripe ? blueGlow : creamGlow, 0.08);
      }
      for (let i = 0; i < 125; i++) {
        const a = Math.random() * Math.PI * 2;
        const flameY = 9.9 + Math.random() * 1.9;
        const flameR = (1 - (flameY - 9.9) / 1.9) * 0.62 * Math.random();
        pushFlamePoint(
          x + Math.cos(a) * flameR + (Math.random() - 0.5) * 0.08,
          flameY,
          0.5 + Math.sin(a) * flameR * 0.35,
          flameGlow
        );
      }
    });

    const sprinkleColors = [pinkGlow, creamGlow, blueGlow, flameGlow, new THREE.Color(0x9ff3d5)];
    [-7.6, -2.5, 2.95, 5.55].forEach((y, rowIndex) => {
      const rx = rowIndex === 0 ? 10.8 : rowIndex === 1 ? 8 : rowIndex === 2 ? 5.5 : 4.6;
      const rz = rx * 0.58;
      for (let i = 0; i < 110; i++) {
        const a = (i / 110) * Math.PI * 2 + rowIndex * 0.35;
        if (Math.sin(a * 3 + rowIndex) < -0.25) continue;
        pushOutlinePoint(
          Math.cos(a) * rx,
          y + Math.sin(a * 9) * 0.12,
          Math.sin(a) * rz,
          sprinkleColors[(i + rowIndex) % sprinkleColors.length],
          0.12
        );
      }
    });

    const outlineGeometry = new THREE.BufferGeometry();
    outlineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(outlinePositions, 3));
    outlineGeometry.setAttribute('color', new THREE.Float32BufferAttribute(outlineColors, 3));
    const outlineMaterial = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const cakeOutline = new THREE.Points(outlineGeometry, outlineMaterial);
    treeGroup.add(cakeOutline);
    cakeOutlineRef.current = cakeOutline;

    const flameParticleGeometry = new THREE.BufferGeometry();
    flameParticleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(flamePositions, 3));
    flameParticleGeometry.setAttribute('color', new THREE.Float32BufferAttribute(flameColors, 3));
    const flameParticleMaterial = new THREE.PointsMaterial({
      size: 0.52,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const candleFlames = new THREE.Points(flameParticleGeometry, flameParticleMaterial);
    candleFlames.visible = false;
    treeGroup.add(candleFlames);
    candleFlamesRef.current = candleFlames;

    // Candle flame sprite, toggled by one/two-finger gestures.
    const flameCanvas = document.createElement('canvas');
    flameCanvas.width = 128;
    flameCanvas.height = 128;
    const flameCtx = flameCanvas.getContext('2d');
    if (flameCtx) {
      const grad = flameCtx.createRadialGradient(64, 76, 0, 64, 76, 58);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.2, 'rgba(255, 224, 120, 0.95)');
      grad.addColorStop(0.55, 'rgba(255, 112, 30, 0.65)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      flameCtx.fillStyle = grad;
      flameCtx.fillRect(0, 0, 128, 128);
    }
    const flameTexture = new THREE.CanvasTexture(flameCanvas);
    const flameMaterial = new THREE.SpriteMaterial({
      map: flameTexture,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 1,
    });
    const flame = new THREE.Sprite(flameMaterial);
    flame.scale.set(0, 0, 1);
    flame.position.set(0, 12.1, 0);
    treeGroup.add(flame);
    flameRef.current = flame;

    const candleGeometry = new THREE.CylinderGeometry(0.45, 0.55, 5, 20);
    const candleMaterial = new THREE.MeshStandardMaterial({
      color: 0x78d9ff,
      emissive: 0x0b3a55,
      roughness: 0.45,
      metalness: 0.05,
    });
    const candle = new THREE.Mesh(candleGeometry, candleMaterial);
    candle.position.set(0, 7.6, 0);
    candle.visible = true;
    treeGroup.add(candle);
    candleRef.current = candle;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
    directionalLight.position.set(5, 10, 5);
    scene.add(directionalLight);

    // Snow Particle System
    const SNOW_COUNT = 1800;
    const snowGeometry = new THREE.BufferGeometry();
    const snowPositions = new Float32Array(SNOW_COUNT * 3);
    
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 60;
      snowPositions[i * 3 + 1] = Math.random() * 40 + 10;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    
    snowGeometry.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3).setUsage(THREE.DynamicDrawUsage));
    
    const snowMaterial = new THREE.PointsMaterial({
      size: 0.18,
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      blending: THREE.NormalBlending,
    });
    
    const snowParticles = new THREE.Points(snowGeometry, snowMaterial);
    snowParticles.visible = true;
    scene.add(snowParticles);
    snowParticlesRef.current = snowParticles;

    const AMBIENT_CAKE_PARTICLE_COUNT = 2200;
    const ambientGeometry = new THREE.BufferGeometry();
    const ambientPositions = new Float32Array(AMBIENT_CAKE_PARTICLE_COUNT * 3);
    const ambientColors = new Float32Array(AMBIENT_CAKE_PARTICLE_COUNT * 3);
    const ambientColor = new THREE.Color();

    for (let i = 0; i < AMBIENT_CAKE_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const angle = Math.random() * Math.PI * 2;
      const radius = 14 + Math.random() * 18;
      const height = -10 + Math.random() * 25;
      ambientPositions[i3] = Math.cos(angle) * radius;
      ambientPositions[i3 + 1] = height;
      ambientPositions[i3 + 2] = Math.sin(angle) * radius * 0.68;

      const hue = Math.random() > 0.55 ? 0.93 + Math.random() * 0.05 : 0.12 + Math.random() * 0.05;
      ambientColor.setHSL(hue, 0.65, 0.58 + Math.random() * 0.18);
      ambientColors[i3] = ambientColor.r;
      ambientColors[i3 + 1] = ambientColor.g;
      ambientColors[i3 + 2] = ambientColor.b;
    }

    ambientGeometry.setAttribute('position', new THREE.BufferAttribute(ambientPositions, 3).setUsage(THREE.DynamicDrawUsage));
    ambientGeometry.setAttribute('color', new THREE.BufferAttribute(ambientColors, 3));
    const ambientMaterial = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const ambientParticles = new THREE.Points(ambientGeometry, ambientMaterial);
    scene.add(ambientParticles);
    ambientCakeParticlesRef.current = ambientParticles;

    const CARD_PARTICLE_COUNT = 650;
    const cardGeometry = new THREE.BufferGeometry();
    const cardPositions = new Float32Array(CARD_PARTICLE_COUNT * 3);
    const cardColors = new Float32Array(CARD_PARTICLE_COUNT * 3);
    const cardColor = new THREE.Color();

    for (let i = 0; i < CARD_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const side = Math.floor(Math.random() * 4);
      const t = Math.random();
      const x = side < 2 ? (t - 0.5) * 22 : (side === 2 ? -11 : 11);
      const y = side < 2 ? (side === 0 ? -5.8 : 5.8) : (t - 0.5) * 11.6;
      cardPositions[i3] = x + (Math.random() - 0.5) * 1.8;
      cardPositions[i3 + 1] = y + (Math.random() - 0.5) * 1.8;
      cardPositions[i3 + 2] = 13 + (Math.random() - 0.5) * 3;

      cardColor.setHSL(0.9 + Math.random() * 0.08, 0.85, 0.62 + Math.random() * 0.2);
      cardColors[i3] = cardColor.r;
      cardColors[i3 + 1] = cardColor.g;
      cardColors[i3 + 2] = cardColor.b;
    }

    cardGeometry.setAttribute('position', new THREE.BufferAttribute(cardPositions, 3).setUsage(THREE.DynamicDrawUsage));
    cardGeometry.setAttribute('color', new THREE.BufferAttribute(cardColors, 3));
    const cardMaterial = new THREE.PointsMaterial({
      size: 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    });
    const cardParticles = new THREE.Points(cardGeometry, cardMaterial);
    cardParticles.visible = false;
    scene.add(cardParticles);
    cardParticlesRef.current = cardParticles;

    // Animation Loop with Physics
    let animationFrameId: number;
    const GRAVITY_STRENGTH = 0.35;
    const EXPLOSION_STRENGTH = 0.25;
    const DAMPING = 0.90;
    const BROWN_MOTION = 0.03;
    
    const animate = () => {
        animationFrameId = requestAnimationFrame(animate);
      timeRef.current += 0.016;

      if (!rendererRef.current || !composerRef.current) return;

      const positions = positionsRef.current!;
      const velocities = velocitiesRef.current!;
      const targetTree = targetTreeRef.current!;
      const targetExploded = targetExplodedRef.current!;
      const material = particlesRef.current!.material as THREE.ShaderMaterial;

      material.uniforms.time.value = timeRef.current;

      const isPinching = isPinchingRef.current;
      const pinchStrength = pinchStrengthRef.current;
        
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const i3 = i * 3;
        const x = positions[i3];
        const y = positions[i3 + 1];
        const z = positions[i3 + 2];

        let targetX, targetY, targetZ;
        
        if (pinchStrength > 0.01) {
          targetX = targetTree[i3];
          targetY = targetTree[i3 + 1];
          targetZ = targetTree[i3 + 2];

          const dx = targetX - x;
          const dy = targetY - y;
          const dz = targetZ - z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

          if (dist > 0.01) {
            const force = GRAVITY_STRENGTH * pinchStrength;
            velocities[i3] += (dx / dist) * force;
            velocities[i3 + 1] += (dy / dist) * force;
            velocities[i3 + 2] += (dz / dist) * force;
          }
            } else {
          targetX = targetExploded[i3];
          targetY = targetExploded[i3 + 1];
          targetZ = targetExploded[i3 + 2];

          const dx = targetX - x;
          const dy = targetY - y;
          const dz = targetZ - z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

          if (dist > 0.01) {
            const force = EXPLOSION_STRENGTH;
            velocities[i3] += (dx / dist) * force;
            velocities[i3 + 1] += (dy / dist) * force;
            velocities[i3 + 2] += (dz / dist) * force;
          }

          velocities[i3] += (Math.random() - 0.5) * BROWN_MOTION;
          velocities[i3 + 1] += (Math.random() - 0.5) * BROWN_MOTION;
          velocities[i3 + 2] += (Math.random() - 0.5) * BROWN_MOTION;
        }

        velocities[i3] *= DAMPING;
        velocities[i3 + 1] *= DAMPING;
        velocities[i3 + 2] *= DAMPING;

        positions[i3] += velocities[i3];
        positions[i3 + 1] += velocities[i3 + 1];
        positions[i3 + 2] += velocities[i3 + 2];
      }

        geometry.attributes.position.needsUpdate = true;

      // Candle flame animation
      if (flameRef.current) {
        const targetScale = candleLitRef.current ? 4.3 + Math.sin(timeRef.current * 9) * 0.65 : 0;
        gsap.to(flameRef.current.scale, {
          x: targetScale * 0.78,
          y: targetScale,
          duration: 0.5,
          ease: 'power2.out',
        });
        flameRef.current.material.rotation = Math.sin(timeRef.current * 6) * 0.08;
      }

      if (candleRef.current) {
        candleRef.current.rotation.y += 0.003;
      }

      if (cakeOutlineRef.current) {
        const outlineMaterial = cakeOutlineRef.current.material as THREE.PointsMaterial;
        const targetOpacity = pinchStrength > 0.08 ? 0.96 : 0;
        outlineMaterial.opacity += (targetOpacity - outlineMaterial.opacity) * 0.12;
        cakeOutlineRef.current.visible = outlineMaterial.opacity > 0.03;
      }

      cakeSolidResources.forEach(({ material, baseOpacity }) => {
        const targetOpacity = pinchStrength > 0.08 ? baseOpacity : 0;
        material.opacity += (targetOpacity - material.opacity) * 0.12;
      });

      if (candleFlamesRef.current) {
        const flameParticleMaterial = candleFlamesRef.current.material as THREE.PointsMaterial;
        const targetOpacity = candleLitRef.current && pinchStrength > 0.08 ? 1 : 0;
        flameParticleMaterial.opacity += (targetOpacity - flameParticleMaterial.opacity) * 0.16;
        candleFlamesRef.current.visible = flameParticleMaterial.opacity > 0.03;
        candleFlamesRef.current.scale.setScalar(candleLitRef.current ? 1 : 0.001);
      }

      // Snow Animation
      if (snowParticlesRef.current && snowParticlesRef.current.visible) {
        const snowPos = snowParticlesRef.current.geometry.attributes.position.array as Float32Array;
        const SNOW_COUNT = snowPos.length / 3;
        
        for (let i = 0; i < SNOW_COUNT; i++) {
          const i3 = i * 3;
          snowPos[i3 + 1] -= 0.05 + Math.sin(timeRef.current + i) * 0.02;
          snowPos[i3] += Math.sin(timeRef.current * 0.5 + i) * 0.02;
          
          if (snowPos[i3 + 1] < -15) {
            snowPos[i3 + 1] = 40;
            snowPos[i3] = (Math.random() - 0.5) * 60;
            snowPos[i3 + 2] = (Math.random() - 0.5) * 60;
          }
        }
        snowParticlesRef.current.geometry.attributes.position.needsUpdate = true;
      }

      if (ambientCakeParticlesRef.current) {
        const ambientPos = ambientCakeParticlesRef.current.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < ambientPos.length / 3; i++) {
          const i3 = i * 3;
          const angle = 0.0012 + (i % 7) * 0.00008;
          const x = ambientPos[i3];
          const z = ambientPos[i3 + 2];
          ambientPos[i3] = x * Math.cos(angle) - z * Math.sin(angle);
          ambientPos[i3 + 2] = x * Math.sin(angle) + z * Math.cos(angle);
          ambientPos[i3 + 1] += Math.sin(timeRef.current * 0.8 + i * 0.17) * 0.006;
        }
        ambientCakeParticlesRef.current.geometry.attributes.position.needsUpdate = true;
      }

      if (cardParticlesRef.current) {
        cardParticlesRef.current.visible = showCardRef.current;
        if (showCardRef.current) {
          const cardPos = cardParticlesRef.current.geometry.attributes.position.array as Float32Array;
          for (let i = 0; i < cardPos.length / 3; i++) {
            const i3 = i * 3;
            cardPos[i3 + 2] += Math.sin(timeRef.current * 1.7 + i * 0.31) * 0.012;
            cardPos[i3] += Math.sin(timeRef.current * 1.1 + i) * 0.006;
          }
          cardParticlesRef.current.geometry.attributes.position.needsUpdate = true;
        }
      }

      // Fireworks Animation with enhanced effects
      const activeFireworks = fireworksRef.current.filter(fw => fw.active);
      activeFireworks.forEach(fw => {
        fw.age += 0.016;
        if (fw.age > fw.lifetime) {
          fw.active = false;
          if (fw.particles) {
            scene.remove(fw.particles);
            fw.particles.geometry.dispose();
            (fw.particles.material as THREE.Material).dispose();
          }
          return;
        }
        
        if (fw.particles) {
          const positions = fw.particles.geometry.attributes.position.array as Float32Array;
          const velocities = fw.velocities;
          const colors = fw.particles.geometry.attributes.color.array as Float32Array;
          
          for (let i = 0; i < positions.length / 3; i++) {
            const i3 = i * 3;
            
            // 位置更新
            positions[i3] += velocities[i3];
            positions[i3 + 1] += velocities[i3 + 1];
            positions[i3 + 2] += velocities[i3 + 2];
            
            // 重力效果（增强）
            velocities[i3 + 1] -= 0.015;
            
            // 空气阻力
            velocities[i3] *= 0.97;
            velocities[i3 + 1] *= 0.97;
            velocities[i3 + 2] *= 0.97;
            
            // 颜色渐变到白色（后期变亮效果）
            const ageFactor = fw.age / fw.lifetime;
            if (ageFactor > 0.5) {
              const whiteMix = (ageFactor - 0.5) * 0.6; // 后半段逐渐变白
              colors[i3] = colors[i3] * (1 - whiteMix) + whiteMix;
              colors[i3 + 1] = colors[i3 + 1] * (1 - whiteMix) + whiteMix;
              colors[i3 + 2] = colors[i3 + 2] * (1 - whiteMix) + whiteMix;
            }
          }
          
          fw.particles.geometry.attributes.position.needsUpdate = true;
          fw.particles.geometry.attributes.color.needsUpdate = true;
          
          // 非线性透明度衰减（先亮后快速消失）
          const ageFactor = fw.age / fw.lifetime;
          const opacity = ageFactor < 0.7 ? 1.0 : (1 - (ageFactor - 0.7) / 0.3);
          (fw.particles.material as THREE.PointsMaterial).opacity = opacity;
        }
      });

      // Rotation Control
      const targetRotX = rotationTargetRef.current.y * 1.8;
      const targetRotY = -rotationTargetRef.current.x * 2.5;

      if (isPinching) {
        gsap.to(rotationCurrentRef.current, {
          x: targetRotX,
          y: targetRotY,
          duration: 0.8,
          ease: 'power2.out',
        });
      } else {
        rotationCurrentRef.current.y += 0.002;
      }

      if (treeGroupRef.current) {
        treeGroupRef.current.rotation.x = rotationCurrentRef.current.x;
        treeGroupRef.current.rotation.y = rotationCurrentRef.current.y;
      }

      composer.render();
    };

    animate();

    const handleResize = () => {
      if (!cameraRef.current || !rendererRef.current || !composerRef.current) return;
        cameraRef.current.aspect = window.innerWidth / window.innerHeight;
        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(window.innerWidth, window.innerHeight);
      composerRef.current.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
        window.removeEventListener('resize', handleResize);
        cancelAnimationFrame(animationFrameId);
        if (rendererRef.current) {
             const domEl = rendererRef.current.domElement;
             if (domEl && domEl.parentNode) domEl.parentNode.removeChild(domEl);
             rendererRef.current.dispose();
             rendererRef.current = null;
        }
      if (composerRef.current) {
        composerRef.current.dispose();
        composerRef.current = null;
        }
        geometry.dispose();
        material.dispose();
      flameMaterial.dispose();
      flameTexture.dispose();
      candleGeometry.dispose();
      candleMaterial.dispose();
      cakeSolidResources.forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
      outlineGeometry.dispose();
      outlineMaterial.dispose();
      flameParticleGeometry.dispose();
      flameParticleMaterial.dispose();
      snowGeometry.dispose();
      snowMaterial.dispose();
      ambientGeometry.dispose();
      ambientMaterial.dispose();
      cardGeometry.dispose();
      cardMaterial.dispose();
    };
  }, []); 

  // 2. Initialize MediaPipe
  useEffect(() => {
    let handsInstance: Hands | null = null;
    let cameraInstance: Camera | null = null;
    let isMounted = true;

    const triggerFireworks = (fireworkPos: { x: number; y: number; z: number }) => {
      const layers = [
        { count: 220, speed: 0.9, size: 0.85, delay: 0 },
        { count: 160, speed: 0.58, size: 0.62, delay: 0.1 },
        { count: 120, speed: 0.36, size: 0.42, delay: 0.2 },
      ];

      layers.forEach((layer, layerIndex) => {
        setTimeout(() => {
          const fwGeometry = new THREE.BufferGeometry();
          const fwPositions = new Float32Array(layer.count * 3);
          const fwVelocities = new Float32Array(layer.count * 3);
          const fwColors = new Float32Array(layer.count * 3);

          const fwColor1 = new THREE.Color();
          const fwColor2 = new THREE.Color();
          fwColor1.setHSL(0.92 + Math.random() * 0.08, 1.0, 0.66);
          fwColor2.setHSL(0.08 + Math.random() * 0.12, 1.0, 0.7);

          for (let i = 0; i < layer.count; i++) {
            const i3 = i * 3;
            fwPositions[i3] = fireworkPos.x;
            fwPositions[i3 + 1] = fireworkPos.y;
            fwPositions[i3 + 2] = fireworkPos.z;

            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const speed = (Math.random() * 0.4 + 0.8) * layer.speed;
            fwVelocities[i3] = Math.sin(phi) * Math.cos(theta) * speed;
            fwVelocities[i3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
            fwVelocities[i3 + 2] = Math.cos(phi) * speed;

            const temp = new THREE.Color().lerpColors(fwColor1, fwColor2, i / layer.count);
            fwColors[i3] = temp.r;
            fwColors[i3 + 1] = temp.g;
            fwColors[i3 + 2] = temp.b;
          }

          fwGeometry.setAttribute('position', new THREE.BufferAttribute(fwPositions, 3).setUsage(THREE.DynamicDrawUsage));
          fwGeometry.setAttribute('color', new THREE.BufferAttribute(fwColors, 3));

          const fwMaterial = new THREE.PointsMaterial({
            size: layer.size,
            vertexColors: true,
            blending: THREE.AdditiveBlending,
            transparent: true,
            sizeAttenuation: true,
          });

          const fwParticles = new THREE.Points(fwGeometry, fwMaterial);
          sceneRef.current?.add(fwParticles);

          fireworksRef.current.push({
            particles: fwParticles,
            velocities: fwVelocities,
            age: 0,
            lifetime: 3.0,
            active: true,
            layerIndex,
          });
        }, layer.delay * 1000);
      });
    };

    const triggerCandleIgnition = () => {
      const candleXs = [-4.4, -2.2, 0, 2.2, 4.4];
      const sparkCountPerCandle = 70;
      const total = candleXs.length * sparkCountPerCandle;
      const sparkGeometry = new THREE.BufferGeometry();
      const sparkPositions = new Float32Array(total * 3);
      const sparkVelocities = new Float32Array(total * 3);
      const sparkColors = new Float32Array(total * 3);
      const colorHot = new THREE.Color(0xfff1a6);
      const colorWarm = new THREE.Color(0xff8a18);

      candleXs.forEach((x, candleIndex) => {
        for (let i = 0; i < sparkCountPerCandle; i++) {
          const index = candleIndex * sparkCountPerCandle + i;
          const i3 = index * 3;
          const angle = Math.random() * Math.PI * 2;
          const speed = 0.12 + Math.random() * 0.42;
          sparkPositions[i3] = x + (Math.random() - 0.5) * 0.35;
          sparkPositions[i3 + 1] = 12.0 + Math.random() * 0.45;
          sparkPositions[i3 + 2] = 0.6 + (Math.random() - 0.5) * 0.35;
          sparkVelocities[i3] = Math.cos(angle) * speed;
          sparkVelocities[i3 + 1] = 0.22 + Math.random() * 0.34;
          sparkVelocities[i3 + 2] = Math.sin(angle) * speed * 0.45;

          const sparkColor = new THREE.Color().lerpColors(colorHot, colorWarm, Math.random());
          sparkColors[i3] = sparkColor.r;
          sparkColors[i3 + 1] = sparkColor.g;
          sparkColors[i3 + 2] = sparkColor.b;
        }
      });

      sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3).setUsage(THREE.DynamicDrawUsage));
      sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));

      const sparkMaterial = new THREE.PointsMaterial({
        size: 0.62,
        vertexColors: true,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const sparkParticles = new THREE.Points(sparkGeometry, sparkMaterial);
      sceneRef.current?.add(sparkParticles);
      fireworksRef.current.push({
        particles: sparkParticles,
        velocities: sparkVelocities,
        age: 0,
        lifetime: 1.15,
        active: true,
        layerIndex: 0,
      });
    };

    const initCamera = async () => {
        try {
            handsInstance = new Hands({
          locateFile: (file: string) =>
            `${import.meta.env.BASE_URL}mediapipe/hands/${file}`,
            });

            handsInstance.setOptions({
                maxNumHands: 1,
                modelComplexity: 1,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5,
            });

            handsInstance.onResults((results: Results) => {
                if (!isMounted) return;
                
                if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
                    const landmarks = results.multiHandLandmarks[0];
            const wrist = landmarks[0];
            const thumbTip = landmarks[4];
            const indexTip = landmarks[8];
            const middleTip = landmarks[12];
            const ringTip = landmarks[16];
            const pinkyTip = landmarks[20];
            const palmBase = landmarks[9];

            const palmSize = Math.max(Math.hypot(palmBase.x - wrist.x, palmBase.y - wrist.y), 0.12);
            const isFingerExtended = (tipIndex: number, pipIndex: number, mcpIndex: number) => {
              const tip = landmarks[tipIndex];
              const pip = landmarks[pipIndex];
              const mcp = landmarks[mcpIndex];
              return tip.y < pip.y - palmSize * 0.16 && tip.y < mcp.y - palmSize * 0.32;
            };
            const isFingerExtendedLoose = (tipIndex: number, pipIndex: number, mcpIndex: number) => {
              const tip = landmarks[tipIndex];
              const pip = landmarks[pipIndex];
              const mcp = landmarks[mcpIndex];
              return tip.y < pip.y - palmSize * 0.08 && tip.y < mcp.y - palmSize * 0.18;
            };
            const isFingerCurled = (tipIndex: number, pipIndex: number, mcpIndex: number) => {
              const tip = landmarks[tipIndex];
              const pip = landmarks[pipIndex];
              const mcp = landmarks[mcpIndex];
              return tip.y > pip.y - palmSize * 0.04 || Math.abs(tip.y - mcp.y) < palmSize * 0.2;
            };

            const indexExtended = isFingerExtended(8, 6, 5);
            const middleExtended = isFingerExtended(12, 10, 9);
            const ringExtended = isFingerExtended(16, 14, 13);
            const pinkyExtended = isFingerExtended(20, 18, 17);
            const indexExtendedLoose = isFingerExtendedLoose(8, 6, 5);
            const middleExtendedLoose = isFingerExtendedLoose(12, 10, 9);

            const indexCurled = isFingerCurled(8, 6, 5);
            const middleCurled = isFingerCurled(12, 10, 9);
            const ringCurled = isFingerCurled(16, 14, 13);
            const pinkyCurled = isFingerCurled(20, 18, 17);
            const thumbCurled = Math.abs(thumbTip.x - palmBase.x) < palmSize * 1.1 && Math.abs(thumbTip.y - palmBase.y) < palmSize * 1.1;

            const fingersCurled = [indexCurled, middleCurled, ringCurled, pinkyCurled].filter(x => x).length;
            const fingersExtended = [indexExtended, middleExtended, ringExtended, pinkyExtended].filter(x => x).length;
            const isFist = fingersCurled >= 3 && fingersExtended <= 1 && thumbCurled;

            // More lenient finger counting (1, 2, 3)
            // One finger: Only index is clearly extended, others are clearly not
            const isOneFinger = indexExtended && !middleExtended && !ringExtended && !pinkyExtended;
            
            // Two fingers: Index and middle extended, others not
            const isTwoFingers = indexExtendedLoose && middleExtendedLoose && !ringExtended && !pinkyExtended;
            
            // Three fingers: Index, middle, ring extended, pinky not
            const isThreeFingers = indexExtended && middleExtended && ringExtended && !pinkyExtended;

            const isFourFingers = indexExtended && middleExtended && ringExtended && pinkyExtended;
            const isOpenPalm = fingersExtended >= 4 && !isFist;
            if (isTwoFingers || isThreeFingers || isFourFingers) {
              lastMultiFingerSeenAtRef.current = performance.now();
            }

            const detectedGesture: GestureName = isFist
              ? 'fist'
              : isFourFingers
              ? 'four'
              : isThreeFingers
              ? 'three'
              : isTwoFingers
              ? 'two'
              : isOneFinger
              ? 'one'
              : isOpenPalm
              ? 'open'
              : 'none';

            if (gestureCandidateRef.current.name === detectedGesture) {
              gestureCandidateRef.current.frames += 1;
            } else {
              gestureCandidateRef.current = { name: detectedGesture, frames: 1 };
            }

            const stableFrames = detectedGesture === 'fist' || detectedGesture === 'open' ? 3 : detectedGesture === 'two' ? 4 : 7;
            const previousGesture = activeGestureRef.current;
            const becameStable = gestureCandidateRef.current.frames >= stableFrames && detectedGesture !== previousGesture;
            const now = performance.now();
            const canTrigger = (gesture: GestureName, cooldown = 900) =>
              becameStable && detectedGesture === gesture && now - lastGestureTriggerRef.current[gesture] > cooldown;
            const markTriggered = (gesture: GestureName) => {
              activeGestureRef.current = gesture;
              lastGestureTriggerRef.current[gesture] = now;
            };

            if (
              canTrigger('one') &&
              previousGesture !== 'two' &&
              previousGesture !== 'three' &&
              previousGesture !== 'four' &&
              now - lastMultiFingerSeenAtRef.current > 1100
            ) {
              markTriggered('one');
              if (!candleLitRef.current) {
                triggerCandleIgnition();
              }
              candleLitRef.current = true;
              setCandleLit(true);
            } else if (canTrigger('two')) {
              markTriggered('two');
              const nextCandleLit = !candleLitRef.current;
              if (nextCandleLit) {
                triggerCandleIgnition();
              }
              candleLitRef.current = nextCandleLit;
              setCandleLit(nextCandleLit);
            } else if (canTrigger('three', 5000)) {
              markTriggered('three');
              setShowBlessing(true);
              triggerFireworks({
                x: (palmBase.x - 0.5) * 40,
                y: (palmBase.y - 0.5) * -30 + 10,
                z: 0,
              });
              setTimeout(() => {
                if (isMounted) setShowBlessing(false);
              }, 4000);
            } else if (canTrigger('four', 1200)) {
              markTriggered('four');
              const nextCardVisible = !showCardRef.current;
              showCardRef.current = nextCardVisible;
              setShowBirthdayCard(nextCardVisible);
            } else if (becameStable) {
              activeGestureRef.current = detectedGesture;
            }

            if (isFist) {
              const strength = fingersCurled / 4.0;
              gsap.to(pinchStrengthRef, {
                current: strength,
                duration: 0.3,
                ease: 'power2.out',
              });
                        isPinchingRef.current = true;
                        
              const cx = palmBase.x;
              const cy = palmBase.y;
                        rotationTargetRef.current = {
                            x: (cx - 0.5) * 2,
                y: (cy - 0.5) * 2,
              };
            } else if (isOpenPalm && !isOneFinger && !isTwoFingers && !isThreeFingers && !isFourFingers) {
              gsap.to(pinchStrengthRef, {
                current: 0,
                duration: 0.5,
                ease: 'power2.out',
              });
                        isPinchingRef.current = false;
                    }
                } else {
                  gestureCandidateRef.current = { name: 'none', frames: 0 };
                  activeGestureRef.current = 'none';
                }
            });

            if (videoRef.current) {
          cameraInstance = new Camera(videoRef.current, {
                    onFrame: async () => {
                        if (handsInstance && videoRef.current) {
                            await handsInstance.send({ image: videoRef.current });
                        }
                    },
                    width: 640,
            height: 480,
                });
                await cameraInstance.start();
                if (isMounted) setCameraStatus('ACTIVE');
            }
        } catch (e: any) {
            console.error(e);
            if (isMounted) {
                setCameraStatus('ERROR');
          const details = [e?.name, e?.message].filter(Boolean).join(': ');
          setErrorMessage(
            e?.name === 'NotAllowedError'
              ? 'Camera access denied. Please allow camera permissions.'
              : `MediaPipe or camera failed to initialize.${details ? ` ${details}` : ''}`
          );
            }
        }
    };

    initCamera();

    return () => {
        isMounted = false;
        if (handsInstance) void handsInstance.close();
        if (cameraInstance) cameraInstance.stop();
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-black">
      <div ref={containerRef} className="absolute inset-0 z-0 overflow-hidden" />
      <video ref={videoRef} className="hidden" playsInline muted />

      <div className="absolute top-0 left-0 w-full h-full z-10 pointer-events-none p-6 flex flex-col justify-between">
        <div className="flex justify-end items-start w-full">
          <div className="flex flex-col gap-2 items-end">
            <div
              className={`
                flex items-center gap-2 px-4 py-2 rounded-full border backdrop-blur-md font-bold text-xs tracking-wider shadow-lg
                ${cameraStatus === 'ACTIVE' ? 'border-green-500/30 bg-green-900/30 text-green-400' : ''}
                ${cameraStatus === 'LOADING' ? 'border-blue-500/30 bg-blue-900/30 text-blue-400' : ''}
                ${cameraStatus === 'ERROR' ? 'border-red-500/30 bg-red-900/30 text-red-400' : ''}
              `}
            >
                <span className={`flex h-3 w-3 relative`}>
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    cameraStatus === 'ACTIVE'
                      ? 'bg-green-400'
                      : cameraStatus === 'LOADING'
                      ? 'bg-blue-400'
                      : 'bg-red-400'
                  }`}
                ></span>
                <span
                  className={`relative inline-flex rounded-full h-3 w-3 ${
                    cameraStatus === 'ACTIVE'
                      ? 'bg-green-500'
                      : cameraStatus === 'LOADING'
                      ? 'bg-blue-500'
                      : 'bg-red-500'
                  }`}
                ></span>
                </span>
              {cameraStatus === 'LOADING'
                ? 'INITIALIZING VISION...'
                : cameraStatus === 'ACTIVE'
                ? 'VISION ACTIVE'
                : 'VISION FAILED'}
            </div>

            <div className="px-4 py-2 rounded-full border border-pink-500/30 bg-pink-900/30 backdrop-blur-md font-bold text-xs tracking-wider shadow-lg text-pink-200">
              蜡烛: {candleLit ? '已点燃' : '未点燃'}
            </div>
            </div>
        </div>

        {showBirthdayCard && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="relative w-[520px] max-w-[82vw] min-h-[300px] rounded-3xl border border-pink-200/40 bg-black/55 backdrop-blur-xl shadow-[0_0_70px_rgba(255,105,180,0.45)] px-10 py-9 text-center overflow-hidden">
              <div className="absolute inset-0 opacity-30 bg-gradient-to-br from-pink-500/30 via-yellow-200/10 to-purple-500/30" />
              <div className="relative z-10">
                <div className="text-xs tracking-[0.45em] text-pink-100/80 mb-4">BIRTHDAY CARD</div>
                <div className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-pink-200 via-yellow-100 to-pink-300 drop-shadow-[0_0_22px_rgba(255,192,203,0.75)]">
                  生日贺卡
                </div>
                <div id="birthday-card-message" className="mt-8 text-lg leading-8 text-pink-50/90">
                  <p>亲爱的，生日快乐！愿今天的蜡烛、蛋糕和满屏粒子，都把最温柔的祝福送到你身边。</p>
                  <p className="mt-4">愿你新的一岁平安喜乐，心里有光，眼里有星，所有期待都慢慢变成真实的惊喜。</p>
                </div>
                <div className="mt-8 text-sm text-yellow-100/70">
                  愿这一刻像烛光一样明亮，把甜蜜、好运和惊喜都送给你
                </div>
              </div>
            </div>
          </div>
        )}

        {showBlessing && (
          <div id="birthday-blessing-text" className="absolute bottom-16 left-1/2 -translate-x-1/2 w-[92vw] whitespace-nowrap text-center text-[clamp(1.75rem,4vw,3rem)] font-black text-pink-100 drop-shadow-[0_0_35px_rgba(255,105,180,0.9)] tracking-[0.16em]">
            生日快乐，愿你新的一岁万事胜意
          </div>
        )}

        {errorMessage && (
            <div className="self-center bg-red-950/90 text-white p-6 rounded-xl border border-red-500 shadow-2xl pointer-events-auto max-w-md text-center">
                <div className="text-4xl mb-2">⚠️</div>
                <h3 className="font-bold text-lg mb-2">System Error</h3>
                <p className="text-red-200 mb-4">{errorMessage}</p>
                <button 
                    onClick={() => window.location.reload()}
                    className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded transition-colors w-full font-bold"
                >
                    RETRY
                </button>
            </div>
        )}
      </div>
    </div>
  );
};

export default GestureTree;
