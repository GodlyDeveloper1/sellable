// 3D price tag: frosted glass tag with lime edges and a red strike, inside a particle cloud.
// Grey particles = the displayed market cap; the lime core = the share that's actually sellable.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const ACC = 0xc6ff3d, RED = 0xff5a47, GREY = 0x7a8173;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function tagShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 1.75); s.lineTo(1.15, 1.05); s.lineTo(1.15, -1.75); s.lineTo(-1.15, -1.75); s.lineTo(-1.15, 1.05); s.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 1.0, 0.22, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

function cloud(n, rMin, rMax, color, size) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
    const k = Math.sqrt(1 - u * u);
    pos.set([r * k * Math.cos(t), r * u * 1.1, r * k * Math.sin(t)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false }));
}

export function mount(el, { mode = 'hero', lite = false } = {}) {
  const hero = mode === 'hero';
  const renderer = new THREE.WebGLRenderer({ antialias: !lite, alpha: true, powerPreference: lite ? 'low-power' : 'high-performance' });
  renderer.setPixelRatio(lite ? 1 : Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, hero ? 10 : 11);

  const rig = new THREE.Group();
  scene.add(rig);

  // the tag
  const geo = new THREE.ExtrudeGeometry(tagShape(), { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 6, curveSegments: 48 });
  geo.center();
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x161a12, metalness: 0.55, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.4, emissive: 0xc6ff3d, emissiveIntensity: 0.025 });
  const tag = new THREE.Mesh(geo, glass);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: ACC, transparent: true, opacity: 1 }));
  tag.add(edges);
  const strike = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 0.12), new THREE.MeshStandardMaterial({ color: RED, emissive: RED, emissiveIntensity: 0.6, roughness: 0.4 }));
  strike.rotation.z = 0.42; strike.position.set(0, -0.35, 0.22);
  tag.add(strike);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 24, 64), new THREE.MeshStandardMaterial({ color: ACC, emissive: ACC, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.25 }));
  ring.position.set(0, 0.92, 0);
  tag.add(ring);
  tag.scale.setScalar(hero ? 0.82 : 0.8);
  rig.add(tag);

  // displayed (grey shell) vs sellable (lime core)
  const shell = cloud(lite ? 900 : hero ? 3200 : 1100, 2.3, 3.7, GREY, lite ? 0.07 : 0.05);
  rig.add(shell);
  let core = cloud(60, 0.2, 1.0, ACC, 0.06);
  rig.add(core);

  // orbit line
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.006, 8, 200), new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: 0.35 }));
  orbit.rotation.x = Math.PI / 2.3;
  rig.add(orbit);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 24), new THREE.MeshBasicMaterial({ color: ACC }));
  orbit.add(bead);

  scene.add(new THREE.DirectionalLight(0xffffff, 1.4).translateX(3).translateY(4).translateZ(5));
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(el);
  resize();

  const mouse = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  let visible = true, pulse = 0;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(el);
  const clock = new THREE.Clock();
  const frame = () => {
    const t = clock.getElapsedTime();
    cur.x += (mouse.x - cur.x) * 0.05; cur.y += (mouse.y - cur.y) * 0.05;
    const s = scrollY / innerHeight;
    tag.rotation.y = Math.sin(t * 0.45) * 0.55 + cur.x * 1.1 + s * 1.6 - 0.25;
    tag.rotation.x = -cur.y * 0.6 + Math.sin(t * 0.6) * 0.08;
    tag.position.y = Math.sin(t * 0.9) * 0.12;
    shell.rotation.y = t * 0.04; shell.rotation.x = cur.y * 0.2;
    core.rotation.y = -t * 0.3;
    orbit.rotation.z = t * 0.25;
    bead.position.set(Math.cos(t * 0.8) * 2.9, Math.sin(t * 0.8) * 2.9, 0);
    pulse *= 0.94;
    shell.scale.setScalar(1 + pulse * 0.25);
    shell.material.opacity = 0.9 - pulse * 0.6;
    rig.position.x = hero && camera.aspect > 1.15 ? 1.0 : hero ? 0.5 : 0;
    renderer.render(scene, camera);
  };
  const loop = () => { requestAnimationFrame(loop); if (visible) frame(); };
  reduce ? frame() : loop();

  return {
    // show a token: core size follows the real sellable ratio (floor so it stays visible)
    set(ratio) {
      rig.remove(core); core.geometry.dispose();
      const n = Math.max(24, Math.min(900, Math.round(2600 * Math.sqrt(Math.max(0, ratio)))));
      core = cloud(n, 0.15, 0.4 + Math.min(1.2, Math.sqrt(ratio) * 3), ACC, 0.06);
      rig.add(core);
      pulse = 1;
    },
  };
}
