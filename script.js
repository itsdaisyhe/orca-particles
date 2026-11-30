import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const canvas = document.querySelector('#orca');
const status = document.querySelector('#status');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 4;
controls.maxDistance = 22;

const whale = new THREE.Group();
scene.add(whale);

const uniforms = {
  elapsed: { value: 0 },
  pixelRatio: { value: renderer.getPixelRatio() },
  wake: { value: 0 },
};

const strokeRate = 2.2;
const cadenceRate = 0.46;
const cadenceVariation = 0.82;

const vertexShader = `
  uniform float elapsed;
  uniform float pixelRatio;
  uniform float wake;
  attribute float tone;
  attribute vec3 seed;
  attribute vec3 surfaceNormal;
  varying vec3 ink;
  varying float opacity;

  float spineLift(float x, float phase) {
    return smoothstep(-0.3, 2.03, -x) * sin(phase + x * 1.05);
  }

  vec3 swimPose(vec3 p, float t) {
    const float flukeRoot = -2.03;
    const float tailHeight = -0.34;
    float station = max(p.x, flukeRoot);
    float cadence = ${cadenceRate} * t;
    float phase = ${strokeRate} * t + ${cadenceVariation} * sin(cadence);
    float strength = 0.78 + 0.22 * cos(cadence);
    float lift = 0.22 * strength;
    float slope = lift * (spineLift(station + 0.015, phase) - spineLift(station - 0.015, phase)) / 0.03;
    float pitch = atan(slope) + 0.055 * strength * cos(phase + flukeRoot * 1.05)
      * smoothstep(1.65, 2.03, -station);
    vec2 offset = p.xy - vec2(station, tailHeight);
    float c = cos(pitch);
    float s = sin(pitch);
    p.xy = vec2(station, tailHeight + lift * spineLift(station, phase))
      + vec2(c * offset.x - s * offset.y, s * offset.x + c * offset.y);
    return p;
  }

  void main() {
    float t = elapsed;
    vec3 p = position;
    opacity = 0.72 + 0.24 * sin(t * 2.2 + seed.x * 36.0);
    vec3 dark = vec3(0.22, 0.54, 0.70);
    vec3 light = vec3(0.94, 0.98, 1.0);
    vec3 normal = normalize(normalMatrix * surfaceNormal);
    float sheen = 0.55 + 0.45 * max(dot(normal, normalize(vec3(-0.3, 0.85, 0.55))), 0.0);
    ink = mix(dark * sheen, light, tone);

    if (wake > 0.5) {
      float age = fract(t * (0.26 + seed.y * 0.12) + seed.x);
      float born = t - age / (0.26 + seed.y * 0.12);
      float curl = seed.z * 6.283 + age * 5.0;
      p = swimPose(p, born);
      p.x -= age * 2.45;
      p.y += sin(curl) * age * 0.48;
      p.z += cos(curl) * age * 0.54;
      opacity = sin(age * 3.14159) * pow(1.0 - age, 1.5) * 0.64;
      ink = mix(vec3(0.30, 0.71, 0.84), vec3(0.90, 0.98, 1.0), seed.y);
      opacity *= smoothstep(0.4, 1.5, t);
    } else {
      p = swimPose(p, t);
      float ripple = sin(t * 2.8 + p.x * 6.0 + p.y * 8.0 + seed.y * 3.0);
      p += surfaceNormal * ripple * (0.012 + pow(seed.z, 9.0) * 0.085);
      float gather = 1.0 - smoothstep(0.0, 1.8, t);
      p += (seed - 0.5) * gather * 1.6;
      opacity *= mix(0.45, 1.0, 1.0 - gather);
    }

    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = pixelRatio * clamp((7.0 + seed.y * 16.0) / -viewPosition.z, 1.0, 3.8);
  }
`;

const fragmentShader = `
  varying vec3 ink;
  varying float opacity;

  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    if (radius > 1.0) discard;
    float edge = 1.0 - smoothstep(0.34, 1.0, radius);
    gl_FragColor = vec4(ink, edge * opacity);
  }
`;

function makeCloud(positions, normals, tones, seeds, isWake = false) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('surfaceNormal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('tone', new THREE.BufferAttribute(tones, 1));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));

  const cloud = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { ...uniforms, wake: { value: Number(isWake) } },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: !isWake,
    blending: isWake ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  // The shader animates points beyond the bounds of their rest positions.
  cloud.frustumCulled = false;
  whale.add(cloud);
}

function readTexture(texture) {
  const image = texture?.image;
  if (!image?.width || !image?.height) return null;

  const buffer = document.createElement('canvas');
  buffer.width = image.width;
  buffer.height = image.height;
  const ctx = buffer.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, image.width, image.height);
  texture.updateMatrix();
  return (u, v) => {
    const uv = texture.transformUv(new THREE.Vector2(u, v));
    const x = Math.min(image.width - 1, Math.floor(uv.x * image.width));
    const y = Math.min(image.height - 1, Math.floor(uv.y * image.height));
    const offset = 4 * (y * image.width + x);
    const luminance = (data[offset] * 0.21 + data[offset + 1] * 0.72 + data[offset + 2] * 0.07) / 255;
    return THREE.MathUtils.smoothstep(luminance, 0.25, 0.85);
  };
}

function collectSurface(model) {
  const triangles = [];
  const textureReaders = new Map();
  let totalArea = 0;
  model.updateMatrixWorld(true);
  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.geometry.attributes.position) return;
    const { index, attributes, groups } = mesh.geometry;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const count = index?.count ?? attributes.position.count;

    for (let offset = 0; offset + 2 < count; offset += 3) {
      const indices = [offset, offset + 1, offset + 2].map(i => index ? index.getX(i) : i);
      const vertices = indices.map(i => new THREE.Vector3()
        .fromBufferAttribute(attributes.position, i)
        .applyMatrix4(mesh.matrixWorld));
      const triangle = new THREE.Triangle(...vertices);
      const area = triangle.getArea();
      if (area <= 1e-9) continue;

      const group = groups.find(({ start, count }) => offset >= start && offset < start + count);
      const material = materials[group?.materialIndex ?? 0] ?? materials[0];
      const map = material?.map;
      if (map && !textureReaders.has(map)) textureReaders.set(map, readTexture(map));
      const sampleColor = textureReaders.get(map);
      const uv = sampleColor && attributes.uv
        ? indices.map(i => new THREE.Vector2().fromBufferAttribute(attributes.uv, i))
        : null;
      totalArea += area;
      triangles.push({
        vertices, uv, sampleColor, totalArea,
        normal: triangle.getNormal(new THREE.Vector3()),
      });
    }
  });
  return { triangles, totalArea };
}

function pickTriangle({ triangles, totalArea }) {
  const weight = Math.random() * totalArea;
  let low = 0;
  let high = triangles.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (triangles[middle].totalArea < weight) low = middle + 1;
    else high = middle;
  }
  return triangles[low];
}

function buildParticles(model) {
  const surface = collectSurface(model);
  if (!surface.triangles.length) throw new Error('FBX 中没有可采样的网格');

  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  const scale = 5.1 / (box.max.z - box.min.z);
  const count = innerWidth < 700 ? 44000 : 88000;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const tones = new Float32Array(count);
  const seeds = Float32Array.from(positions, Math.random);
  const p = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    const { vertices: [a, b, c], normal, uv, sampleColor } = pickTriangle(surface);
    const root = Math.sqrt(Math.random());
    const w0 = 1 - root;
    const w1 = root * Math.random();
    const w2 = root - w1;
    p.copy(a).multiplyScalar(w0).addScaledVector(b, w1).addScaledVector(c, w2);
    p.sub(center).multiplyScalar(scale);
    // The source FBX points along +Z, with the tail at -Z.
    positions.set([p.z, p.y + 0.24, -p.x], i * 3);
    normals.set([normal.z, normal.y, -normal.x], i * 3);

    if (uv) {
      const [a, b, c] = uv;
      tones[i] = sampleColor(a.x * w0 + b.x * w1 + c.x * w2, a.y * w0 + b.y * w1 + c.y * w2);
    } else {
      const belly = p.y < -0.61 && p.z > -0.15;
      const eyePatch = ((p.z - 1.48) / 0.34) ** 2 + ((p.y + 0.32) / 0.17) ** 2 < 1 && Math.abs(p.x) > 0.34;
      tones[i] = Number(belly || eyePatch);
    }
  }
  makeCloud(positions, normals, tones, seeds);

  const wakeCount = innerWidth < 700 ? 1000 : 2200;
  const wakePositions = new Float32Array(wakeCount * 3);
  const wakeNormals = new Float32Array(wakePositions.length);
  for (let i = 0; i < wakeCount; i++) {
    wakePositions.set([-2.28 - Math.random() * 0.27, -0.43 + Math.random() * 0.18, (Math.random() - 0.5) * 1.02], i * 3);
    wakeNormals[i * 3 + 1] = 1;
  }
  makeCloud(wakePositions, wakeNormals, new Float32Array(wakeCount), Float32Array.from(wakePositions, Math.random), true);
}

let started;
let model;
const manager = new THREE.LoadingManager();
manager.onLoad = () => {
  if (!model) return;
  try {
    buildParticles(model);
    started = performance.now();
    status.hidden = true;
  } catch (error) {
    showError(error);
  }
};

function showError(error) {
  console.error(error);
  status.textContent = '虎鲸模型加载失败，请刷新重试。';
}

new FBXLoader(manager).load('assets/killer_whale.fbx', loaded => { model = loaded; }, undefined, showError);

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
}

resize();
camera.position.set(0, 1.15, Math.max(9.4, 10.2 / camera.aspect));
camera.position.clampLength(0, controls.maxDistance);
addEventListener('resize', () => {
  resize();
  const minDistance = Math.min(controls.maxDistance, Math.max(4, 9.3 / camera.aspect));
  controls.minDistance = minDistance;
});

renderer.setAnimationLoop(now => {
  controls.update();
  if (started !== undefined) {
    const t = Math.max(0, (now - started) * 0.001);
    uniforms.elapsed.value = t;
    const cadence = Math.sin(t * cadenceRate);
    const stroke = t * strokeRate + cadenceVariation * cadence;
    const strength = 0.78 + 0.22 * Math.cos(t * cadenceRate);
    whale.position.set(cadence * 0.12, Math.sin(stroke - 0.9) * strength * 0.025, 0);
    whale.rotation.set(
      cadence * 0.03,
      -0.25 + cadence * 0.10,
      -Math.sin(stroke - 1.4) * strength * 0.018,
    );
  }
  renderer.render(scene, camera);
});
