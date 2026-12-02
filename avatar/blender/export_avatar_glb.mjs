/**
 * Generates stylized Pixar/Disney/anime-3D SignAI ASL communication avatars
 * (Male "Kai" & Female "Maya") matching the SignAI hoodie character aesthetic:
 * - Warm friendly cartoon face with large expressive eyes, articulated eyelids/brows,
 *   and articulated `Jaw` + teeth + tongue for real-time lip-sync.
 * - Full-body skeletal rig (`Hips`, `Spine`, `Spine1`, `Chest`, `Neck`, `Head`, legs/feet,
 *   arms, and 30 finger joints) aligned with Mixamo & Blender specs.
 * - Dark navy SignAI hoodie with hood collar, drawstrings, kangaroo pocket, and
 *   glowing cyan-blue SignAI hand emblem on the left chest.
 *
 * Exports:
 *   - `frontend/public/models/signai_avatar_male.glb`
 *   - `frontend/public/models/signai_avatar_female.glb`
 *   - `frontend/public/models/signai_avatar.glb` (default copy of male)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const threeEntry = pathToFileURL(resolve(repoRoot, 'frontend/node_modules/three/build/three.module.js')).href;
const exporterEntry = pathToFileURL(resolve(repoRoot, 'frontend/node_modules/three/examples/jsm/exporters/GLTFExporter.js')).href;

const THREE = await import(threeEntry);
const { GLTFExporter } = await import(exporterEntry);

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          if (typeof this.onloadend === 'function') this.onloadend();
          if (typeof this.onload === 'function') this.onload({ target: this });
        })
        .catch((err) => {
          if (typeof this.onerror === 'function') this.onerror(err);
        });
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          const mime = blob.type || 'application/octet-stream';
          this.result = `data:${mime};base64,${b64}`;
          if (typeof this.onloadend === 'function') this.onloadend();
          if (typeof this.onload === 'function') this.onload({ target: this });
        })
        .catch((err) => {
          if (typeof this.onerror === 'function') this.onerror(err);
        });
    }
  };
}

function makeRoundedPalmGeometry() {
  const shape = new THREE.Shape();
  const w = 0.04;
  const h = 0.046;
  const r = 0.014;
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w * 0.94, h - r);
  shape.quadraticCurveTo(w * 0.94, h, w * 0.94 - r, h);
  shape.lineTo(-w * 0.94 + r, h);
  shape.quadraticCurveTo(-w * 0.94, h, -w * 0.94, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 4,
    curveSegments: 12,
  });
  geo.center();
  return geo;
}

function makeSweptLock(points, radiusStart, radiusEnd, material) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 16, radiusStart, 10, false);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const center = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / 11);
    const t = Math.min(1, ringIdx / 16);
    curve.getPointAt(t, center);
    v.fromBufferAttribute(pos, i).sub(center);
    const taper = 1 - t * (1 - radiusEnd / radiusStart);
    v.multiplyScalar(taper).add(center);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

function addMorphTarget(geometry, targetName, offsetFn) {
  const basePos = geometry.attributes.position;
  const arr = new Float32Array(basePos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < basePos.count; i++) {
    v.fromBufferAttribute(basePos, i);
    offsetFn(v);
    arr[i * 3] = v.x;
    arr[i * 3 + 1] = v.y;
    arr[i * 3 + 2] = v.z;
  }
  geometry.morphAttributes.position = geometry.morphAttributes.position || [];
  geometry.morphAttributes.position.push(new THREE.BufferAttribute(arr, 3));
  geometry.userData = geometry.userData || {};
  geometry.userData.targetNames = geometry.userData.targetNames || [];
  geometry.userData.targetNames.push(targetName);
}

function createMaterials(gender) {
  const mat = (name, opts) => {
    const m = new THREE.MeshStandardMaterial(opts);
    m.name = name;
    return m;
  };
  return {
    skin: mat('SkinMat', { color: 0xf7cbb0, roughness: 0.44 }),
    skinShade: mat('SkinShadeMat', { color: 0xeeb99b, roughness: 0.48 }),
    blush: mat('BlushMat', { color: 0xf29c94, roughness: 0.56 }),
    nail: mat('NailMat', { color: 0xfde6d8, roughness: 0.32 }),
    hair: mat('HairMat', { color: gender === 'male' ? 0x2a1d17 : 0x362219, roughness: 0.36 }),
    hairDark: mat('HairDarkMat', { color: 0x17100e, roughness: 0.34 }),
    hoodie: mat('HoodieMat', { color: gender === 'male' ? 0x263550 : 0x2f3b5c, roughness: 0.62 }),
    hoodieShade: mat('HoodieShadeMat', { color: 0x1b273d, roughness: 0.66 }),
    hoodieInner: mat('HoodieInnerMat', { color: 0x385075, roughness: 0.68 }),
    pants: mat('PantsMat', { color: 0x182030, roughness: 0.7 }),
    shoeMain: mat('ShoeMainMat', { color: 0xf1f5f9, roughness: 0.42 }),
    shoeSole: mat('ShoeSoleMat', { color: 0x38bdf8, roughness: 0.32 }),
    accentGlow: mat('AccentGlowMat', {
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
    sclera: mat('ScleraMat', { color: 0xffffff, roughness: 0.14 }),
    irisOuter: mat('EyeIrisMat', { color: 0x2b1b15, roughness: 0.14 }),
    irisInner: mat('EyeIrisInnerMat', { color: 0x5c3a2a, roughness: 0.12 }),
    black: mat('PupilMat', { color: 0x090b10, roughness: 0.08 }),
    white: mat('CatchlightMat', { color: 0xffffff, roughness: 0.06, emissive: 0xffffff, emissiveIntensity: 0.3 }),
    lip: mat('LipMat', { color: gender === 'male' ? 0xb55752 : 0xc95f66, roughness: 0.42 }),
    mouthDark: mat('MouthDarkMat', { color: 0x451218, roughness: 0.7 }),
    tongue: mat('TongueMat', { color: 0xd96b70, roughness: 0.52 }),
    teeth: mat('TeethMat', { color: 0xfefefe, roughness: 0.25 }),
  };
}

function buildHandRig(side, mats) {
  const s = side === 'R' ? -1 : 1;
  const hand = new THREE.Group();
  hand.name = `Hand_${side}`;

  // Ribbed wrist transition at hand base
  const wristBand = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), mats.skin);
  wristBand.scale.set(1.05, 0.65, 0.78);
  wristBand.position.set(0, -0.005, 0);
  hand.add(wristBand);

  // Palm & thenar muscle
  const palm = new THREE.Mesh(makeRoundedPalmGeometry(), mats.skin);
  palm.position.set(0, -0.056, 0);
  hand.add(palm);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 12), mats.skin);
  thenar.scale.set(1.1, 1.35, 0.58);
  thenar.position.set(s * 0.02, -0.048, -0.008);
  hand.add(thenar);

  const fingerSpecs = [
    { name: 'Index', x: s * 0.029, y: -0.102, len: [0.034, 0.026, 0.02], r: 0.0102 },
    { name: 'Middle', x: s * 0.0095, y: -0.106, len: [0.038, 0.028, 0.021], r: 0.0106 },
    { name: 'Ring', x: s * -0.0105, y: -0.103, len: [0.035, 0.026, 0.02], r: 0.0101 },
    { name: 'Pinky', x: s * -0.029, y: -0.096, len: [0.027, 0.021, 0.017], r: 0.0088 },
  ];

  for (const spec of fingerSpecs) {
    const j1 = new THREE.Group();
    j1.name = `${spec.name}_01_${side}`;
    j1.position.set(spec.x, spec.y, 0);
    hand.add(j1);

    j1.add(new THREE.Mesh(new THREE.SphereGeometry(spec.r * 1.04, 10, 10), mats.skin));
    const m1 = new THREE.Mesh(new THREE.CapsuleGeometry(spec.r, spec.len[0] * 0.7, 6, 12), mats.skin);
    m1.position.set(0, -spec.len[0] * 0.5, 0);
    j1.add(m1);

    const j2 = new THREE.Group();
    j2.name = `${spec.name}_02_${side}`;
    j2.position.set(0, -spec.len[0], 0);
    j1.add(j2);

    const m2 = new THREE.Mesh(new THREE.CapsuleGeometry(spec.r * 0.9, spec.len[1] * 0.7, 6, 12), mats.skin);
    m2.position.set(0, -spec.len[1] * 0.5, 0);
    j2.add(m2);

    const j3 = new THREE.Group();
    j3.name = `${spec.name}_03_${side}`;
    j3.position.set(0, -spec.len[1], 0);
    j2.add(j3);

    const m3 = new THREE.Mesh(new THREE.CapsuleGeometry(spec.r * 0.8, spec.len[2] * 0.65, 6, 12), mats.skin);
    m3.position.set(0, -spec.len[2] * 0.5, 0);
    j3.add(m3);

    const nail = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.64, 8, 8), mats.nail);
    nail.scale.set(0.95, 1.15, 0.35);
    nail.position.set(0, -spec.len[2] * 0.72, spec.r * 0.64);
    j3.add(nail);
  }

  // Articulated 3-segment thumb
  const t1 = new THREE.Group();
  t1.name = `Thumb_01_${side}`;
  t1.position.set(s * 0.04, -0.036, -0.007);
  hand.add(t1);

  const tm1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0122, 0.024, 6, 12), mats.skin);
  tm1.position.set(0, -0.017, 0);
  t1.add(tm1);

  const t2 = new THREE.Group();
  t2.name = `Thumb_02_${side}`;
  t2.position.set(0, -0.033, 0);
  t1.add(t2);

  const tm2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0112, 0.02, 6, 12), mats.skin);
  tm2.position.set(0, -0.014, 0);
  t2.add(tm2);

  const t3 = new THREE.Group();
  t3.name = `Thumb_03_${side}`;
  t3.position.set(0, -0.027, 0);
  t2.add(t3);

  const tm3 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0102, 0.016, 6, 12), mats.skin);
  tm3.position.set(0, -0.011, 0);
  t3.add(tm3);

  return hand;
}

function buildArmRig(side, gender, mats) {
  const s = side === 'R' ? -1 : 1;
  const shoulderX = gender === 'female' ? 0.202 : 0.224;
  const sleeveRadius = gender === 'female' ? 0.062 : 0.068;

  const shoulder = new THREE.Group();
  shoulder.name = `Shoulder_${side}`;
  shoulder.position.set(s * shoulderX, 0.34, 0);

  // Soft hoodie shoulder drape
  const cap = new THREE.Mesh(new THREE.SphereGeometry(sleeveRadius * 1.06, 18, 16), mats.hoodie);
  shoulder.add(cap);

  const upperArm = new THREE.Group();
  upperArm.name = `UpperArm_${side}`;
  shoulder.add(upperArm);

  const upperSleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(sleeveRadius * 0.88, 0.22, 8, 16),
    mats.hoodie,
  );
  upperSleeve.position.set(0, -0.15, 0);
  upperArm.add(upperSleeve);

  const forearm = new THREE.Group();
  forearm.name = `Forearm_${side}`;
  forearm.position.set(0, -0.3, 0);
  upperArm.add(forearm);

  const elbowFold = new THREE.Mesh(new THREE.SphereGeometry(sleeveRadius * 0.82, 14, 12), mats.hoodieShade);
  forearm.add(elbowFold);

  // Pushed-up sleeve + realistic human skin lower forearm for crisp wrist & hand readability
  const foreSleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(sleeveRadius * 0.74, 0.08, 8, 16),
    mats.hoodie,
  );
  foreSleeve.position.set(0, -0.06, 0);
  forearm.add(foreSleeve);

  const foreCuff = new THREE.Mesh(
    new THREE.TorusGeometry(sleeveRadius * 0.7, 0.012, 8, 18),
    mats.hoodieShade,
  );
  foreCuff.rotation.x = Math.PI * 0.5;
  foreCuff.position.set(0, -0.105, 0);
  forearm.add(foreCuff);

  const foreSkin = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.14, 8, 16), mats.skin);
  foreSkin.position.set(0, -0.195, 0);
  forearm.add(foreSkin);

  const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.033, 12, 10), mats.skinShade);
  wristJoint.position.set(0, -0.272, 0);
  forearm.add(wristJoint);

  const hand = buildHandRig(side, mats);
  hand.scale.setScalar(1.06);
  hand.position.set(0, -0.28, 0);
  forearm.add(hand);

  return shoulder;
}

function buildLegRig(side, gender, mats) {
  const s = side === 'R' ? -1 : 1;
  const hipX = gender === 'female' ? 0.09 : 0.098;

  const thigh = new THREE.Group();
  thigh.name = `Thigh_${side}`;
  thigh.position.set(s * hipX, -0.02, 0);

  const thighMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.31, 8, 16), mats.pants);
  thighMesh.position.set(0, -0.2, 0);
  thigh.add(thighMesh);

  const shin = new THREE.Group();
  shin.name = `Shin_${side}`;
  shin.position.set(0, -0.41, 0);
  thigh.add(shin);

  const shinMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.3, 8, 16), mats.pants);
  shinMesh.position.set(0, -0.19, 0);
  shin.add(shinMesh);

  const foot = new THREE.Group();
  foot.name = `Foot_${side}`;
  foot.position.set(0, -0.41, 0);
  shin.add(foot);

  const sneakerUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.11, 8, 14), mats.shoeMain);
  sneakerUpper.rotation.x = Math.PI * 0.5;
  sneakerUpper.position.set(0, -0.015, 0.045);
  foot.add(sneakerUpper);

  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.21), mats.shoeSole);
  sole.position.set(0, -0.048, 0.045);
  foot.add(sole);

  return thigh;
}

function buildSignAiChestEmblem(mats) {
  const badge = new THREE.Group();
  badge.name = 'SignAIEmblem';
  // Left chest placement on character (+X is character's left side)
  badge.position.set(0.076, 0.245, 0.166);
  badge.rotation.y = 0.22;

  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0028, 10, 24), mats.accentGlow);
  badge.add(glowRing);

  const palmCore = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.004, 14), mats.accentGlow);
  palmCore.rotation.x = Math.PI * 0.5;
  palmCore.position.set(0, -0.003, 0.002);
  badge.add(palmCore);

  const fingerAngles = [-0.55, -0.22, 0.03, 0.26, 0.52];
  for (let i = 0; i < fingerAngles.length; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0022, i === 0 ? 0.008 : 0.012, 4, 8), mats.accentGlow);
    f.rotation.z = fingerAngles[i];
    f.position.set(Math.sin(-fingerAngles[i]) * 0.012, 0.007 + (i === 0 ? -0.005 : 0), 0.002);
    badge.add(f);
  }

  return badge;
}

function buildHair(gender, mats) {
  const hairGroup = new THREE.Group();
  hairGroup.name = 'HairGroup';

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.186, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.62),
    mats.hair,
  );
  dome.scale.set(1.01, 1.04, 1.0);
  dome.position.set(0, 0.168, -0.014);
  hairGroup.add(dome);

  if (gender === 'male') {
    // Tousled spiky bangs & messy crown tufts matching the SignAI character artwork
    const tufts = [
      // Forehead hero swept bangs framing eyebrows cleanly
      [[0.0, 0.32, 0.07], [-0.045, 0.285, 0.148], [-0.095, 0.23, 0.155]],
      [[-0.01, 0.325, 0.08], [0.04, 0.285, 0.152], [0.095, 0.235, 0.15]],
      [[0.02, 0.31, 0.1], [0.0, 0.27, 0.162], [-0.025, 0.225, 0.162]],
      // Dynamic messy top silhouette spikes
      [[0.0, 0.29, 0.02], [-0.07, 0.365, 0.04], [-0.14, 0.34, 0.02]],
      [[0.0, 0.3, 0.0], [0.06, 0.375, 0.03], [0.13, 0.345, 0.02]],
      [[0.0, 0.3, -0.03], [0.0, 0.385, -0.02], [0.02, 0.355, 0.06]],
      [[-0.08, 0.27, -0.06], [-0.17, 0.31, -0.04], [-0.21, 0.25, -0.01]],
      [[0.08, 0.27, -0.06], [0.17, 0.31, -0.04], [0.21, 0.25, -0.01]],
      // Side locks framing ears
      [[-0.145, 0.23, 0.06], [-0.185, 0.17, 0.075], [-0.175, 0.105, 0.05]],
      [[0.145, 0.23, 0.06], [0.185, 0.17, 0.075], [0.175, 0.105, 0.05]],
      // Back nape locks
      [[-0.1, 0.21, -0.14], [-0.12, 0.13, -0.175], [-0.09, 0.06, -0.15]],
      [[0.1, 0.21, -0.14], [0.12, 0.13, -0.175], [0.09, 0.06, -0.15]],
      [[0.0, 0.22, -0.155], [0.0, 0.13, -0.188], [0.0, 0.055, -0.16]],
    ];
    for (const pts of tufts) {
      hairGroup.add(makeSweptLock(pts, 0.042, 0.008, mats.hair));
    }
  } else {
    // Stylized Maya hair: smooth side-parted curtain bangs + layered wavy locks + cute ponytail
    const femaleLocks = [
      [[0.02, 0.31, 0.09], [-0.07, 0.28, 0.145], [-0.15, 0.19, 0.115]],
      [[0.01, 0.315, 0.095], [0.085, 0.275, 0.142], [0.155, 0.185, 0.11]],
      [[-0.14, 0.25, 0.04], [-0.19, 0.14, 0.055], [-0.165, 0.02, 0.035]],
      [[0.14, 0.25, 0.04], [0.19, 0.14, 0.055], [0.165, 0.02, 0.035]],
      [[0.0, 0.25, -0.14], [0.0, 0.14, -0.19], [0.0, 0.03, -0.17]],
      // High playful ponytail tail
      [[0.0, 0.27, -0.16], [0.07, 0.28, -0.25], [0.13, 0.16, -0.27], [0.12, 0.02, -0.22]],
      [[0.0, 0.27, -0.16], [-0.05, 0.26, -0.24], [-0.09, 0.14, -0.26], [-0.08, 0.02, -0.21]],
    ];
    for (const pts of femaleLocks) {
      hairGroup.add(makeSweptLock(pts, 0.045, 0.012, mats.hair));
    }
    // Hair scrunchie tie in SignAI cyan
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 10, 20), mats.accentGlow);
    tie.position.set(0, 0.265, -0.17);
    tie.rotation.x = 0.45;
    hairGroup.add(tie);
  }

  return hairGroup;
}

function buildCartoonHead(gender, mats) {
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.105, 0);

  // Smooth Pixar/anime cartoon face contour
  const jawWidth = gender === 'female' ? 0.115 : 0.124;
  const headProfile = [
    new THREE.Vector2(0.001, -0.022),
    new THREE.Vector2(0.062, -0.01),
    new THREE.Vector2(jawWidth, 0.03),
    new THREE.Vector2(0.162, 0.096),
    new THREE.Vector2(0.176, 0.168),
    new THREE.Vector2(0.166, 0.238),
    new THREE.Vector2(0.124, 0.288),
    new THREE.Vector2(0.06, 0.312),
    new THREE.Vector2(0.001, 0.318),
  ];
  const headMesh = new THREE.Mesh(new THREE.LatheGeometry(headProfile, 36), mats.skin);
  headMesh.scale.set(0.98, 1.0, 0.96);
  head.add(headMesh);

  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 14), mats.skin);
    cheek.scale.set(1.06, 0.8, 0.55);
    cheek.position.set(s * 0.072, 0.09, 0.114);
    head.add(cheek);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), mats.blush);
    blush.scale.set(1.22, 0.55, 0.14);
    blush.position.set(s * 0.082, 0.096, 0.142);
    head.add(blush);

    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), mats.skin);
    ear.scale.set(0.45, 0.95, 0.65);
    ear.position.set(s * 0.171, 0.124, -0.01);
    head.add(ear);
  }

  // Soft anime/Disney sculpted nose
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.013, 14, 12), mats.skinShade);
  noseTip.scale.set(1.0, 0.85, 0.85);
  noseTip.position.set(0, 0.108, 0.169);
  head.add(noseTip);

  // Expressive warm cartoon eyes with dual specular highlights
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? 1 : -1;
    const eyeGroup = new THREE.Group();
    eyeGroup.name = `Eye_${side}`;
    eyeGroup.position.set(s * 0.065, 0.15, 0.146);
    eyeGroup.rotation.y = s * 0.18;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.04, 20, 18), mats.sclera);
    sclera.scale.set(1.04, 1.18, 0.5);
    eyeGroup.add(sclera);

    const irisOuter = new THREE.Mesh(new THREE.SphereGeometry(0.029, 20, 18), mats.irisOuter);
    irisOuter.scale.set(0.96, 1.12, 0.54);
    irisOuter.position.set(0, -0.002, 0.007);
    eyeGroup.add(irisOuter);

    const irisInner = new THREE.Mesh(new THREE.SphereGeometry(0.024, 20, 18), mats.irisInner);
    irisInner.scale.set(0.95, 1.08, 0.56);
    irisInner.position.set(0, -0.003, 0.01);
    eyeGroup.add(irisInner);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 14), mats.black);
    pupil.scale.set(0.95, 1.1, 0.58);
    pupil.position.set(0, -0.002, 0.0145);
    eyeGroup.add(pupil);

    const glintMain = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 10), mats.white);
    glintMain.scale.set(1.1, 1.3, 0.55);
    glintMain.position.set(-0.009, 0.012, 0.0195);
    eyeGroup.add(glintMain);

    const glintSmall = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 8), mats.white);
    glintSmall.position.set(0.009, -0.01, 0.0195);
    eyeGroup.add(glintSmall);

    const lashThickness = gender === 'female' ? 0.0072 : 0.0056;
    const lash = makeSweptLock(
      [
        [-0.036, 0.022, 0.008],
        [0, 0.042, 0.015],
        [0.038, 0.02, 0.008],
      ],
      lashThickness,
      0.0034,
      mats.hairDark,
    );
    eyeGroup.add(lash);
    head.add(eyeGroup);

    const eyelid = new THREE.Mesh(new THREE.SphereGeometry(0.042, 18, 14), mats.skinShade);
    eyelid.name = `Eyelid_${side}`;
    eyelid.scale.set(1.06, 0.12, 0.56);
    eyelid.position.set(s * 0.065, 0.186, 0.151);
    eyelid.rotation.y = s * 0.18;
    head.add(eyelid);

    const brow = makeSweptLock(
      [
        [-0.032, -0.004, 0],
        [0, 0.007, 0.006],
        [0.032, -0.003, 0],
      ],
      gender === 'female' ? 0.0052 : 0.0068,
      0.0034,
      mats.hair,
    );
    addMorphTarget(brow.geometry, 'browRaise', (v) => {
      v.y += 0.012;
    });
    addMorphTarget(brow.geometry, 'browFurrow', (v) => {
      const innerWeight = Math.max(0, 1 - Math.abs(v.x - (s > 0 ? -0.025 : 0.025)) * 18);
      v.y -= 0.011 * innerWeight + 0.004;
    });
    brow.updateMorphTargets();
    brow.name = `Brow_${side}`;
    brow.position.set(s * 0.065, 0.207, 0.159);
    brow.rotation.y = s * 0.17;
    head.add(brow);
  }

  // Articulated lip-sync + morph blendshape mouth group (`UpperLip`, `Jaw` -> `LowerLip`, cavity, teeth, tongue)
  const mouthGroup = new THREE.Group();
  mouthGroup.name = 'MouthGroup';
  mouthGroup.position.set(0, 0.056, 0.154);

  const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), mats.mouthDark);
  cavity.scale.set(1.18, 0.72, 0.42);
  cavity.position.set(0, -0.002, -0.004);
  mouthGroup.add(cavity);

  const upperTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.009, 0.01), mats.teeth);
  upperTeeth.position.set(0, 0.005, 0.003);
  mouthGroup.add(upperTeeth);

  const upperLip = makeSweptLock(
    [
      [-0.032, 0.008, -0.006],
      [-0.014, 0.006, 0.006],
      [0, 0.005, 0.009],
      [0.014, 0.006, 0.006],
      [0.032, 0.008, -0.006],
    ],
    0.0048,
    0.0036,
    mats.lip,
  );
  addMorphTarget(upperLip.geometry, 'mouthSmile', (v) => {
    const corner = Math.min(1, Math.abs(v.x) / 0.032);
    v.y += corner * 0.009;
    v.x *= 1.12;
  });
  addMorphTarget(upperLip.geometry, 'mouthSad', (v) => {
    const corner = Math.min(1, Math.abs(v.x) / 0.032);
    v.y -= corner * 0.01;
  });
  upperLip.updateMorphTargets();
  upperLip.name = 'UpperLip';
  mouthGroup.add(upperLip);

  const jaw = new THREE.Group();
  jaw.name = 'Jaw';
  jaw.position.set(0, -0.002, 0);

  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), mats.tongue);
  tongue.scale.set(1.1, 0.45, 0.85);
  tongue.position.set(0, -0.009, 0.001);
  jaw.add(tongue);

  const lowerLip = makeSweptLock(
    [
      [-0.026, -0.006, -0.002],
      [0, -0.014, 0.008],
      [0.026, -0.006, -0.002],
    ],
    0.0048,
    0.0035,
    mats.lip,
  );
  addMorphTarget(lowerLip.geometry, 'mouthSmile', (v) => {
    const corner = Math.min(1, Math.abs(v.x) / 0.026);
    v.y += corner * 0.008;
    v.x *= 1.1;
  });
  addMorphTarget(lowerLip.geometry, 'mouthSad', (v) => {
    const corner = Math.min(1, Math.abs(v.x) / 0.026);
    v.y -= corner * 0.009;
  });
  addMorphTarget(lowerLip.geometry, 'mouthOpen', (v) => {
    v.y -= 0.018;
  });
  lowerLip.updateMorphTargets();
  lowerLip.name = 'LowerLip';
  jaw.add(lowerLip);
  mouthGroup.add(jaw);

  for (const side of ['L', 'R']) {
    const corner = new THREE.Group();
    corner.name = `MouthCorner_${side}`;
    corner.position.set(side === 'L' ? 0.031 : -0.031, 0.006, -0.002);
    mouthGroup.add(corner);
  }

  head.add(mouthGroup);
  head.add(buildHair(gender, mats));

  return head;
}

export function buildSignAiAvatarScene(gender = 'male') {
  const scene = new THREE.Scene();
  const mats = createMaterials(gender);

  const root = new THREE.Group();
  root.name = 'Root';
  scene.add(root);

  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, 0.86, 0);
  root.add(hips);

  // Pelvis / hoodie hem & legs
  const pelvisPants = new THREE.Mesh(
    new THREE.CylinderGeometry(gender === 'female' ? 0.145 : 0.155, 0.16, 0.12, 26),
    mats.pants,
  );
  pelvisPants.position.set(0, 0.0, 0);
  hips.add(pelvisPants);

  hips.add(buildLegRig('R', gender, mats));
  hips.add(buildLegRig('L', gender, mats));

  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.04, 0);
  hips.add(spine);

  const spine1 = new THREE.Group();
  spine1.name = 'Spine1';
  spine1.position.set(0, 0.06, 0);
  spine.add(spine1);

  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.12, 0);
  spine1.add(chest);

  // Cozy SignAI hoodie torso (extends smoothly down to overlap pelvis seam cleanly)
  const shoulderScale = gender === 'female' ? 0.96 : 1.08;
  const torsoProfile = [
    new THREE.Vector2(0.158, -0.17),
    new THREE.Vector2(0.16, -0.06),
    new THREE.Vector2(0.168, 0.06),
    new THREE.Vector2(0.188 * shoulderScale, 0.22),
    new THREE.Vector2(0.18 * shoulderScale, 0.34),
    new THREE.Vector2(0.095, 0.385),
    new THREE.Vector2(0.068, 0.395),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 32), mats.hoodie);
  torso.scale.set(1.06, 1.0, 0.84);
  chest.add(torso);

  // Ribbed hoodie hem band + front kangaroo pocket
  const hemBand = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.162, 0.065, 28), mats.hoodieShade);
  hemBand.scale.set(1.06, 1.0, 0.85);
  hemBand.position.set(0, -0.15, 0);
  chest.add(hemBand);

  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, 0.04), mats.hoodieShade);
  pocket.position.set(0, -0.02, 0.135);
  chest.add(pocket);

  // Relaxed hood collar resting around back & neck
  const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.036, 12, 26), mats.hoodieInner);
  hoodCollar.rotation.x = Math.PI * 0.42;
  hoodCollar.position.set(0, 0.365, -0.015);
  chest.add(hoodCollar);

  // Left & right hoodie drawstrings
  for (const s of [-1, 1]) {
    const string = makeSweptLock(
      [
        [s * 0.038, 0.345, 0.115],
        [s * 0.036, 0.255, 0.152],
        [s * 0.034, 0.175, 0.156],
      ],
      0.0046,
      0.0042,
      mats.hoodieShade,
    );
    chest.add(string);

    const aglet = new THREE.Mesh(new THREE.CapsuleGeometry(0.0052, 0.012, 4, 8), mats.accentGlow);
    aglet.position.set(s * 0.034, 0.168, 0.156);
    chest.add(aglet);
  }

  // Glowing SignAI chest emblem
  chest.add(buildSignAiChestEmblem(mats));

  // Neck + Cartoon Head
  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.385, 0);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.075, 8, 16), mats.skin);
  neckMesh.position.set(0, 0.045, 0);
  neck.add(neckMesh);

  neck.add(buildCartoonHead(gender, mats));
  chest.add(buildArmRig('R', gender, mats));
  chest.add(buildArmRig('L', gender, mats));

  const idleChestTrack = new THREE.VectorKeyframeTrack(
    'Chest.position',
    [0, 1.5, 3.0],
    [0, 0.12, 0, 0, 0.128, 0, 0, 0.12, 0],
  );
  const idleHipTrack = new THREE.VectorKeyframeTrack(
    'Hips.position',
    [0, 1.5, 3.0],
    [0, 0.86, 0, 0.006, 0.864, 0, 0, 0.86, 0],
  );
  const idleClip = new THREE.AnimationClip('Idle', 3.0, [idleChestTrack, idleHipTrack]);

  return { scene, animations: [idleClip] };
}

async function exportAvatar(gender, filename) {
  const { scene, animations } = buildSignAiAvatarScene(gender);
  const exporter = new GLTFExporter();
  const glbArrayBuffer = await exporter.parseAsync(scene, {
    binary: true,
    animations,
  });

  const outPath = resolve(repoRoot, `frontend/public/models/${filename}`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, Buffer.from(glbArrayBuffer));
  console.log(`Exported ${gender} SignAI avatar -> ${outPath} (${glbArrayBuffer.byteLength} bytes)`);
}

await exportAvatar('male', 'signai_avatar_male.glb');
await exportAvatar('female', 'signai_avatar_female.glb');
await exportAvatar('male', 'signai_avatar.glb');
z