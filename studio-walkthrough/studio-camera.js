import {
  ACESFilmicToneMapping, BoxGeometry, CanvasTexture, CatmullRomCurve3, Color,
  CylinderGeometry, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, RepeatWrapping,
  Scene, Sphere, SphereGeometry, SpotLight, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2,
  Vector3, WebGLRenderer,
} from './assets/vendor/three.module.min.js';
import { Reflector } from './assets/vendor/Reflector.js';

const asset = (name) => new URL('./assets/' + name, import.meta.url).href;
const vec = (x, y, z) => new Vector3(x, y, z);

export function createStudioCamera(canvas, chapters) {
  const compact = matchMedia('(pointer: coarse)').matches || window.innerWidth <= 700;
  const renderer = new WebGLRenderer({ canvas, antialias: !compact, alpha: false, powerPreference: 'high-performance' });
  const scene = new Scene();
  const camera = new PerspectiveCamera(53, 1, 0.08, 90);
  const loader = new TextureLoader();
  const geometry = new BoxGeometry();
  const boxGeometries = new Map();
  const spotlights = [];
  const staticBoxes = [];
  const exhibitRay = new Raycaster();
  const exhibitPointer = new Vector2();
  const positions = new CatmullRomCurve3([
    vec(-0.65, 1.64, 10.5), vec(-1.35, 1.66, -1.7), vec(-0.97, 1.67, -11.8),
    vec(-1.25, 1.64, -21.8), vec(-1.05, 1.67, -32.05), vec(-1.08, 1.64, -42.2),
    vec(-0.86, 1.67, -52.2),
  ], false, 'catmullrom', 0.5);
  const targets = new CatmullRomCurve3([
    vec(-0.8, 1.72, 1.2), vec(0.62, 1.57, -7.15), vec(1.05, 1.51, -17.3),
    vec(0.89, 1.58, -27.2), vec(0.93, 1.67, -37.5), vec(1.95, 1.68, -46.95),
    vec(0.73, 1.61, -58.2),
  ], false, 'catmullrom', 0.5);
  const portraitTargets = new CatmullRomCurve3([
    vec(0.35, 1.4, 1.2), vec(2.78, 1.26, -5.94), vec(2.62, 1.02, -15.71),
    vec(2.69, 1.2, -25.85), vec(2.45, 1.23, -36.21), vec(2.54, 1.22, -46.6),
    vec(2.14, 1.14, -56.21),
  ], false, 'catmullrom', 0.5);
  const eye = new Vector3();
  const target = new Vector3();
  const stops = [];
  const classList = document.documentElement.classList;
  let scheduled = 0;
  let disposed = false;
  let portrait = false;
  let paused = false;
  let contextAvailable = true;
  let viewWidth = 0;
  let viewHeight = 0;
  let renderScale = 0;

  scene.background = new Color(0x161d2b);
  scene.fog = new FogExp2(0x17191d, 0.018);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = !compact;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  function texture(file, color = false, repeat = false) {
    const map = loader.load(asset(file), () => {
      if (disposed) { map.dispose(); return; }
      schedule();
    });
    if (color) map.colorSpace = SRGBColorSpace;
    if (repeat) map.wrapS = map.wrapT = RepeatWrapping;
    map.anisotropy = Math.min(compact ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
    return map;
  }

  const plasterMaps = {
    map: texture('materials/plaster-diff.webp', true, true),
    normalMap: texture('materials/plaster-nor_gl.webp', false, true),
  };
  const plaster = surface('#a68a6b', { ...plasterMaps, roughness: 0.91, normalScale: new Vector2(0.62, 0.62) }, 2.7);
  const palePlaster = surface('#c8b193', { ...plasterMaps, roughness: 0.86, normalScale: new Vector2(0.36, 0.36) }, 2.1);
  const exterior = surface('#7d7a72', { ...plasterMaps, roughness: 0.9, normalScale: new Vector2(0.74, 0.74) }, 2.7);
  const floor = surface('#716761', {
    map: texture('materials/floor-diff.webp', true, true),
    normalMap: texture('materials/floor-nor_gl.webp', false, true),
    roughnessMap: compact ? null : texture('materials/floor-rough.webp', false, true),
    roughness: 0.68, normalScale: new Vector2(0.34, 0.34),
  }, 2.4);
  const bronze = surface('#514236', { roughness: 0.34, metalness: 0.52 });
  const black = surface('#282827', { roughness: 0.58, metalness: 0.23 });
  const wood = surface('#b69476', {
    map: texture('materials/walnut-diff.webp', true, true),
    normalMap: texture('materials/walnut-nor_gl.webp', false, true),
    roughness: 0.52, normalScale: new Vector2(0.4, 0.4),
  }, 2.3);
  const shade = surface('#674a31', { roughness: 0.76 });
  const paper = surface('#d7b998', { roughness: 0.97 });
  const glass = new MeshStandardMaterial({
    color: '#c1a78e', roughness: 0.19, metalness: 0.35,
    transparent: true, opacity: 0.17, side: DoubleSide, depthWrite: false,
  });
  const strip = new MeshBasicMaterial({ color: '#ffd9a2' });
  const softStrip = new MeshBasicMaterial({ color: '#947455' });

  function box(w, h, d, x, y, z, material, parent = scene) {
    const tileSize = material.userData.tileSize;
    const dimensions = [w, h, d, tileSize];
    const key = dimensions.join(':');
    if (tileSize && !boxGeometries.has(key)) boxGeometries.set(key, tiledBox(...dimensions));
    const mesh = new Mesh(tileSize ? boxGeometries.get(key) : geometry, material);
    mesh.position.set(x, y, z);
    if (!tileSize) mesh.scale.set(w, h, d);
    if (material.isMeshStandardMaterial && !material.transparent) {
      mesh.castShadow = Math.min(w, h, d) > 0.075;
      mesh.receiveShadow = true;
    }
    parent.add(mesh);
    if (parent === scene && !material.transparent) staticBoxes.push(mesh);
    return mesh;
  }

  function panel(w, h, x, y, z, material, parent = scene) {
    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function light(color, intensity, distance, x, y, z) {
    const lamp = new PointLight(color, intensity, distance, 2);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }

  function downlight(x, z, aimX, aimZ, power) {
    const lamp = new SpotLight(0xffbf84, power, 11, 0.71, 0.76, 2);
    lamp.position.set(x, 4.35, z);
    lamp.target.position.set(aimX, 0.1, aimZ);
    lamp.castShadow = !compact;
    lamp.shadow.mapSize.set(512, 512);
    lamp.shadow.camera.near = 0.35;
    lamp.shadow.normalBias = 0.032;
    lamp.shadow.bias = -0.00016;
    lamp.shadow.radius = 2.5;
    scene.add(lamp, lamp.target);
    if (!compact) spotlights.push(lamp);
    const fixture = new Mesh(new CylinderGeometry(0.11, 0.12, 0.11, 18), black);
    fixture.position.set(x, 4.39, z);
    scene.add(fixture);
    const bulb = new Mesh(new CylinderGeometry(0.059, 0.062, 0.018, 16), strip);
    bulb.position.set(x, 4.329, z);
    scene.add(bulb);
  }

  function portal(z, entry = false) {
    const opening = entry ? 5.9 : 5.2;
    const center = entry ? 0.2 : -0.42;
    const left = center - opening / 2;
    const right = center + opening / 2;
    const depth = entry ? 1.02 : 0.52;
    const wall = entry ? exterior : plaster;
    box(left + 5.4, 4.6, depth, (left - 5.4) / 2, 2.3, z, wall);
    box(5.4 - right, 4.6, depth, (5.4 + right) / 2, 2.3, z, wall);
    box(opening, 0.98, depth, center, 4.11, z, wall);
    for (const x of [left, right]) {
      box(0.09, 3.64, depth + 0.12, x, 1.82, z, bronze);
      box(0.026, 3.43, 0.024, x, 1.76, z + depth * 0.52, softStrip);
    }
    box(opening, 0.072, depth + 0.12, center, 3.61, z, bronze);
    box(opening - 0.15, 0.02, 0.04, center, 3.53, z + depth * 0.28, softStrip);
    if (entry) {
      const wing = new Group();
      wing.position.set(right - 0.07, 0, z - 0.28);
      wing.rotation.y = 2.12;
      const width = 1.55;
      box(width, 3.36, 0.025, width / 2, 1.73, 0, glass, wing);
      for (const y of [0.06, 3.4]) box(width, 0.09, 0.052, width / 2, y, 0, bronze, wing);
      for (const x of [0, width]) box(0.062, 3.43, 0.06, x, 1.73, 0, bronze, wing);
      box(0.045, 0.32, 0.084, width - 0.15, 1.32, 0.055, bronze, wing);
      scene.add(wing);
    }
  }

  function pictureFrame(w, h, x, y, z, artMaterial, angle = 0) {
    const mount = new Group();
    mount.position.set(x, y, z);
    mount.rotation.y = angle;
    scene.add(mount);
    const frame = box(w + 0.18, h + 0.18, 0.13, 0, 0, 0, bronze, mount);
    box(w + 0.052, h + 0.052, 0.14, 0, 0, 0.02, black, mount);
    panel(w, h, 0, 0, 0.095, artMaterial, mount);
    return frame;
  }

  const ambient = new HemisphereLight(0xe6ebf8, 0x897362, compact ? 1.44 : 1.17);
  const moonlight = new DirectionalLight(0x8fa8d7, 0.63);
  moonlight.position.set(0.8, 4, 13);
  scene.add(ambient, moonlight);

  // Everything shares one coordinate system. The thresholds and exhibits pass
  // the lens as it travels from the street to the workspace at the far end.
  box(8.1, 0.4, 15, 0, -0.22, 9, floor);
  const gravel = surface('#423b30', { map: plasterMaps.map, normalMap: plasterMaps.normalMap, roughness: 1 }, 1.4);
  for (const x of [-6.05, 6.05]) box(4.1, 0.38, 15, x, -0.26, 9, gravel);
  box(11, 0.32, 69, 0, -0.2, -31.5, floor);
  box(10.9, 0.3, 69, 0, 4.6, -31.5, wood);
  box(0.35, 4.6, 67, -5.4, 2.3, -30.7, plaster);
  box(0.35, 4.6, 67, 5.4, 2.3, -30.7, palePlaster);
  box(2.6, 5.08, 1.4, -6.45, 2.54, 2.2, exterior);
  box(2.6, 5.08, 1.4, 6.45, 2.54, 2.2, exterior);
  box(15.5, 0.52, 2.6, 0, 4.82, 3.2, exterior);
  portal(3.1, true);
  for (const z of [-7.8, -17.8, -27.8, -37.8, -47.8]) portal(z);
  // Offset the exhibition walls so the next display comes into view as the
  // camera rounds the end of the wall, without narrowing the walking path.
  const globeEntryZ = -30.32;
  const shopEntryZ = -40.32;
  let globeEntry;
  for (const z of [-10.32, -20.32, globeEntryZ, shopEntryZ, -50.32]) {
    const wall = box(4.72, 4.43, 0.32, 3.01, 2.21, z, plaster);
    if (z === globeEntryZ) globeEntry = wall;
    box(0.075, 4.43, 0.36, 0.62, 2.21, z, wood);
    box(4.62, 0.078, 0.037, 3.03, 0.06, z + 0.174, bronze);
  }

  const grout = surface('#49443e', { roughness: 0.98 });
  for (let i = 0; i < 38; i++) {
    const z = 11 - i * 1.92;
    box(z > 3.1 ? 8.03 : 10.65, 0.003, 0.012, 0, -0.012, z, grout);
  }
  for (const x of [-3.85, -1.92, 0, 1.92, 3.85]) box(0.012, 0.003, 72, x, -0.012, -25.8, grout);
  // A live floor reflection renders the scene a second time for each view.
  const reflection = compact ? null : polishedFloor();
  if (reflection) {
    reflection.rotation.x = -Math.PI / 2;
    reflection.position.set(0, -0.016, -27.25);
    scene.add(reflection);
  }

  for (const x of [-5.13, 5.13]) {
    box(0.06, 0.12, 65.9, x, 0.06, -30.5, bronze);
    box(0.19, 0.15, 64, x, 4.38, -30.4, wood);
    box(0.03, 0.03, 63.6, x * 0.978, 4.28, -30.5, softStrip);
  }
  for (const z of [0, -9.8, -19.8, -29.8, -39.8, -49.8, -58.2]) {
    box(0.045, 0.068, 6.15, 3.05, 4.39, z, bronze);
    light(0xffca96, 13, 10.8, 3.93, 3.56, z - 1.4);
    if (!compact) light(0xe4d7c3, 11, 8.5, -3.9, 2.72, z + 0.8);
  }
  downlight(1.4, 1.53, 3.6, 1.5, 84);
  downlight(2.93, -3.78, 2.86, -6.6, 100);
  downlight(2.84, -13.3, 2.75, -16.2, 88);
  downlight(2.91, -23.6, 2.59, -25.9, 94);
  downlight(2.23, -32.8, 2.7, -35.65, 88);
  downlight(2.21, -43.7, 2.65, -46.8, 84);
  downlight(2.21, -53.7, 3.3, -57, 73);
  light(0xffb980, 18, 9.5, 0.58, 3.02, 2.35);
  light(0xf6b77f, 15, 6.2, 4.1, 0.48, 5.15);
  light(0x648fc9, 12, 8.8, 0.5, 2.05, -59.7);
  for (const z of [-8.02, -18.02, -28.02, -38.02, -48.02]) {
    box(1.85, 3.35, 0.05, 3.57, 1.71, z, wood);
    for (let i = 0; i < 12; i++) box(0.042, 3.35, 0.07, 2.67 + i * 0.155, 1.71, z + 0.037, wood);
  }
  const foliage = surface('#70815c', { side: DoubleSide, roughness: 0.86 });
  const plantPot = surface('#75533f', { ...plasterMaps, roughness: 0.95, normalScale: new Vector2(0.45, 0.45) });
  const soil = surface('#413630', { roughness: 1 });
  for (const [x, z, scale, seed] of [[3.89, 4.42, 1.16, 230], [-4.64, 5.83, 0.95, 53],
    [-3.94, -1.32, 0.84, 102], [4.34, -53.14, 0.93, 312]]) {
    addPlant(scene, x, z, scale, seed, { foliage, pot: plantPot, bark: wood, soil });
  }

  const travelArt = new MeshStandardMaterial({
    color: '#eac9a2', map: texture('oman-gallery-print.webp', true),
    roughness: 0.72, emissive: '#6e5949', emissiveIntensity: 0.25,
  });
  pictureFrame(2.58, 2.93, 2.82, 1.94, -5.91, travelArt, -0.13);
  box(2.91, 0.4, 0.79, 2.81, 0.2, -5.98, wood);
  box(1.26, 0.84, 0.78, 3.99, 0.42, -4.98, palePlaster);
  const websitePreview = new MeshBasicMaterial({ map: texture('arabian-dreams.webp', true) });
  const travelTablet = new Group();
  travelTablet.position.set(3.99, 0.98, -5.03);
  travelTablet.rotation.x = -0.72;
  scene.add(travelTablet);
  box(1.1, 0.65, 0.066, 0, 0, 0, black, travelTablet);
  panel(1.035, 0.582, 0, 0, 0.035, websitePreview, travelTablet);

  box(3.8, 0.13, 1.52, 2.73, 0.99, -15.71, wood);
  box(2.95, 0.88, 1.02, 2.73, 0.48, -15.77, palePlaster);
  box(2.73, 0.061, 0.9, 2.73, 0.038, -15.77, bronze);
  box(3.69, 0.026, 0.038, 2.73, 0.9, -14.965, bronze);
  const financeArt = screenArt('PowerBooks', ['Cash flow', 'Outstanding', 'Inventory'], '#a3dbca', false);
  const stockArt = screenArt('Inventory', ['Products', 'Purchasing', 'Stock'], '#a3cce0', false);
  pictureFrame(1.55, 0.91, 1.79, 1.67, -15.66, financeArt, -0.12);
  pictureFrame(1.48, 0.9, 3.37, 1.66, -15.76, stockArt, -0.23);
  for (const x of [1.79, 3.37]) box(0.095, 0.33, 0.12, x, 1.17, -15.67, black);
  box(1.06, 0.022, 0.34, 2.25, 1.07, -15.16, black).rotation.y = -0.15;
  box(0.41, 0.026, 0.33, 3.73, 1.07, -15.21, paper).rotation.y = 0.21;

  box(1.52, 1.11, 1.03, 2.69, 0.62, -25.84, palePlaster);
  box(1.39, 0.06, 0.9, 2.69, 0.032, -25.84, bronze);
  box(1.58, 0.035, 1.075, 2.69, 1.185, -25.84, bronze);
  const cleanArt = screenArt('CleanFlow', ['New enquiry', 'Quote approved', 'Booking confirmed'], '#edb991', true);
  pictureFrame(1.45, 2.06, 2.69, 2.28, -25.85, cleanArt, -0.17);
  for (let i = 0; i < 3; i++) {
    const y = 1.75 + i * 0.61;
    box(0.67, 0.033, 0.025, 4.52, y, -26.42, softStrip);
    const marker = new Mesh(new SphereGeometry(0.065, 12, 8), strip);
    marker.position.set(4.21, y, -26.38);
    scene.add(marker);
  }

  const globeX = 2.59;
  const globeZ = -35.77;
  const globeY = 2.30;
  box(1.45, 1.00, 1.30, globeX, 0.48, globeZ, palePlaster);
  box(1.53, 0.055, 1.38, globeX, 0.99, globeZ, wood);
  box(1.53, 0.065, 1.38, globeX, 0.031, globeZ, bronze);
  const foot = new Mesh(new CylinderGeometry(0.36, 0.44, 0.14, 40), bronze);
  foot.position.set(globeX, 1.10, globeZ);
  foot.castShadow = true;
  scene.add(foot);
  const upright = new Mesh(new CylinderGeometry(0.085, 0.14, 0.27, 24), bronze);
  upright.position.set(globeX, 1.28, globeZ);
  scene.add(upright);
  const globeMap = texture('cv-world-map.webp', true);
  const worldGlobe = new Mesh(new SphereGeometry(0.97, 48, 32), new MeshStandardMaterial({
    map: globeMap, emissiveMap: globeMap, emissive: '#b8aa8d', emissiveIntensity: 0.27, roughness: 0.62,
  }));
  worldGlobe.position.set(globeX, globeY, globeZ);
  worldGlobe.rotation.y = -2.95;
  worldGlobe.castShadow = true;
  worldGlobe.receiveShadow = true;
  scene.add(worldGlobe);
  const globeBounds = new Sphere(worldGlobe.position, worldGlobe.geometry.parameters.radius);
  const globeHit = new Vector3();
  const meridian = new Mesh(new TorusGeometry(1.025, 0.031, 10, 64), bronze);
  meridian.position.copy(worldGlobe.position);
  meridian.rotation.set(0.19, -0.48, -0.32);
  scene.add(meridian);
  light(0xffce9e, 10.5, 5.2, 0.99, 3.07, -33.8);

  // A low display counter keeps the product proofs visible above the mobile copy.
  box(4.22, 0.24, 1.06, 2.59, 0.87, -46.27, wood);
  box(4.02, 0.75, 0.84, 2.59, 0.382, -46.32, palePlaster);
  box(4.20, 0.045, 0.043, 2.59, 0.80, -45.725, bronze);
  box(4.21, 0.062, 0.95, 2.59, 0.031, -46.27, bronze);

  const shopPrints = [
    { id: 'S1Pdl', width: 1.76, height: 1.24, x: 2.64, y: 2.24, z: -46.77, angle: -0.11 },
    { id: 'Gu5wv', width: 0.91, height: 0.91, x: 1.09, y: 2.12, z: -46.62, angle: 0.12 },
    { id: '1SxYC', width: 0.91, height: 0.91, x: 4.13, y: 2.12, z: -46.64, angle: -0.24 },
  ];
  const shopFrames = [];
  for (const { id, width, height, x, y, z, angle } of shopPrints) {
    const art = new MeshBasicMaterial({ map: texture('../shop/covers/' + id + '.webp', true) });
    shopFrames.push(pictureFrame(width, height, x, y, z, art, angle));
    box(0.11, y - height / 2 - 0.99, 0.13, x, (y - height / 2 + 0.99) / 2, z, bronze);
  }

  for (const [x, width, angle] of [[1.48, 0.53, 0.16], [2.16, 0.59, -0.09], [3.59, 0.48, -0.23]]) {
    box(width, 0.04, 0.38, x, 1.01, -45.98, paper).rotation.y = angle;
  }
  light(0xffd4a9, 11, 5.3, 2.59, 2.97, -44.45);

  box(3.79, 0.15, 1.44, 2.54, 0.96, -56.21, wood);
  for (const x of [0.95, 4.12]) box(0.13, 0.94, 0.99, x, 0.45, -56.21, bronze);
  const lampFoot = new Mesh(new CylinderGeometry(0.22, 0.23, 0.075, 22), bronze);
  lampFoot.position.set(3.5, 1.07, -56.47);
  scene.add(lampFoot);
  box(0.047, 0.61, 0.047, 3.5, 1.39, -56.47, bronze);
  const lampShade = new Mesh(new CylinderGeometry(0.12, 0.34, 0.27, 22), shade);
  lampShade.position.set(3.5, 1.78, -56.47);
  scene.add(lampShade);
  const lampGlow = new Mesh(new CylinderGeometry(0.27, 0.28, 0.022, 22), strip);
  lampGlow.position.set(3.5, 1.648, -56.47);
  scene.add(lampGlow);
  light(0xffbb7a, 12, 4.3, 3.5, 1.57, -56.45);
  box(0.52, 0.038, 0.37, 2.75, 1.057, -55.94, paper).rotation.y = -0.13;
  box(0.49, 0.013, 0.33, 2.71, 1.085, -55.90, shade).rotation.y = 0.09;
  for (let i = 0; i < 4; i++) {
    const y = 0.32 + i * 0.62;
    box(2.94, 0.065, 0.41, -2.59, y, -59.93, wood);
    for (let j = 0; j < 9; j++) {
      const height = 0.18 + ((i * 7 + j * 13) % 17) * 0.012;
      const book = box(0.07 + (j % 3) * 0.021, height, 0.23, -3.7 + j * 0.14, y + 0.035 + height / 2, -59.91, j % 3 ? shade : paper);
      book.rotation.z = j === 7 ? 0.13 : 0;
    }
  }
  box(0.93, 0.12, 0.99, 2.22, 0.53, -54.98, shade);
  box(0.92, 0.61, 0.16, 2.22, 0.78, -54.53, shade);
  for (const x of [1.83, 2.61]) for (const z of [-55.40, -54.58]) box(0.065, 0.53, 0.065, x, 0.265, z, bronze);

  const skyline = new MeshBasicMaterial({ color: 0x33485f, fog: false });
  panel(8.15, 3.79, 0.5, 2.05, -60.57, skyline);
  for (const x of [-3.62, -0.9, 1.82, 4.54]) box(0.1, 4.02, 0.16, x, 1.99, -60.38, bronze);
  for (const y of [0.18, 3.96]) box(8.32, 0.13, 0.2, 0.47, y, -60.38, bronze);
  loader.load(asset('scene-4.webp'), (map) => {
    if (disposed) { map.dispose(); return; }
    // Sample the exterior visible through the concept image's right window.
    map.colorSpace = SRGBColorSpace;
    map.repeat.set(0.24, 0.34);
    map.offset.set(0.75, 0.52);
    skyline.color.set(0xb4c1d1);
    skyline.map = map;
    skyline.needsUpdate = true;
    schedule();
  });

  batchBoxes(scene, staticBoxes, globeEntry);
  staticBoxes.length = 0;

  function draw() {
    scheduled = 0;
    if (disposed || paused || !contextAvailable || document.hidden) return;

    const y = window.scrollY;
    let index = 0;
    while (index < stops.length - 2 && y >= stops[index + 1]) index++;
    const segmentStart = stops[index];
    const distance = Math.max(1, stops[index + 1] - segmentStart);
    const fraction = Math.max(0, Math.min(1, (y - segmentStart) / distance));
    const t = (index + fraction) / (stops.length - 1);
    positions.getPoint(t, eye);
    (portrait ? portraitTargets : targets).getPoint(t, target);
    camera.position.copy(eye);
    camera.lookAt(target);
    renderer.render(scene, camera);
  }

  function schedule() {
    if (!disposed && !paused && contextAvailable && !document.hidden && !scheduled) {
      scheduled = requestAnimationFrame(draw);
    }
  }

  function resize() {
    stops.splice(0, stops.length, ...Array.from(chapters, (chapter) => chapter.offsetTop));
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const pixelBudget = compact ? 380_000 : 1_500_000;
    const scale = Math.min(window.devicePixelRatio || 1, compact ? 1.1 : 1.5, Math.sqrt(pixelBudget / (width * height)));
    if (width !== viewWidth || height !== viewHeight || scale !== renderScale) {
      viewWidth = width;
      viewHeight = height;
      renderScale = scale;
      portrait = width < height * 0.95;
      camera.fov = portrait ? 63 : 53;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setDrawingBufferSize(width, height, scale);
    }
    schedule();
  }

  function fallback() {
    classList.remove('has-camera');
  }

  function contextLost(event) {
    event.preventDefault();
    contextAvailable = false;
    fallback();
  }

  function restored() {
    if (!disposed) {
      contextAvailable = true;
      viewWidth = 0;
      renderer.shadowMap.needsUpdate = true;
      resize();
      classList.add('has-camera');
    }
  }

  canvas.addEventListener('webglcontextlost', contextLost);
  canvas.addEventListener('webglcontextrestored', restored);
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', schedule);
  const layout = new ResizeObserver(resize);
  layout.observe(chapters[0].parentElement);
  resize();
  cancelAnimationFrame(scheduled);
  renderer.shadowMap.needsUpdate = true;
  draw();
  classList.add('has-camera');

  function pointExhibitRay(x, y) {
    if (disposed || !classList.contains('has-camera')) return false;

    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    exhibitPointer.set(2 * (x - bounds.left) / bounds.width - 1, 1 - 2 * (y - bounds.top) / bounds.height);
    exhibitRay.setFromCamera(exhibitPointer, camera);
    return true;
  }

  function hitsCareerGlobe(x, y) {
    if (!pointExhibitRay(x, y) || !exhibitRay.ray.intersectSphere(globeBounds, globeHit)) return false;

    // The gallery wall can hide the exhibit as the camera approaches it.
    if (camera.position.z > globeEntryZ) {
      const [wallHit] = exhibitRay.intersectObject(globeEntry, false);
      if (wallHit && wallHit.distance < camera.position.distanceTo(globeHit)) return false;
    }
    return true;
  }

  function hitsShopDisplay(x, y) {
    // The entry wall hides the display until the camera has entered the shop.
    if (camera.position.z > shopEntryZ || !pointExhibitRay(x, y)) return false;
    return exhibitRay.intersectObjects(shopFrames, false).some((hit) => hit.distance >= camera.near);
  }

  function setPaused(value) {
    paused = value;
    if (paused) {
      cancelAnimationFrame(scheduled);
      scheduled = 0;
    } else {
      schedule();
    }
  }

  return { hitsCareerGlobe, hitsShopDisplay, setPaused, dispose() {
    disposed = true;
    fallback();
    cancelAnimationFrame(scheduled);
    layout.disconnect();
    removeEventListener('scroll', schedule);
    removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', schedule);
    canvas.removeEventListener('webglcontextlost', contextLost);
    canvas.removeEventListener('webglcontextrestored', restored);
    const resources = new Set([geometry]);
    scene.traverse((object) => {
      if (!object.isMesh) return;
      resources.add(object.geometry);
      if (object.isReflector) return;
      resources.add(object.material);
      if (object.material.map) resources.add(object.material.map);
      if (object.material.emissiveMap) resources.add(object.material.emissiveMap);
      if (object.material.normalMap) resources.add(object.material.normalMap);
      if (object.material.roughnessMap) resources.add(object.material.roughnessMap);
      if (object.isInstancedMesh) object.dispose();
    });
    reflection?.dispose();
    for (const lamp of spotlights) lamp.shadow.dispose();
    for (const resource of resources) resource.dispose();
    renderer.dispose();
  } };
}

function batchBoxes(scene, boxes, hitTestWall) {
  const groups = new Map();
  for (const mesh of boxes) {
    if (mesh === hitTestWall) continue;
    // Keep exhibits in separate batches so the renderer can still cull rooms.
    const room = Math.floor((mesh.position.z + 7.8) / 10);
    const key = [room, mesh.geometry.id, mesh.material.id, mesh.castShadow, mesh.receiveShadow].join(':');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const first = group[0];
    const batch = new InstancedMesh(first.geometry, first.material, group.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    group.forEach((mesh, index) => {
      mesh.updateMatrix();
      batch.setMatrixAt(index, mesh.matrix);
      scene.remove(mesh);
    });
    batch.computeBoundingSphere();
    scene.add(batch);
  }
}

function surface(color, options, tileSize) {
  const material = new MeshStandardMaterial({ color, ...options });
  material.userData.tileSize = tileSize;
  return material;
}

function tiledBox(width, height, depth, metersPerTile) {
  const geometry = new BoxGeometry(width, height, depth);
  const { normal, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const side = Math.abs(normal.getX(i)) > 0.5;
    const horizontal = Math.abs(normal.getY(i)) > 0.5;
    uv.setXY(i, uv.getX(i) * (side ? depth : width) / metersPerTile,
      uv.getY(i) * (horizontal ? depth : height) / metersPerTile);
  }
  return geometry;
}

function polishedFloor() {
  const shader = {
    ...Reflector.ReflectorShader,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      varying vec4 vUv;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 uv = vUv.xy / vUv.w;
        vec2 blur = vec2(0.005, 0.008);
        vec3 reflected = texture2D(tDiffuse, uv).rgb * 0.32;
        reflected += texture2D(tDiffuse, uv + vec2(blur.x, 0.)).rgb * 0.17;
        reflected += texture2D(tDiffuse, uv - vec2(blur.x, 0.)).rgb * 0.17;
        reflected += texture2D(tDiffuse, uv + vec2(0., blur.y)).rgb * 0.17;
        reflected += texture2D(tDiffuse, uv - vec2(0., blur.y)).rgb * 0.17;
        float luminance = dot(reflected, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor = vec4(reflected, mix(0.04, 0.32, smoothstep(0.02, 0.52, luminance)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const floor = new Reflector(new PlaneGeometry(10.67, 75), {
    textureWidth: 256, textureHeight: 256, multisample: 0, clipBias: 0.002, shader,
  });
  floor.material.transparent = true;
  floor.material.depthWrite = false;
  return floor;
}

function addPlant(scene, x, z, scale, seed, materials) {
  const plant = new Group();
  plant.position.set(x, -0.02, z);
  plant.scale.setScalar(scale);
  scene.add(plant);
  function random() {
    seed = seed * 48271 % 2147483647;
    return seed / 2147483647;
  }
  function cylinder(top, bottom, height, sides, y, material) {
    const mesh = new Mesh(new CylinderGeometry(top, bottom, height, sides), material);
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    plant.add(mesh);
    return mesh;
  }
  cylinder(0.36, 0.24, 0.47, 22, 0.235, materials.pot);
  cylinder(0.379, 0.357, 0.065, 22, 0.451, materials.pot);
  cylinder(0.336, 0.334, 0.022, 22, 0.481, materials.soil);

  const up = vec(0, 1, 0);
  const direction = new Vector3();
  function branch(start, end, thickness) {
    const length = direction.subVectors(end, start).length();
    const stem = cylinder(thickness * 0.35, thickness, length, 6, 0, materials.bark);
    stem.position.copy(start).lerp(end, 0.5);
    stem.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  const leafGeometry = new SphereGeometry(1, 6, 3);
  const leaves = new InstancedMesh(leafGeometry, materials.foliage, 288);
  const leaf = new Object3D();
  const tint = new Color();
  const base = vec(0, 0.48, 0);
  const crown = vec(0.095, 1.76, -0.042);
  branch(base, crown, 0.051);
  let index = 0;
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.4;
    const spread = 0.26 + random() * 0.39;
    const start = base.clone().lerp(crown, 0.38 + random() * 0.56);
    const end = vec(Math.cos(angle) * spread, 1.48 + random() * 0.87, Math.sin(angle) * spread);
    branch(start, end, 0.018);
    for (let j = 0; j < 24; j++) {
      leaf.position.copy(start).lerp(end, 0.58 + random() * 0.55);
      leaf.position.x += (random() - 0.5) * 0.39;
      leaf.position.y += (random() - 0.5) * 0.39;
      leaf.position.z += (random() - 0.5) * 0.39;
      leaf.rotation.set(random() * 1.7, random() * 6.28, random() * 1.9);
      leaf.scale.set(0.057 + random() * 0.055, 0.009, 0.019 + random() * 0.025);
      leaf.updateMatrix();
      leaves.setMatrixAt(index, leaf.matrix);
      leaves.setColorAt(index++, tint.setHSL(0.18 + random() * 0.12, 0.28, 0.38 + random() * 0.27));
    }
  }
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  plant.add(leaves);
}

function screenArt(title, labels, accent, vertical) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = vertical ? 540 : 900;
  const h = canvas.height = vertical ? 760 : 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#142326';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = accent;
  ctx.fillRect(32, 35, 8, 36);
  ctx.fillStyle = '#faf2df';
  ctx.font = 'bold 42px system-ui';
  ctx.fillText(title, 57, 70);
  ctx.font = '23px system-ui';

  labels.forEach((label, index) => {
    const x = vertical ? 32 : 32 + index * 281;
    const y = vertical ? 120 + index * 186 : 119;
    const width = vertical ? w - 64 : 270;
    ctx.fillStyle = '#263e3e';
    ctx.fillRect(x, y, width, vertical ? 158 : 105);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x + 26, y + 26, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#edf1e6';
    ctx.fillText(label, x + 44, y + 34);
    ctx.fillStyle = '#678783';
    ctx.fillRect(x + 25, y + 56, width * 0.57, 5);
    ctx.fillRect(x + 25, y + 73, width * 0.36, 5);
  });

  if (!vertical) {
    ctx.fillStyle = '#213436';
    ctx.fillRect(32, 254, w - 64, 226);
    ctx.fillStyle = accent;
    for (let i = 0; i < 16; i++) {
      const height = 34 + i * 5 + 22 * Math.sin(i * 0.96);
      ctx.fillRect(64 + i * 48, 449 - height, 23, height);
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map });
}
