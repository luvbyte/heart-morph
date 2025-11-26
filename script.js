import * as THREE from "three";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

// Config
const QUALITY = 1.0;
const PARTICLE_COUNT = Math.floor(8000 * QUALITY);
let TEXT_TO_DISPLAY = ["You", "Are", "Beautiful"]; // ← words shown one by one
const IDLE_DURATION = 0.001;

const params = new URLSearchParams(window.location.search);
// name parameter
const name = params.get("name");
if (name) {
  TEXT_TO_DISPLAY = [name, ...TEXT_TO_DISPLAY];
}

const STATE = {
  SCATTER_IDLE: 0,
  SCATTER_TO_HEART: 1,
  HEART_IDLE: 2,
  HEART_TO_TEXT: 3,
  TEXT_IDLE: 4,
  TEXT_TO_TEXT: 5,
  TEXT_TO_HEART: 6,
  HEART_ZOOM: 7,
  FINAL_MESSAGE: 8,
  DONE: 9
};
let animationState = STATE.SCATTER_IDLE;
let animationProgress = 0;
let lastStateChangeTime = 0;

// Scene
const scene = new THREE.Scene();
const clock = new THREE.Clock();

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.z = 50;
const initialCameraZ = camera.position.z;

const canvas = document.querySelector("#bg-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

// Particles
let particles, geometry;
const scatterPositions = new Float32Array(PARTICLE_COUNT * 3);
const heartPositions = new Float32Array(PARTICLE_COUNT * 3);
let textPositionsList = []; // array of Float32Array for each word
let currentWordIndex = 0;

function createScatterPositions() {
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    scatterPositions[i3] = (Math.random() - 0.5) * 100;
    scatterPositions[i3 + 1] = (Math.random() - 0.5) * 100;
    scatterPositions[i3 + 2] = (Math.random() - 0.5) * 100;
  }
}

function createHeartPositions() {
  const scale = 1.1;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const t = Math.random() * Math.PI * 2;
    const r = Math.random();
    const x = r * scale * 16 * Math.pow(Math.sin(t), 3);
    const y =
      r *
      scale *
      (13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t));
    const z = (Math.random() - 0.5) * 5;
    heartPositions[i3] = x;
    heartPositions[i3 + 1] = y;
    heartPositions[i3 + 2] = z;
  }
}

function createTextPositionsForAll(onComplete) {
  const loader = new FontLoader();
  // const fontUrl = "https://unpkg.com/three@0.160.0/examples/fonts/helvetiker_regular.typeface.json";
  const fontUrl =
    "https://unpkg.com/three@0.160.0/examples/fonts/optimer_regular.typeface.json";
  //"https://unpkg.com/three@0.160.0/examples/fonts/helvetiker_regular.typeface.json";

  loader.load(fontUrl, font => {
    TEXT_TO_DISPLAY.forEach(word => {
      let textSize = Math.max(8, Math.min(20, window.innerWidth * 0.03));

      // build base geometry
      let textGeometry = new TextGeometry(word, {
        font,
        size: textSize,
        height: 3,
        curveSegments: 12,
        bevelEnabled: false
      });
      textGeometry.computeBoundingBox();

      // measure raw width
      const width =
        textGeometry.boundingBox.max.x - textGeometry.boundingBox.min.x;

      const frustumHeight =
        2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
      const frustumWidth = frustumHeight * camera.aspect;
      const maxWorldWidth = frustumWidth * 0.8; // 80% of screen width

      // shrink if needed
      if (width > maxWorldWidth) {
        const scaleFactor = maxWorldWidth / width;
        textSize *= scaleFactor;
      }

      // rebuild geometry at corrected size
      textGeometry = new TextGeometry(word, {
        font,
        size: textSize,
        height: 3,
        curveSegments: 12,
        bevelEnabled: false
      });
      textGeometry.center();

      const mesh = new THREE.Mesh(textGeometry);
      const sampler = new MeshSurfaceSampler(mesh).build();

      const positions = new Float32Array(PARTICLE_COUNT * 3);
      const pos = new THREE.Vector3();
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        sampler.sample(pos);
        positions[i3] = pos.x;
        positions[i3 + 1] = pos.y;
        positions[i3 + 2] = pos.z;
      }
      textPositionsList.push(positions);
    });

    onComplete();
  });
}
// Init
function init() {
  createScatterPositions();
  createHeartPositions();

  createTextPositionsForAll(() => {
    geometry = new THREE.BufferGeometry();
    // fresh copy (avoid shared reference)
    const startPositions = new Float32Array(scatterPositions);
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(startPositions, 3)
    );

    const material = new THREE.PointsMaterial({
      color: 0xff69b4,
      size: 0.25,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.85
    });

    particles = new THREE.Points(geometry, material);
    scene.add(particles);

    lastStateChangeTime = clock.getElapsedTime();
    animate();
  });
}

function animate() {
  requestAnimationFrame(animate);
  if (!particles) return;

  const elapsed = clock.getElapsedTime();
  const timeInState = elapsed - lastStateChangeTime;
  const eased = 1 - Math.pow(1 - animationProgress, 4);

  let start, end;

  switch (animationState) {
    case STATE.SCATTER_IDLE:
      // move immediately on load
      particles.rotation.y += 0.002;
      particles.rotation.x += 0.001;
      if (timeInState > IDLE_DURATION) {
        animationState = STATE.SCATTER_TO_HEART;
        animationProgress = 0;
        lastStateChangeTime = elapsed;
        particles.rotation.set(0, 0, 0);
      }
      break;

    case STATE.SCATTER_TO_HEART:
      animationProgress = Math.min(timeInState / 4, 1);
      start = scatterPositions;
      end = heartPositions;
      const arr0 = geometry.attributes.position.array;
      for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
        arr0[i] = start[i] + (end[i] - start[i]) * eased;
      }
      geometry.attributes.position.needsUpdate = true;
      if (animationProgress >= 1) {
        animationState = STATE.HEART_IDLE;
        animationProgress = 0;
        lastStateChangeTime = elapsed;
      }
      break;

    case STATE.HEART_IDLE:
      particles.rotation.y += 0.002;
      if (timeInState > IDLE_DURATION) {
        animationState = STATE.HEART_TO_TEXT;
        animationProgress = 0;
        lastStateChangeTime = elapsed;
        particles.rotation.set(0, 0, 0);
      }
      break;

    case STATE.HEART_TO_TEXT:
      animationProgress = Math.min(timeInState / 4, 1);
      start = heartPositions;
      end = textPositionsList[currentWordIndex];
      const arr1 = geometry.attributes.position.array;
      for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
        arr1[i] = start[i] + (end[i] - start[i]) * eased;
      }
      geometry.attributes.position.needsUpdate = true;
      if (animationProgress >= 1) {
        animationState = STATE.TEXT_IDLE;
        animationProgress = 0;
        lastStateChangeTime = elapsed;
      }
      break;

    case STATE.TEXT_IDLE:
      particles.rotation.y += 0.002;
      if (timeInState > IDLE_DURATION) {
        if (currentWordIndex < textPositionsList.length - 1) {
          // word -> word 
          animationState = STATE.TEXT_TO_TEXT;
        } else {
          // last word: go to heart, then zoom
          animationState = STATE.TEXT_TO_HEART;
        }
        animationProgress = 0;
        lastStateChangeTime = elapsed;
        particles.rotation.set(0, 0, 0);
      }
      break;

    case STATE.TEXT_TO_TEXT:
      animationProgress = Math.min(timeInState / 4, 1);
      start = textPositionsList[currentWordIndex];
      end = textPositionsList[currentWordIndex + 1];
      const arr2 = geometry.attributes.position.array;
      for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
        arr2[i] = start[i] + (end[i] - start[i]) * eased;
      }
      geometry.attributes.position.needsUpdate = true;
      if (animationProgress >= 1) {
        currentWordIndex++;
        animationState = STATE.TEXT_IDLE;
        animationProgress = 0;
        lastStateChangeTime = elapsed;
      }
      break;

    case STATE.TEXT_TO_HEART:
      animationProgress = Math.min(timeInState / 4, 1);
      start = textPositionsList[currentWordIndex];
      end = heartPositions;
      const arr3 = geometry.attributes.position.array;
      for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
        arr3[i] = start[i] + (end[i] - start[i]) * eased;
      }
      geometry.attributes.position.needsUpdate = true;
      if (animationProgress >= 1) {
        animationState = STATE.HEART_ZOOM; // now zoom into heart
        animationProgress = 0;
        lastStateChangeTime = elapsed;
      }
      break;

    case STATE.HEART_ZOOM:
      animationProgress = Math.min(timeInState / 3, 1);
      camera.position.z = initialCameraZ - (initialCameraZ - 15) * eased; // zoom in
      particles.material.opacity = 1 - animationProgress; // fade out while zooming
      if (animationProgress >= 1) {
        animationState = STATE.FINAL_MESSAGE;
        lastStateChangeTime = elapsed;
      }
      break;

    case STATE.FINAL_MESSAGE:
      document.getElementById("final-text").classList.add("visible");
      animationState = STATE.DONE;
      break;

    case STATE.DONE:
      break;
  }

  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

init();
