import * as THREE from 'three';
import type { BodyAnchorName, BoneName } from './types';
import type { AvatarRig } from './ikSolver';

function createEyeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean bright warm sclera
  ctx.fillStyle = '#f8f3f1';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Soft outer shade for eye depth
  const scleraShade = ctx.createRadialGradient(cx, cy, size * 0.24, cx, cy, size * 0.5);
  scleraShade.addColorStop(0, 'rgba(255,255,255,0)');
  scleraShade.addColorStop(1, 'rgba(182,158,150,0.28)');
  ctx.fillStyle = scleraShade;
  ctx.fillRect(0, 0, size, size);

  // Warm dark espresso-chestnut iris matching the reference photo
  const irisR = size * 0.275;
  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.18, cx, cy, irisR);
  irisGrad.addColorStop(0, '#140b06');
  irisGrad.addColorStop(0.38, '#2d170c');
  irisGrad.addColorStop(0.72, '#5a331b');
  irisGrad.addColorStop(0.88, '#3b1f10');
  irisGrad.addColorStop(1, '#120905');
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Radial chestnut/amber iris striations
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(155, 98, 52, 0.34)' : 'rgba(20, 10, 6, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * irisR * 0.36, Math.sin(angle) * irisR * 0.36);
    ctx.lineTo(Math.cos(angle) * irisR * 0.9, Math.sin(angle) * irisR * 0.9);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.44, 0, Math.PI * 2);
  ctx.fillStyle = '#070403';
  ctx.fill();

  // Soft warm window catchlights (like the sunlit room portrait)
  ctx.beginPath();
  ctx.ellipse(cx - irisR * 0.3, cy - irisR * 0.34, irisR * 0.19, irisR * 0.14, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 252, 246, 0.94)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.24, cy + irisR * 0.24, irisR * 0.065, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 242, 224, 0.72)';
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createRibbedKnitTextures(): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Soft ivory-cream base matching the reference ribbed sweater
  cCtx.fillStyle = '#f2e8dc';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Fine vertical ribs
  const ribW = 8;
  for (let x = 0; x < size; x += ribW) {
    const cGrad = cCtx.createLinearGradient(x, 0, x + ribW, 0);
    cGrad.addColorStop(0, '#e3d5c3');
    cGrad.addColorStop(0.28, '#f7efe5');
    cGrad.addColorStop(0.65, '#f2e8dc');
    cGrad.addColorStop(1, '#dfd0bc');
    cCtx.fillStyle = cGrad;
    cCtx.fillRect(x, 0, ribW, size);

    const bGrad = bCtx.createLinearGradient(x, 0, x + ribW, 0);
    bGrad.addColorStop(0, '#454545');
    bGrad.addColorStop(0.45, '#dadada');
    bGrad.addColorStop(1, '#454545');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(x, 0, ribW, size);
  }

  // Subtle horizontal knit stitch grain
  for (let y = 0; y < size; y += 6) {
    cCtx.fillStyle = 'rgba(185, 162, 138, 0.08)';
    cCtx.fillRect(0, y, size, 1.5);
    bCtx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    bCtx.fillRect(0, y, size, 1.2);
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(4, 2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 2);

  return { colorMap, bumpMap };
}

function createHoundstoothScarfTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm cream silk base
  ctx.fillStyle = '#f3ece0';
  ctx.fillRect(0, 0, size, size);

  // Subtle beige-taupe houndstooth pattern matching the portrait scarf
  const tile = 16;
  ctx.fillStyle = '#b4a186';
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const even = ((x / tile) + (y / tile)) % 2 === 0;
      if (even) {
        ctx.fillRect(x, y, tile * 0.55, tile * 0.55);
        ctx.beginPath();
        ctx.moveTo(x + tile * 0.55, y);
        ctx.lineTo(x + tile, y);
        ctx.lineTo(x + tile * 0.55, y + tile * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, y + tile * 0.55);
        ctx.lineTo(x + tile * 0.45, y + tile * 0.55);
        ctx.lineTo(x, y + tile);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(180, 161, 134, 0.35)';
        ctx.fillRect(x + 2, y + 2, tile * 0.4, tile * 0.4);
        ctx.fillStyle = '#b4a186';
      }
    }
  }

  // Thin warm gold border along scarf edges
  ctx.strokeStyle = '#c89e52';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.strokeStyle = '#f8f2e8';
  ctx.lineWidth = 3;
  ctx.strokeRect(11, 11, size - 22, size - 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.2, 2.2);
  return tex;
}

function createTortoiseshellTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d150a';
  ctx.fillRect(0, 0, size, size);

  const patches = [
    { x: 24, y: 20, r: 22, c: '#a65d1e' },
    { x: 76, y: 35, r: 26, c: '#c87c2b' },
    { x: 40, y: 78, r: 24, c: '#8f4716' },
    { x: 96, y: 92, r: 28, c: '#b86c22' },
    { x: 12, y: 102, r: 18, c: '#d89238' },
    { x: 64, y: 60, r: 16, c: '#1f0c05' },
  ];
  for (const p of patches) {
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
    g.addColorStop(0, p.c);
    g.addColorStop(1, 'rgba(45, 21, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkinTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm fair peach-ivory skin matched to the attached photo
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#f2d3c0');
  grad.addColorStop(0.55, '#ecc6ae');
  grad.addColorStop(1, '#e1b599');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 2.4;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 236, 224, 0.06)' : 'rgba(205, 130, 105, 0.04)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWatchDialTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#faf5eb';
  ctx.beginPath();
  ctx.arc(c, c, c - 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#c59d4a';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Delicate hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = '#a67f36';
    ctx.lineWidth = i % 3 === 0 ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 42, c + Math.sin(a) * 42);
    ctx.lineTo(c + Math.cos(a) * 52, c + Math.sin(a) * 52);
    ctx.stroke();
  }

  // Hands
  ctx.strokeStyle = '#8b6826';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.lineTo(c - 18, c - 22);
  ctx.moveTo(c, c);
  ctx.lineTo(c + 26, c - 14);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHairTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich chestnut-brown base with sunlit caramel strands
  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, '#4f2f1c');
  base.addColorStop(0.5, '#683f24');
  base.addColorStop(1, '#3f2415');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = (i / 90) * size;
    ctx.strokeStyle = i % 3 === 0
      ? 'rgba(154, 104, 58, 0.36)'
      : i % 2 === 0
        ? 'rgba(42, 22, 12, 0.35)'
        : 'rgba(116, 72, 38, 0.25)';
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 8, size * 0.33, x - 8, size * 0.66, x, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createTaperedSegmentGeo(
  topR: number,
  bottomR: number,
  length: number,
  radialSegments = 22
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(topR * 0.8, -length * 0.03),
    new THREE.Vector2(topR, -length * 0.14),
    new THREE.Vector2((topR + bottomR) * 0.51, -length * 0.52),
    new THREE.Vector2(bottomR, -length * 0.88),
    new THREE.Vector2(bottomR * 0.74, -length * 0.98),
    new THREE.Vector2(0.001, -length),
  ];
  return new THREE.LatheGeometry(pts, radialSegments);
}

export function buildRafiqaAvatar(): AvatarRig {
  const root = new THREE.Group();
  root.name = 'rafiqa_root';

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

  // Procedural high-detail textures matched to the attached portrait
  const eyeTex = createEyeTexture();
  const skinTex = createSkinTexture();
  const knit = createRibbedKnitTextures();
  const scarfTex = createHoundstoothScarfTexture();
  const shellTex = createTortoiseshellTexture();
  const watchDialTex = createWatchDialTexture();
  const hairTex = createHairTexture();
  textures.push(eyeTex, skinTex, knit.colorMap, knit.bumpMap, scarfTex, shellTex, watchDialTex, hairTex);

  // PBR Materials
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skinTex,
      roughness: 0.48,
      metalness: 0.0,
      sheen: 0.34,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xffc9b2),
    })
  );

  const lipMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd47d76,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.52,
      clearcoatRoughness: 0.25,
    })
  );

  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6f1ea,
      roughness: 0.24,
      metalness: 0.0,
    })
  );

  const cheekBlushMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe68884,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    })
  );

  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: hairTex,
      roughness: 0.42,
      metalness: 0.04,
      sheen: 0.72,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color(0xc48b52),
    })
  );

  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2214,
      roughness: 0.72,
      metalness: 0.0,
    })
  );

  const eyeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    })
  );

  const sweaterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: knit.colorMap,
      bumpMap: knit.bumpMap,
      bumpScale: 0.0085,
      roughness: 0.84,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xfff4e4),
    })
  );

  const scarfMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: scarfTex,
      roughness: 0.48,
      metalness: 0.02,
      sheen: 0.65,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0xfaf0dc),
      side: THREE.DoubleSide,
    })
  );

  const clawClipMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: shellTex,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );

  const trousersMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcab69f,
      roughness: 0.82,
      metalness: 0.0,
      sheen: 0.25,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color(0xe8dac8),
    })
  );

  const beltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa58565,
      roughness: 0.48,
      metalness: 0.08,
    })
  );

  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2be70,
      roughness: 0.2,
      metalness: 0.94,
    })
  );

  const silverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3e1e8,
      roughness: 0.18,
      metalness: 0.94,
    })
  );

  const pearlMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfbf6ee,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      iridescence: 0.65,
      iridescenceIOR: 1.38,
    })
  );

  const watchDialMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: watchDialTex,
      roughness: 0.2,
      metalness: 0.05,
    })
  );

  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdccbb6,
      roughness: 0.46,
      metalness: 0.04,
    })
  );

  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b634b,
      roughness: 0.78,
      metalness: 0.0,
    })
  );

  const nailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe4b2ab,
      roughness: 0.24,
      metalness: 0.04,
    })
  );

  const mouthInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b1d22,
      roughness: 0.7,
    })
  );

  // Subtle joint gizmo overlay (hidden by default; shown when user toggles skeleton view)
  const skeletonDebugGroup = new THREE.Group();
  skeletonDebugGroup.name = 'skeleton_debug_overlay';
  skeletonDebugGroup.visible = false;
  const boneDotMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      depthTest: false,
      transparent: true,
      opacity: 0.9,
    })
  );
  const boneDotGeo = trackGeo(new THREE.SphereGeometry(0.014, 10, 8));
  const boneLineMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x8b5cf6,
      depthTest: false,
      transparent: true,
      opacity: 0.8,
    })
  );
  const debugLines: { line: THREE.Line; a: THREE.Object3D; b: THREE.Object3D }[] = [];

  const bones = {} as Record<BoneName, THREE.Object3D>;
  const makeBone = (name: BoneName, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    bones[name] = g;

    const dot = new THREE.Mesh(boneDotGeo, boneDotMat);
    dot.renderOrder = 999;
    dot.userData.isDebug = true;
    g.add(dot);
    dot.visible = false;

    if (parent !== root && parent !== skeletonDebugGroup) {
      const lGeo = trackGeo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
      const line = new THREE.Line(lGeo, boneLineMat);
      line.frustumCulled = false;
      line.renderOrder = 998;
      skeletonDebugGroup.add(line);
      debugLines.push({ line, a: parent, b: g });
    }
    return g;
  };

  root.add(skeletonDebugGroup);

  const anchors = {} as Record<BodyAnchorName, THREE.Object3D>;
  const makeAnchor = (name: BodyAnchorName, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D => {
    const a = new THREE.Object3D();
    a.name = `anchor_${name}`;
    a.position.set(x, y, z);
    parent.add(a);
    anchors[name] = a;
    return a;
  };

  const addMesh = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // --- Proportions (meters, total height ~1.67m, shoes planted flush at y = 0) ---
  const thighLen = 0.405;
  const shinLen = 0.395;
  const ankleHeight = 0.088;
  const basePelvisY = thighLen + shinLen + ankleHeight; // 0.888m

  const upperArmLen = 0.27;
  const forearmLen = 0.245;

  // Root & Pelvis
  bones.root = root;
  const pelvis = makeBone('pelvis', root, 0, basePelvisY, 0);

  // Tailored high-waisted trousers pelvis
  const pelvisGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.075),
        new THREE.Vector2(0.118, -0.06),
        new THREE.Vector2(0.158, 0.015),
        new THREE.Vector2(0.138, 0.082),
        new THREE.Vector2(0.114, 0.116),
        new THREE.Vector2(0.001, 0.122),
      ],
      28
    )
  );
  pelvisGeo.scale(1.06, 1.0, 0.72);
  addMesh(pelvis, pelvisGeo, trousersMat, 0, 0, 0);

  // Slim warm tan belt with delicate gold clasp
  const beltGeo = trackGeo(new THREE.TorusGeometry(0.117, 0.011, 10, 32));
  beltGeo.scale(1.08, 0.74, 1.0);
  addMesh(pelvis, beltGeo, beltMat, 0, 0.106, 0, Math.PI / 2, 0, 0);
  addMesh(pelvis, trackGeo(new THREE.BoxGeometry(0.028, 0.019, 0.009)), goldMat, 0, 0.106, 0.09);

  // --- Spine & Cream Ribbed Knit Torso ---
  const spineLower = makeBone('spine_lower', pelvis, 0, 0.115, 0);
  const waistGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.114, 0.004),
        new THREE.Vector2(0.105, 0.065),
        new THREE.Vector2(0.12, 0.132),
        new THREE.Vector2(0.001, 0.136),
      ],
      28
    )
  );
  waistGeo.scale(1.08, 1.0, 0.72);
  addMesh(spineLower, waistGeo, sweaterMat, 0, 0, 0);

  // Subtle gathered wrap detail at the lower bodice (matches the portrait's wrapped ribbed top)
  const wrapBandGeo = trackGeo(new THREE.TorusGeometry(0.116, 0.014, 10, 28, Math.PI * 1.15));
  wrapBandGeo.scale(1.06, 0.74, 1.0);
  addMesh(spineLower, wrapBandGeo, sweaterMat, 0, 0.045, 0.006, Math.PI / 2 - 0.18, 0, -0.35);

  const spineUpper = makeBone('spine_upper', spineLower, 0, 0.125, 0);
  const midTorsoGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.118, 0.005),
        new THREE.Vector2(0.135, 0.08),
        new THREE.Vector2(0.144, 0.15),
        new THREE.Vector2(0.001, 0.155),
      ],
      28
    )
  );
  midTorsoGeo.scale(1.1, 1.0, 0.73);
  addMesh(spineUpper, midTorsoGeo, sweaterMat, 0, -0.01, 0);

  const chest = makeBone('chest', spineUpper, 0, 0.145, 0);
  const chestGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.01),
        new THREE.Vector2(0.142, 0),
        new THREE.Vector2(0.162, 0.068),
        new THREE.Vector2(0.16, 0.122),
        new THREE.Vector2(0.1, 0.154),
        new THREE.Vector2(0.068, 0.158),
        new THREE.Vector2(0.001, 0.16),
      ],
      30
    )
  );
  chestGeo.scale(1.12, 1.0, 0.72);
  addMesh(chest, chestGeo, sweaterMat, 0, 0, 0);

  // Tasteful sweater bust contour
  const bustGeo = trackGeo(new THREE.SphereGeometry(0.071, 20, 16));
  bustGeo.scale(1.05, 0.88, 0.92);
  addMesh(chest, bustGeo, sweaterMat, -0.054, 0.032, 0.052);
  addMesh(chest, bustGeo, sweaterMat, 0.054, 0.032, 0.052);

  // Modest open square-neckline skin inset showing collarbone & pearl necklaces
  const decolleteGeo = trackGeo(new THREE.BoxGeometry(0.132, 0.088, 0.042));
  addMesh(chest, decolleteGeo, skinMat, 0, 0.128, 0.076, -0.22, 0, 0);
  // Ribbed square neckline trim borders
  const trimTopGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.142, 10));
  addMesh(chest, trimTopGeo, sweaterMat, 0, 0.088, 0.104, 0, 0, Math.PI / 2);
  const trimSideGeo = trackGeo(new THREE.CylinderGeometry(0.0065, 0.0065, 0.086, 10));
  addMesh(chest, trimSideGeo, sweaterMat, -0.068, 0.126, 0.094, -0.24, 0, 0.06);
  addMesh(chest, trimSideGeo, sweaterMat, 0.068, 0.126, 0.094, -0.24, 0, -0.06);

  // Layered delicate gold necklaces + teardrop pearl pendant (matches portrait!)
  const chokerGeo = trackGeo(new THREE.TorusGeometry(0.056, 0.0018, 8, 30));
  addMesh(chest, chokerGeo, goldMat, 0, 0.156, 0.025, Math.PI / 2 + 0.34, 0, 0);
  const lowerChainGeo = trackGeo(new THREE.TorusGeometry(0.066, 0.0019, 8, 32));
  addMesh(chest, lowerChainGeo, goldMat, 0, 0.134, 0.036, Math.PI / 2 + 0.48, 0, 0);
  // Teardrop pearl pendant framed with gold ring
  const pendantFrameGeo = trackGeo(new THREE.TorusGeometry(0.0085, 0.0016, 8, 16));
  pendantFrameGeo.scale(0.82, 1.15, 1);
  addMesh(chest, pendantFrameGeo, goldMat, 0, 0.104, 0.099, -0.22, 0, 0);
  const pendantPearlGeo = trackGeo(new THREE.SphereGeometry(0.0072, 14, 12));
  pendantPearlGeo.scale(0.82, 1.15, 0.85);
  addMesh(chest, pendantPearlGeo, pearlMat, 0, 0.104, 0.1, -0.22, 0, 0);

  // --- Cream & Beige Houndstooth Silk Scarf draped gracefully over LEFT shoulder (+X) ---
  const scarfFrontCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.088, 0.154, 0.048),
    new THREE.Vector3(0.132, 0.156, 0.068),
    new THREE.Vector3(0.152, 0.085, 0.096),
    new THREE.Vector3(0.136, -0.015, 0.106),
    new THREE.Vector3(0.118, -0.105, 0.092),
  ]);
  const scarfFrontGeo = trackGeo(new THREE.TubeGeometry(scarfFrontCurve, 22, 0.046, 10, false));
  scarfFrontGeo.scale(1.1, 1.0, 0.42);
  addMesh(chest, scarfFrontGeo, scarfMat, 0, 0, 0.018);

  const scarfShoulderCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.075, 0.15, 0.042),
    new THREE.Vector3(0.138, 0.168, 0.008),
    new THREE.Vector3(0.156, 0.132, -0.056),
    new THREE.Vector3(0.132, 0.015, -0.092),
    new THREE.Vector3(0.112, -0.11, -0.088),
  ]);
  const scarfShoulderGeo = trackGeo(new THREE.TubeGeometry(scarfShoulderCurve, 22, 0.044, 10, false));
  scarfShoulderGeo.scale(1.08, 1.0, 0.44);
  addMesh(chest, scarfShoulderGeo, scarfMat, 0, 0, -0.01);

  // Soft fold loop resting casually near the collar
  const scarfFoldGeo = trackGeo(new THREE.TorusGeometry(0.052, 0.018, 10, 22, Math.PI * 1.1));
  scarfFoldGeo.scale(1.05, 0.85, 0.65);
  addMesh(chest, scarfFoldGeo, scarfMat, 0.112, 0.142, 0.036, 0.45, 0.65, -0.35);

  // --- Neck & Head ---
  const neck = makeBone('neck', chest, 0, 0.162, 0);
  const neckGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.052, -0.02),
        new THREE.Vector2(0.043, 0.035),
        new THREE.Vector2(0.041, 0.088),
        new THREE.Vector2(0.045, 0.115),
      ],
      24
    )
  );
  addMesh(neck, neckGeo, skinMat, 0, 0, 0);

  const head = makeBone('head', neck, 0, 0.102, 0.006);

  // Graceful oval feminine cranium
  const craniumGeo = trackGeo(new THREE.SphereGeometry(0.096, 36, 28));
  craniumGeo.scale(0.91, 1.11, 0.99);
  addMesh(head, craniumGeo, skinMat, 0, 0.095, 0);

  // Soft youthful cheeks
  const cheekGeo = trackGeo(new THREE.SphereGeometry(0.037, 18, 14));
  cheekGeo.scale(1.08, 0.72, 0.8);
  addMesh(head, cheekGeo, skinMat, -0.045, 0.068, 0.072);
  addMesh(head, cheekGeo, skinMat, 0.045, 0.068, 0.072);

  // Soft rosy blush on cheeks & subtle tip-of-nose warmth
  const blushGeo = trackGeo(new THREE.CircleGeometry(0.027, 18));
  addMesh(head, blushGeo, cheekBlushMat, -0.047, 0.066, 0.095, 0, -0.34, 0);
  addMesh(head, blushGeo, cheekBlushMat, 0.047, 0.066, 0.095, 0, 0.34, 0);
  const noseBlushGeo = trackGeo(new THREE.CircleGeometry(0.009, 12));
  addMesh(head, noseBlushGeo, cheekBlushMat, 0, 0.065, 0.114);

  // Delicate refined nose bridge & rounded tip
  const noseBridgeGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.0095, 0.04, 12));
  addMesh(head, noseBridgeGeo, skinMat, 0, 0.084, 0.095, -0.22, 0, 0);
  const noseTipGeo = trackGeo(new THREE.SphereGeometry(0.011, 14, 12));
  noseTipGeo.scale(1.04, 0.84, 0.96);
  addMesh(head, noseTipGeo, skinMat, 0, 0.065, 0.103);

  // Ears + gold & lustrous pearl drop earrings (matching portrait!)
  const earGeo = trackGeo(new THREE.SphereGeometry(0.017, 12, 10));
  earGeo.scale(0.42, 1.24, 0.78);
  addMesh(head, earGeo, skinMat, -0.088, 0.08, -0.004);
  addMesh(head, earGeo, skinMat, 0.088, 0.08, -0.004);
  const studGeo = trackGeo(new THREE.SphereGeometry(0.0042, 10, 8));
  const dropPearlGeo = trackGeo(new THREE.SphereGeometry(0.0082, 14, 12));
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.0045, 0.0065, 0.004, 10));
  for (const side of [-1, 1]) {
    addMesh(head, studGeo, goldMat, side * 0.092, 0.062, -0.001);
    addMesh(head, capGeo, goldMat, side * 0.092, 0.053, -0.001);
    addMesh(head, dropPearlGeo, pearlMat, side * 0.092, 0.045, -0.001);
  }

  // Jaw bone (rotates smoothly for speaking lip-sync & expressions)
  const jaw = makeBone('jaw', head, 0, 0.056, 0.012);
  const chinGeo = trackGeo(new THREE.SphereGeometry(0.054, 24, 18));
  chinGeo.scale(0.92, 0.92, 1.0);
  addMesh(jaw, chinGeo, skinMat, 0, -0.023, 0.018);

  // Inner mouth cavity + subtle upper teeth strip visible while talking/smiling
  const innerMouthGeo = trackGeo(new THREE.SphereGeometry(0.024, 14, 10));
  innerMouthGeo.scale(1.15, 0.65, 0.5);
  const mouthInnerMesh = addMesh(head, innerMouthGeo, mouthInnerMat, 0, 0.036, 0.08);
  mouthInnerMesh.scale.set(1, 0.35, 1);

  const teethGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.0065, 0.008));
  const upperTeethMesh = addMesh(head, teethGeo, teethMat, 0, 0.04, 0.084);
  upperTeethMesh.visible = false;

  // Sculpted Upper & Lower rosy-coral glossy lips
  const upperLipGroup = new THREE.Group();
  upperLipGroup.position.set(0, 0.042, 0.088);
  head.add(upperLipGroup);

  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.023, -0.002, -0.007),
    new THREE.Vector3(-0.009, 0.0038, 0.0055),
    new THREE.Vector3(0, 0.0012, 0.0072),
    new THREE.Vector3(0.009, 0.0038, 0.0055),
    new THREE.Vector3(0.023, -0.002, -0.007),
  ]);
  const upperLipGeo = trackGeo(new THREE.TubeGeometry(upperLipCurve, 18, 0.0062, 10, false));
  const upperLipMesh = addMesh(upperLipGroup, upperLipGeo, lipMat);

  const lowerLipGroup = new THREE.Group();
  lowerLipGroup.position.set(0, 0.032, 0.086);
  head.add(lowerLipGroup);

  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.021, 0.002, -0.006),
    new THREE.Vector3(-0.009, -0.0035, 0.0045),
    new THREE.Vector3(0, -0.0045, 0.0068),
    new THREE.Vector3(0.009, -0.0035, 0.0045),
    new THREE.Vector3(0.021, 0.002, -0.006),
  ]);
  const lowerLipGeo = trackGeo(new THREE.TubeGeometry(lowerLipCurve, 18, 0.0068, 10, false));
  const lowerLipMesh = addMesh(lowerLipGroup, lowerLipGeo, lipMat);

  const cornerGeo = trackGeo(new THREE.SphereGeometry(0.0046, 8, 8));
  const rightCorner = addMesh(head, cornerGeo, lipMat, -0.023, 0.038, 0.082);
  const leftCorner = addMesh(head, cornerGeo, lipMat, 0.023, 0.038, 0.082);

  // --- Expressive Warm Brown Eyes & Eyelids ---
  const eyeBallGeo = trackGeo(new THREE.SphereGeometry(0.019, 22, 18));
  const eyeRight = makeBone('eye_right', head, -0.03, 0.1, 0.077);
  const eyeRightMesh = addMesh(eyeRight, eyeBallGeo, eyeMat);
  eyeRightMesh.rotation.y = -Math.PI / 2;

  const eyeLeft = makeBone('eye_left', head, 0.03, 0.1, 0.077);
  const eyeLeftMesh = addMesh(eyeLeft, eyeBallGeo, eyeMat);
  eyeLeftMesh.rotation.y = -Math.PI / 2;

  const lidGeo = trackGeo(new THREE.SphereGeometry(0.0208, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const upperLidRight = new THREE.Group();
  upperLidRight.position.set(-0.03, 0.1, 0.077);
  head.add(upperLidRight);
  addMesh(upperLidRight, lidGeo, skinMat, 0, 0, 0, -0.96, 0, 0);

  const upperLidLeft = new THREE.Group();
  upperLidLeft.position.set(0.03, 0.1, 0.077);
  head.add(upperLidLeft);
  addMesh(upperLidLeft, lidGeo, skinMat, 0, 0, 0, -0.96, 0, 0);

  const lowerLidGeo = trackGeo(new THREE.SphereGeometry(0.0204, 16, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.45));
  const lowerLidRight = new THREE.Group();
  lowerLidRight.position.set(-0.03, 0.1, 0.077);
  head.add(lowerLidRight);
  addMesh(lowerLidRight, lowerLidGeo, skinMat, 0, 0, 0, 0.6, 0, 0);

  const lowerLidLeft = new THREE.Group();
  lowerLidLeft.position.set(0.03, 0.1, 0.077);
  head.add(lowerLidLeft);
  addMesh(lowerLidLeft, lowerLidGeo, skinMat, 0, 0, 0, 0.6, 0, 0);

  // Delicate dark lashes curve
  const lashCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.017, 0.0085, 0.013),
    new THREE.Vector3(0, 0.0135, 0.0175),
    new THREE.Vector3(0.014, 0.0095, 0.014),
  ]);
  const lashGeoR = trackGeo(new THREE.TubeGeometry(lashCurveR, 14, 0.0024, 7, false));
  addMesh(head, lashGeoR, browMat, -0.03, 0.1, 0.077);
  addMesh(head, lashGeoR, browMat, 0.03, 0.1, 0.077, 0, Math.PI, 0).scale.x = -1;

  // Softly arched brown eyebrows
  const browGroupRight = new THREE.Group();
  browGroupRight.position.set(-0.03, 0.128, 0.088);
  head.add(browGroupRight);
  const browCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.016, -0.0015, 0.004),
    new THREE.Vector3(0, 0.0052, 0.007),
    new THREE.Vector3(-0.02, -0.0038, -0.006),
  ]);
  addMesh(browGroupRight, trackGeo(new THREE.TubeGeometry(browCurveR, 12, 0.0033, 7, false)), browMat);

  const browGroupLeft = new THREE.Group();
  browGroupLeft.position.set(0.03, 0.128, 0.088);
  head.add(browGroupLeft);
  const browCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.016, -0.0015, 0.004),
    new THREE.Vector3(0, 0.0052, 0.007),
    new THREE.Vector3(0.02, -0.0038, -0.006),
  ]);
  addMesh(browGroupLeft, trackGeo(new THREE.TubeGeometry(browCurveL, 12, 0.0033, 7, false)), browMat);

  // --- Long Lush Chestnut-Brown Wavy Hair + Tortoiseshell Claw Clip ---
  const hairCapGeo = trackGeo(new THREE.SphereGeometry(0.105, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.62));
  hairCapGeo.scale(0.95, 1.12, 1.04);
  addMesh(head, hairCapGeo, hairMat, 0, 0.098, -0.012, -0.18, 0, 0);

  // Center-parted soft waves flowing down past shoulders and over right collarbone (matches portrait!)
  const lockSpecs: Array<{ pts: [number, number, number][]; radius: number }> = [
    // Right side wispy face-framing tendrils (viewer's left)
    { pts: [[-0.008, 0.19, 0.068], [-0.062, 0.145, 0.064], [-0.094, 0.055, 0.052], [-0.102, -0.06, 0.062], [-0.09, -0.18, 0.074]], radius: 0.02 },
    { pts: [[-0.028, 0.188, 0.048], [-0.082, 0.138, 0.036], [-0.108, 0.038, 0.024], [-0.118, -0.09, 0.042], [-0.108, -0.24, 0.066], [-0.098, -0.34, 0.058]], radius: 0.028 },
    { pts: [[-0.05, 0.175, 0.018], [-0.106, 0.11, 0.002], [-0.128, -0.01, -0.01], [-0.132, -0.14, 0.012], [-0.12, -0.29, 0.038]], radius: 0.032 },
    { pts: [[-0.072, 0.155, -0.026], [-0.114, 0.075, -0.048], [-0.126, -0.07, -0.065], [-0.114, -0.24, -0.062]], radius: 0.034 },
    // Left side wispy face-framing tendrils (viewer's right)
    { pts: [[0.008, 0.19, 0.068], [0.062, 0.145, 0.064], [0.092, 0.058, 0.05], [0.098, -0.045, 0.03], [0.092, -0.14, 0.005]], radius: 0.019 },
    { pts: [[0.028, 0.188, 0.046], [0.082, 0.136, 0.03], [0.108, 0.038, 0.008], [0.118, -0.085, -0.018], [0.11, -0.22, -0.028]], radius: 0.028 },
    { pts: [[0.05, 0.174, 0.014], [0.104, 0.11, -0.012], [0.124, -0.01, -0.034], [0.126, -0.15, -0.052], [0.114, -0.27, -0.058]], radius: 0.031 },
    { pts: [[0.072, 0.155, -0.026], [0.112, 0.075, -0.052], [0.124, -0.07, -0.07], [0.11, -0.23, -0.07]], radius: 0.033 },
    // Flowing back hair volume held softly by the claw clip
    { pts: [[0, 0.172, -0.052], [0, 0.085, -0.112], [0, -0.07, -0.116], [0, -0.24, -0.102], [0, -0.34, -0.09]], radius: 0.054 },
    { pts: [[-0.046, 0.158, -0.056], [-0.064, 0.062, -0.104], [-0.074, -0.085, -0.108], [-0.068, -0.26, -0.092]], radius: 0.045 },
    { pts: [[0.046, 0.158, -0.056], [0.064, 0.062, -0.104], [0.074, -0.085, -0.108], [0.068, -0.26, -0.092]], radius: 0.045 },
  ];

  for (const spec of lockSpecs) {
    const curve = new THREE.CatmullRomCurve3(spec.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geo = trackGeo(new THREE.TubeGeometry(curve, 20, spec.radius, 10, false));
    addMesh(head, geo, hairMat);
  }

  // Sculpted Tortoiseshell Claw Clip peeking from upper right/back side (matches portrait!)
  const clipGroup = new THREE.Group();
  clipGroup.position.set(-0.076, 0.132, -0.062);
  clipGroup.rotation.set(-0.22, -0.82, 0.42);
  head.add(clipGroup);
  const clipArchGeo = trackGeo(new THREE.TorusGeometry(0.038, 0.0085, 8, 22, Math.PI * 1.15));
  addMesh(clipGroup, clipArchGeo, clawClipMat, 0, 0, 0);
  const clipToothGeo = trackGeo(new THREE.BoxGeometry(0.0055, 0.032, 0.006));
  for (let i = -2; i <= 2; i++) {
    addMesh(clipGroup, clipToothGeo, clawClipMat, i * 0.013, 0.014, 0.005, 0.3, 0, -i * 0.18);
  }

  // --- Helper to build articulated Long-Sleeve Arm + Watch/Bracelets + Hand + 5 Fingers ---
  const buildArm = (isRight: boolean) => {
    const side = isRight ? -1 : 1; // Avatar's RIGHT = -X, LEFT = +X
    const clavName: BoneName = isRight ? 'clavicle_right' : 'clavicle_left';
    const upperName: BoneName = isRight ? 'upper_arm_right' : 'upper_arm_left';
    const foreName: BoneName = isRight ? 'forearm_right' : 'forearm_left';
    const handName: BoneName = isRight ? 'hand_right' : 'hand_left';
    const sfx = isRight ? 'r' : 'l';

    const clavicle = makeBone(clavName, chest, side * 0.055, 0.128, 0);
    const upperArm = makeBone(upperName, clavicle, side * 0.132, -0.008, -0.004);

    // Shoulder cap & cream ribbed knit long sleeve
    const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.052, 20, 16));
    addMesh(upperArm, shoulderGeo, sweaterMat, 0, -0.005, 0);
    const upperGeo = trackGeo(createTaperedSegmentGeo(0.046, 0.038, upperArmLen, 18));
    addMesh(upperArm, upperGeo, sweaterMat, 0, 0, 0);

    // Forearm (elbow hinge)
    const forearm = makeBone(foreName, upperArm, 0, -upperArmLen, 0);
    const elbowCapGeo = trackGeo(new THREE.SphereGeometry(0.035, 16, 12));
    addMesh(forearm, elbowCapGeo, sweaterMat, 0, 0, 0);

    // Cream ribbed knit long sleeve down to graceful wrist cuff (matches portrait!)
    const foreSleeveGeo = trackGeo(createTaperedSegmentGeo(0.037, 0.027, forearmLen * 0.84, 18));
    addMesh(forearm, foreSleeveGeo, sweaterMat, 0, 0, 0);
    const cuffGeo = trackGeo(new THREE.TorusGeometry(0.0265, 0.0052, 8, 22));
    addMesh(forearm, cuffGeo, sweaterMat, 0, -forearmLen * 0.83, 0, Math.PI / 2, 0, 0);
    const wristSkinGeo = trackGeo(createTaperedSegmentGeo(0.024, 0.021, forearmLen * 0.22, 16));
    addMesh(forearm, wristSkinGeo, skinMat, 0, -forearmLen * 0.8, 0);

    // Left wrist jewelry matching portrait: gold bangle + two-tone watch + delicate charm bracelet
    if (!isRight) {
      // Thin gold bangle above watch
      const bangleGeo = trackGeo(new THREE.TorusGeometry(0.025, 0.0022, 8, 24));
      addMesh(forearm, bangleGeo, goldMat, 0, -forearmLen * 0.86, 0, Math.PI / 2, 0, 0);

      // Two-tone gold & silver wristwatch strap + round cream dial bezel
      const strapGeo = trackGeo(new THREE.TorusGeometry(0.0242, 0.0038, 8, 24));
      addMesh(forearm, strapGeo, silverMat, 0, -forearmLen * 0.915, 0, Math.PI / 2, 0, 0);
      const watchCaseGeo = trackGeo(new THREE.CylinderGeometry(0.0115, 0.0115, 0.0055, 20));
      addMesh(forearm, watchCaseGeo, goldMat, 0, -forearmLen * 0.915, 0.025, Math.PI / 2, 0, 0);
      const dialGeo = trackGeo(new THREE.CircleGeometry(0.0095, 20));
      addMesh(forearm, dialGeo, watchDialMat, 0, -forearmLen * 0.915, 0.0282, 0, 0, 0);

      // Delicate gold charm bracelet near wrist
      const charmGeo = trackGeo(new THREE.TorusGeometry(0.0235, 0.0014, 8, 22));
      addMesh(forearm, charmGeo, goldMat, 0, -forearmLen * 0.96, 0, Math.PI / 2, 0, 0);
      const miniPearlGeo = trackGeo(new THREE.SphereGeometry(0.0028, 8, 8));
      addMesh(forearm, miniPearlGeo, pearlMat, 0, -forearmLen * 0.96, 0.024);
      addMesh(forearm, miniPearlGeo, pearlMat, 0.017, -forearmLen * 0.96, 0.017);
    }

    // Hand (wrist joint)
    const hand = makeBone(handName, forearm, 0, -forearmLen, 0);
    const palmPadGeo = trackGeo(new THREE.SphereGeometry(0.032, 16, 12));
    palmPadGeo.scale(0.86, 1.12, 0.42);
    addMesh(hand, palmPadGeo, skinMat, 0, -0.036, 0);
    const wristGeo = trackGeo(new THREE.SphereGeometry(0.0205, 12, 10));
    addMesh(hand, wristGeo, skinMat, 0, -0.004, 0);

    // 5 articulated fingers (2 phalanx bones each = 10 bones per hand!)
    const fingerSpecs: Array<{
      key: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
      x: number;
      y: number;
      z: number;
      len1: number;
      len2: number;
      rad: number;
      rzBase: number;
    }> = [
      { key: 'thumb', x: -side * 0.026, y: -0.025, z: 0.009, len1: 0.027, len2: 0.023, rad: 0.007, rzBase: -side * 0.55 },
      { key: 'index', x: -side * 0.019, y: -0.068, z: 0.003, len1: 0.034, len2: 0.026, rad: 0.006, rzBase: -side * 0.05 },
      { key: 'middle', x: -side * 0.005, y: -0.071, z: 0.002, len1: 0.038, len2: 0.028, rad: 0.0062, rzBase: 0 },
      { key: 'ring', x: side * 0.009, y: -0.069, z: 0.001, len1: 0.035, len2: 0.025, rad: 0.0058, rzBase: side * 0.04 },
      { key: 'pinky', x: side * 0.022, y: -0.063, z: -0.001, len1: 0.027, len2: 0.021, rad: 0.005, rzBase: side * 0.1 },
    ];

    for (const f of fingerSpecs) {
      const b1Name = `${f.key}_${sfx}_1` as BoneName;
      const b2Name = `${f.key}_${sfx}_2` as BoneName;
      const b1 = makeBone(b1Name, hand, f.x, f.y, f.z);
      b1.rotation.z = f.rzBase;
      const g1 = trackGeo(createTaperedSegmentGeo(f.rad, f.rad * 0.88, f.len1, 10));
      addMesh(b1, g1, skinMat);

      // Gold & tiny pearl ring on avatar's left ring finger (matches portrait!)
      if (!isRight && f.key === 'ring') {
        const ringBandGeo = trackGeo(new THREE.TorusGeometry(f.rad * 1.05, 0.0013, 8, 16));
        addMesh(b1, ringBandGeo, goldMat, 0, -f.len1 * 0.36, 0, Math.PI / 2, 0, 0);
        addMesh(b1, trackGeo(new THREE.SphereGeometry(0.0034, 10, 8)), pearlMat, 0, -f.len1 * 0.36, f.rad * 1.25);
      }

      const b2 = makeBone(b2Name, b1, 0, -f.len1, 0);
      const g2 = trackGeo(createTaperedSegmentGeo(f.rad * 0.86, f.rad * 0.68, f.len2, 10));
      addMesh(b2, g2, skinMat);
      addMesh(
        b2,
        trackGeo(new THREE.SphereGeometry(f.rad * 0.56, 8, 6)),
        nailMat,
        0,
        -f.len2 + 0.002,
        f.rad * 0.35
      );
    }
  };

  buildArm(true); // Right arm (-X)
  buildArm(false); // Left arm (+X)

  // --- Helper to build articulated Leg + Ankle + Cream Shoe + Toe ---
  const buildLeg = (isRight: boolean) => {
    const side = isRight ? -1 : 1;
    const thighName: BoneName = isRight ? 'thigh_right' : 'thigh_left';
    const shinName: BoneName = isRight ? 'shin_right' : 'shin_left';
    const footName: BoneName = isRight ? 'foot_right' : 'foot_left';
    const toeName: BoneName = isRight ? 'toe_right' : 'toe_left';

    const thigh = makeBone(thighName, pelvis, side * 0.088, -0.02, 0);
    addMesh(thigh, trackGeo(new THREE.SphereGeometry(0.072, 18, 14)), trousersMat, 0, 0, 0);
    addMesh(thigh, trackGeo(createTaperedSegmentGeo(0.074, 0.056, thighLen, 20)), trousersMat);

    const shin = makeBone(shinName, thigh, 0, -thighLen, 0);
    addMesh(shin, trackGeo(new THREE.SphereGeometry(0.053, 16, 12)), trousersMat, 0, 0, 0);
    addMesh(shin, trackGeo(createTaperedSegmentGeo(0.056, 0.043, shinLen * 0.96, 18)), trousersMat);

    const foot = makeBone(footName, shin, 0, -shinLen, 0);
    // Sleek cream/nude ankle shoe with warm sole resting flush at y = 0
    const ankleColGeo = trackGeo(new THREE.CylinderGeometry(0.039, 0.042, 0.064, 18));
    addMesh(foot, ankleColGeo, bootMat, 0, -0.032, 0);
    const heelGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.034, 0.052));
    addMesh(foot, heelGeo, bootMat, 0, -ankleHeight + 0.025, -0.022);
    const heelSoleGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.012, 0.054));
    addMesh(foot, heelSoleGeo, soleMat, 0, -ankleHeight + 0.006, -0.022);

    const soleMidGeo = trackGeo(new THREE.SphereGeometry(0.046, 16, 12));
    soleMidGeo.scale(0.92, 0.52, 1.85);
    addMesh(foot, soleMidGeo, bootMat, 0, -ankleHeight + 0.026, 0.048);
    const flatSoleGeo = trackGeo(new THREE.BoxGeometry(0.072, 0.01, 0.14));
    addMesh(foot, flatSoleGeo, soleMat, 0, -ankleHeight + 0.005, 0.05);

    const toe = makeBone(toeName, foot, 0, -ankleHeight + 0.018, 0.112);
    const toeCapGeo = trackGeo(new THREE.SphereGeometry(0.036, 14, 10));
    toeCapGeo.scale(1.04, 0.48, 1.35);
    addMesh(toe, toeCapGeo, bootMat, 0, 0, 0.018);
  };

  buildLeg(true); // Right leg (-X)
  buildLeg(false); // Left leg (+X)

  // --- Body Landmark IK Anchors (move dynamically with bones!) ---
  makeAnchor('head_top', head, 0, 0.23, 0);
  makeAnchor('forehead', head, 0, 0.145, 0.105);
  makeAnchor('eyes', head, 0, 0.1, 0.11);
  makeAnchor('right_cheek', head, -0.072, 0.068, 0.092);
  makeAnchor('left_cheek', head, 0.072, 0.068, 0.092);
  makeAnchor('chin', head, 0, 0.01, 0.095);
  makeAnchor('mouth', head, 0, 0.038, 0.115);
  makeAnchor('neck', neck, 0, 0.055, 0.068);
  makeAnchor('chest', chest, 0, 0.06, 0.135);
  makeAnchor('heart', chest, 0.045, 0.068, 0.135); // Anatomical left chest / heart
  makeAnchor('right_shoulder', chest, -0.185, 0.125, 0.05);
  makeAnchor('left_shoulder', chest, 0.185, 0.125, 0.05);
  makeAnchor('stomach', spineUpper, 0, 0.04, 0.128);
  makeAnchor('waist', spineLower, 0, 0.05, 0.12);
  makeAnchor('right_hip', pelvis, -0.175, 0.01, 0.04);
  makeAnchor('left_hip', pelvis, 0.175, 0.01, 0.04);
  makeAnchor('right_knee', bones.shin_right, -0.02, 0.02, 0.085);
  makeAnchor('left_knee', bones.shin_left, 0.02, 0.02, 0.085);
  makeAnchor('front_high', chest, 0, 0.18, 0.38);
  makeAnchor('front_mid', chest, 0, -0.02, 0.42);
  makeAnchor('front_low', pelvis, 0, -0.08, 0.38);
  makeAnchor('above_head', head, 0, 0.34, 0.08);
  makeAnchor('right_side', chest, -0.44, 0.05, 0.12);
  makeAnchor('left_side', chest, 0.44, 0.05, 0.12);

  // --- Morph / Facial Blendshape Controller ---
  const applyMorphs = (w: Record<string, number>) => {
    const smile = THREE.MathUtils.clamp(w.smile ?? 0, 0, 1);
    const frown = THREE.MathUtils.clamp(w.frown ?? 0, 0, 1);
    const surprise = THREE.MathUtils.clamp(w.surprise ?? 0, 0, 1);
    const browL = THREE.MathUtils.clamp(w.brow_raise_left ?? 0, 0, 1);
    const browR = THREE.MathUtils.clamp(w.brow_raise_right ?? 0, 0, 1);
    const furrow = THREE.MathUtils.clamp(w.brow_furrow ?? 0, 0, 1);
    const blinkL = THREE.MathUtils.clamp(w.blink_left ?? 0, 0, 1);
    const blinkR = THREE.MathUtils.clamp(w.blink_right ?? 0, 0, 1);
    const squint = THREE.MathUtils.clamp(w.squint ?? 0, 0, 1);
    const mouthOpen = THREE.MathUtils.clamp(w.mouth_open ?? 0, 0, 1);
    const mouthRound = THREE.MathUtils.clamp(w.mouth_round ?? 0, 0, 1);
    const mouthWide = THREE.MathUtils.clamp(w.mouth_wide ?? 0, 0, 1);

    // Upper & lower eyelids
    upperLidRight.rotation.x = blinkR * 1.18 + squint * 0.28 - surprise * 0.16;
    upperLidLeft.rotation.x = blinkL * 1.18 + squint * 0.28 - surprise * 0.16;
    lowerLidRight.rotation.x = -(squint * 0.26 + smile * 0.16);
    lowerLidLeft.rotation.x = -(squint * 0.26 + smile * 0.16);

    // Eyebrows
    browGroupRight.position.y = 0.128 + browR * 0.014 + surprise * 0.012 - furrow * 0.008;
    browGroupRight.rotation.z = furrow * 0.22 - browR * 0.08 + smile * 0.04;
    browGroupLeft.position.y = 0.128 + browL * 0.014 + surprise * 0.012 - furrow * 0.008;
    browGroupLeft.rotation.z = -furrow * 0.22 + browL * 0.08 - smile * 0.04;

    // Smile, frown, wide, round mouth shapes
    const widthScale = 1 + smile * 0.18 + mouthWide * 0.22 - mouthRound * 0.28;
    const heightScale = 1 + mouthOpen * 0.45 + surprise * 0.35;

    upperLipMesh.scale.set(widthScale, heightScale, 1);
    lowerLipMesh.scale.set(widthScale, heightScale, 1);

    upperLipGroup.position.y = 0.042 + mouthOpen * 0.005 + smile * 0.002 + surprise * 0.004;
    lowerLipGroup.position.y = 0.032 - mouthOpen * 0.015 - surprise * 0.011;

    const cornerLift = smile * 0.008 - frown * 0.007;
    const cornerSpread = (widthScale - 1) * 0.024;
    rightCorner.position.set(-0.023 - cornerSpread, 0.038 + cornerLift, 0.082);
    leftCorner.position.set(0.023 + cornerSpread, 0.038 + cornerLift, 0.082);

    upperLipGroup.rotation.x = -smile * 0.08 + frown * 0.1;
    lowerLipGroup.rotation.x = smile * 0.12 - frown * 0.1;

    // Inner mouth cavity + subtle teeth visibility during wide smile or speech
    const cavityScaleY = 0.2 + mouthOpen * 1.18 + surprise * 0.85;
    mouthInnerMesh.scale.set(widthScale * 0.96, cavityScaleY, 0.85);
    mouthInnerMesh.position.y = 0.037 - mouthOpen * 0.004;
    upperTeethMesh.visible = mouthOpen > 0.14 || smile > 0.65 || surprise > 0.4;
    upperTeethMesh.scale.set(widthScale * 0.95, 1, 1);

    // Warm rosy cheeks slightly intensify with smile
    cheekBlushMat.opacity = 0.18 + smile * 0.12;
  };

  // Expose helper to update debug skeleton lines cleanly each frame
  const _aPos = new THREE.Vector3();
  const _bPos = new THREE.Vector3();
  const updateDebugLines = () => {
    if (!skeletonDebugGroup.visible) return;
    root.updateMatrixWorld(true);
    for (const item of debugLines) {
      item.a.getWorldPosition(_aPos);
      item.b.getWorldPosition(_bPos);
      root.worldToLocal(_aPos);
      root.worldToLocal(_bPos);
      const posAttr = item.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, _aPos.x, _aPos.y, _aPos.z);
      posAttr.setXYZ(1, _bPos.x, _bPos.y, _bPos.z);
      posAttr.needsUpdate = true;
    }
  };

  skeletonDebugGroup.userData.updateLines = updateDebugLines;

  const origVisibleSetter = () => {
    const visible = skeletonDebugGroup.visible;
    root.traverse((obj) => {
      if (obj.userData.isDebug) {
        obj.visible = visible;
      }
    });
  };
  skeletonDebugGroup.userData.syncDots = origVisibleSetter;

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    root,
    bones,
    anchors,
    morphTargets: {
      meshes: [upperLipMesh, lowerLipMesh, mouthInnerMesh, upperTeethMesh],
      apply: applyMorphs,
    },
    skeletonHelper: skeletonDebugGroup,
    limbLengths: {
      upperArm: upperArmLen,
      forearm: forearmLen,
      thigh: thighLen,
      shin: shinLen,
    },
    basePelvisY,
    dispose,
  };
}
