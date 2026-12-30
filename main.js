import * as THREE from "three/webgpu";
import {
  uniform,
  Fn,
  vec2,
  vec3,
  vec4,
  float,
  texture,
  uv,
  normalWorld,
  positionWorld,
  cameraPosition,
  sin,
  cos,
  mix,
  smoothstep,
  pow,
  abs,
  max,
  min,
  length,
  dot,
  floor,
  fract,
  step,
} from "three/tsl";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Inspector } from "three/addons/inspector/Inspector.js";

let camera, scene, renderer, controls;
let lightningBall;
let clock;
let lightningTexture;  // Direct texture, not uniform

// Global uniforms
let time, lightningColor1, lightningColor2;
let lightningIntensity, distortionStrength, distortionSpeed, scrollSpeed, glowIntensity;

// Parameters
const params = {
  lightningIntensity: 4.0,
  distortionStrength: 0.15,
  distortionSpeed: 0.3,
  scrollSpeed: 0.2,
  glowIntensity: 1.2,
  rotationSpeed: 0.15,
  color1: new THREE.Color(0x00ffff),
  color2: new THREE.Color(0xffffff),
};

init();

function init() {
  // Scene
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  // Ambient light
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.2);
  scene.add(ambientLight);

  // Camera
  camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.set(0, 0, 4);
  scene.add(camera);

  // Renderer
  renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.inspector = new Inspector();
  
  // Initialize clock
  clock = new THREE.Clock();
  
  renderer.setAnimationLoop(animate);
  document.body.appendChild(renderer.domElement);

  // Create lightning texture
  const texCanvas = createLightningTexture();
  const texture3D = new THREE.CanvasTexture(texCanvas);
  texture3D.wrapS = THREE.RepeatWrapping;
  texture3D.wrapT = THREE.RepeatWrapping;

  // Global uniforms
  time = uniform(0.0);
  lightningTexture = texture3D;  // Don't wrap in uniform()
  lightningColor1 = uniform(params.color1);
  lightningColor2 = uniform(params.color2);
  lightningIntensity = uniform(params.lightningIntensity);
  distortionStrength = uniform(params.distortionStrength);
  distortionSpeed = uniform(params.distortionSpeed);
  scrollSpeed = uniform(params.scrollSpeed);
  glowIntensity = uniform(params.glowIntensity);

  // Controls
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  // Create lightning ball
  createLightningBall();

  // GUI
  setupGUI();

  // Window resize
  window.addEventListener("resize", onWindowResize);

  console.log("TSL Lightning Ball Ready");
}

/**
 * Create Lightning Texture
 */
function createLightningTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  // Black background
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);

  // Helper: Draw lightning bolt
  function drawLightningBolt(startX, startY, endY, thickness, branches = true) {
    ctx.beginPath();
    ctx.moveTo(startX, startY);

    let x = startX;
    let y = startY;

    while (y < endY) {
      const prevX = x;
      const prevY = y;

      x += (Math.random() - 0.5) * 40;
      y += Math.random() * 25 + 15;

      ctx.lineTo(x, y);

      if (branches && Math.random() > 0.7) {
        ctx.stroke();

        const branchLength = Math.random() * 80 + 40;
        const branchAngle = (Math.random() - 0.5) * Math.PI * 0.5;

        ctx.beginPath();
        ctx.moveTo(prevX, prevY);

        let bx = prevX;
        let by = prevY;
        const steps = 3 + Math.floor(Math.random() * 3);

        for (let i = 0; i < steps; i++) {
          bx += Math.cos(branchAngle) * (branchLength / steps) + (Math.random() - 0.5) * 20;
          by += Math.sin(branchAngle) * (branchLength / steps) + Math.random() * 15;
          ctx.lineTo(bx, by);
        }

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.4 + Math.random() * 0.4})`;
        ctx.lineWidth = thickness * 0.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x, y);
      }
    }

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = thickness;
    ctx.shadowBlur = 15;
    ctx.shadowColor = "#00ffff";
    ctx.stroke();
  }

  // Draw main bolts
  for (let i = 0; i < 12; i++) {
    const startX = Math.random() * size;
    const thickness = 1.5 + Math.random() * 2.5;
    drawLightningBolt(startX, 0, size, thickness, true);
  }

  // Extra thin bolts
  ctx.shadowBlur = 8;
  for (let i = 0; i < 20; i++) {
    const startX = Math.random() * size;
    drawLightningBolt(startX, Math.random() * size * 0.3, size, 1, false);
  }

  // Glow spots
  ctx.shadowBlur = 0;
  for (let i = 0; i < 30; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 3 + 1;

    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 3);
    gradient.addColorStop(0, "rgba(255, 255, 255, 0.8)");
    gradient.addColorStop(0.5, "rgba(0, 255, 255, 0.3)");
    gradient.addColorStop(1, "rgba(0, 255, 255, 0)");

    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
  }

  return canvas;
}

/**
 * Create Lightning Ball with TSL Shader
 */
function createLightningBall() {
  const sphereGeometry = new THREE.SphereGeometry(1.5, 32, 32);
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // TSL Fragment Shader
  material.colorNode = Fn(() => {
    const uvCoord = uv();
    const normal = normalWorld;
    const position = positionWorld;
    const viewDir = cameraPosition.sub(position).normalize();

    // Hash function for randomness
    const hash = Fn(([p]) => {
      const h = sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453);
      return fract(h);
    });

    // Value noise
    const valueNoise = Fn(([p]) => {
      const i = floor(p);
      const f = fract(p);
      const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));

      const a = hash(i);
      const b = hash(i.add(vec2(1.0, 0.0)));
      const c = hash(i.add(vec2(0.0, 1.0)));
      const d = hash(i.add(vec2(1.0, 1.0)));

      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    });

    // Fresnel
    const fresnel = pow(float(1.0).sub(max(dot(normal, viewDir), float(0.0))), float(3.0));

    // Use absolute position for symmetry
    const p = abs(position);

    // Multiple UV projections
    const uv1 = vec2(p.x, p.y);
    const uv2 = vec2(p.y, p.z);
    const uv3 = vec2(p.x, p.z);

    // Animated distortion
    const t = time.mul(distortionSpeed);

    const dist1 = valueNoise(vec2(p.x, p.y).mul(3.0).add(t));
    const dist2 = valueNoise(vec2(p.y, p.z).mul(3.0).add(t.mul(0.7)));
    const dist3 = valueNoise(vec2(p.x, p.z).mul(3.0).add(t.mul(0.5)));

    // Apply distortion
    const distUv1 = uv1.add(vec2(dist1, dist2).mul(distortionStrength));
    const distUv2 = uv2.add(vec2(dist2, dist3).mul(distortionStrength));
    const distUv3 = uv3.add(vec2(dist1, dist3).mul(distortionStrength));

    // Scroll animation
    const scrollUv1 = distUv1.add(vec2(0.0, time.mul(scrollSpeed)));
    const scrollUv2 = distUv2.add(vec2(0.0, time.mul(scrollSpeed).mul(0.8)));
    const scrollUv3 = distUv3.add(vec2(0.0, time.mul(scrollSpeed).mul(0.6)));

    // Sample texture
    const lightning1 = texture(lightningTexture, scrollUv1).r;
    const lightning2 = texture(lightningTexture, scrollUv2).r;
    const lightning3 = texture(lightningTexture, scrollUv3).r;

    // Combine projections
    const totalLightning = max(lightning1, max(lightning2, lightning3));

    // Extra layer
    const lightning4 = texture(lightningTexture, scrollUv1.mul(0.8).add(vec2(0.5, 0.0))).r.mul(0.6);
    const finalLightning = max(totalLightning, lightning4);

    // Flicker
    const flicker = hash(vec2(floor(time.mul(20.0)))).mul(0.3).add(0.7);
    const flickerLightning = finalLightning.mul(flicker);

    // Color mix
    const colorMix = mix(lightningColor1, lightningColor2, flickerLightning);

    // Core glow
    const coreGlow = float(1.0).sub(length(position).mul(0.5));
    const coreGlowPow = pow(coreGlow, float(2.0));

    // Final color
    let finalColor = colorMix.mul(flickerLightning).mul(lightningIntensity);
    finalColor = finalColor.add(lightningColor2.mul(fresnel).mul(glowIntensity));
    finalColor = finalColor.add(lightningColor1.mul(coreGlowPow).mul(0.3));

    // Flash
    const flash = step(float(0.98), hash(vec2(floor(time.mul(10.0)))));
    finalColor = finalColor.add(lightningColor2.mul(flash).mul(1.5));

    // Pulse
    const pulse = sin(time.mul(3.0)).mul(0.15).add(0.85);
    finalColor = finalColor.mul(pulse);

    // Opacity
    const opacity = flickerLightning.mul(0.9).add(fresnel.mul(0.3)).add(coreGlowPow.mul(0.2)).mul(0.85);

    return vec4(finalColor, opacity);
  })();

  lightningBall = new THREE.Mesh(sphereGeometry, material);
  scene.add(lightningBall);
}

/**
 * Setup GUI
 */
function setupGUI() {
  const gui = renderer.inspector.createParameters("Lightning Ball Controls");

  gui.add({ lightningIntensity: params.lightningIntensity }, "lightningIntensity", 0, 10.0, 0.1)
    .name("Lightning Power")
    .onChange((v) => {
      params.lightningIntensity = v;
      lightningIntensity.value = v;
    });

  gui.add({ distortionStrength: params.distortionStrength }, "distortionStrength", 0, 0.5, 0.01)
    .name("Distortion")
    .onChange((v) => {
      params.distortionStrength = v;
      distortionStrength.value = v;
    });

  gui.add({ distortionSpeed: params.distortionSpeed }, "distortionSpeed", 0, 1.0, 0.05)
    .name("Distort Speed")
    .onChange((v) => {
      params.distortionSpeed = v;
      distortionSpeed.value = v;
    });

  gui.add({ scrollSpeed: params.scrollSpeed }, "scrollSpeed", 0, 1.0, 0.05)
    .name("Scroll Speed")
    .onChange((v) => {
      params.scrollSpeed = v;
      scrollSpeed.value = v;
    });

  gui.add({ glowIntensity: params.glowIntensity }, "glowIntensity", 0, 5.0, 0.1)
    .name("Edge Glow")
    .onChange((v) => {
      params.glowIntensity = v;
      glowIntensity.value = v;
    });

  gui.addColor({ color1: params.color1.getHex() }, "color1")
    .name("Core Color")
    .onChange((v) => {
      params.color1.setHex(v);
      lightningColor1.value.setHex(v);
    });

  gui.addColor({ color2: params.color2.getHex() }, "color2")
    .name("Lightning Color")
    .onChange((v) => {
      params.color2.setHex(v);
      lightningColor2.value.setHex(v);
    });

  gui.add({ autoRotate: true }, "autoRotate")
    .name("Auto Rotate")
    .onChange((v) => {
      controls.autoRotate = v;
    });

  gui.add({ rotationSpeed: params.rotationSpeed }, "rotationSpeed", 0, 1.0, 0.05)
    .name("Rotation Speed")
    .onChange((v) => {
      params.rotationSpeed = v;
    });
}

/**
 * Window Resize
 */
function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

/**
 * Animation Loop
 */
function animate() {
  const elapsedTime = clock.getElapsedTime();

  // Update time uniform
  time.value = elapsedTime;

  // Rotate lightning ball
  lightningBall.rotation.y = elapsedTime * params.rotationSpeed;

  // Update controls
  controls.update();

  // Render
  renderer.render(scene, camera);
}

console.log("Initializing TSL Lightning Ball...");