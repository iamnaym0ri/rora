// Adapted from the React Bits Galaxy source supplied in docs/parking2.md.
// Copyright (c) 2026 David Haz. License: public/licenses/react-bits.txt.
import { Renderer, Program, Mesh, Color, Triangle } from "ogl";
import { useEffect, useRef } from "react";
import useReducedMotion from "./useReducedMotion.js";
import "./Galaxy.css";

const vertexShader = `
attribute vec2 uv;
attribute vec2 position;

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 0, 1);
}
`;

const fragmentShader = `
precision highp float;

uniform float uTime;
uniform vec3 uResolution;
uniform vec2 uFocal;
uniform vec2 uRotation;
uniform float uStarSpeed;
uniform float uDensity;
uniform vec3 uColorStart;
uniform vec3 uColorEnd;
uniform float uSpeed;
uniform vec2 uMouse;
uniform float uGlowIntensity;
uniform float uSaturation;
uniform bool uMouseRepulsion;
uniform float uTwinkleIntensity;
uniform float uRotationSpeed;
uniform float uRepulsionStrength;
uniform float uMouseActiveFactor;
uniform float uAutoCenterRepulsion;
uniform bool uTransparent;
uniform float uLightMode;

varying vec2 vUv;

#define NUM_LAYER 4.0
#define MAT45 mat2(0.7071, -0.7071, 0.7071, 0.7071)
#define PERIOD 3.0

float Hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float tri(float x) {
  return abs(fract(x) * 2.0 - 1.0);
}

float tris(float x) {
  float t = fract(x);
  return 1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0));
}

float trisn(float x) {
  float t = fract(x);
  return 2.0 * (1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0))) - 1.0;
}

float Star(vec2 uv, float flare) {
  float d = length(uv);
  float m = (0.05 * uGlowIntensity) / max(d, 0.001);
  float rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * flare * uGlowIntensity;
  uv *= MAT45;
  rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * 0.3 * flare * uGlowIntensity;
  m *= (1.0 - smoothstep(0.12, 0.6, d));
  return m;
}

vec3 StarLayer(vec2 uv) {
  vec3 col = vec3(0.0);

  vec2 gv = fract(uv) - 0.5;
  vec2 id = floor(uv);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 si = id + vec2(float(x), float(y));
      float seed = Hash21(si);
      float size = fract(seed * 345.32);
      float glossLocal = tri(uStarSpeed / (PERIOD * seed + 1.0));
      float flareSize = smoothstep(0.9, 1.0, size) * glossLocal;

      // Rora's pink-to-purple star gradient, with soft pale highlights.
      vec3 base = mix(uColorStart, uColorEnd, seed);
      base = mix(vec3(0.88), base, uSaturation);

      vec2 pad = vec2(tris(seed * 34.0 + uTime * uSpeed / 10.0), tris(seed * 38.0 + uTime * uSpeed / 30.0)) - 0.5;

      float star = Star(gv - offset - pad, flareSize);
      vec3 color = base;

      float twinkle = trisn(uTime * uSpeed + seed * 6.2831) * 0.5 + 1.0;
      twinkle = mix(1.0, twinkle, uTwinkleIntensity);
      star *= twinkle;

      col += star * size * color;
    }
  }

  return col;
}

void main() {
  vec2 focalPx = uFocal * uResolution.xy;
  vec2 uv = (vUv * uResolution.xy - focalPx) / uResolution.y;

  vec2 mouseNorm = uMouse - vec2(0.5);

  if (uAutoCenterRepulsion > 0.0) {
    vec2 centerUV = vec2(0.0, 0.0);
    float centerDist = length(uv - centerUV);
    vec2 repulsion = ((uv - centerUV) / max(centerDist, 0.001)) * (uAutoCenterRepulsion / (centerDist + 0.1));
    uv += repulsion * 0.05;
  } else if (uMouseRepulsion) {
    vec2 mousePosUV = (uMouse * uResolution.xy - focalPx) / uResolution.y;
    float mouseDist = length(uv - mousePosUV);
    vec2 repulsion = ((uv - mousePosUV) / max(mouseDist, 0.001)) * (uRepulsionStrength / (mouseDist + 0.1));
    uv += repulsion * 0.05 * uMouseActiveFactor;
  } else {
    vec2 mouseOffset = mouseNorm * 0.1 * uMouseActiveFactor;
    uv += mouseOffset;
  }

  float autoRotAngle = uTime * uRotationSpeed;
  mat2 autoRot = mat2(cos(autoRotAngle), -sin(autoRotAngle), sin(autoRotAngle), cos(autoRotAngle));
  uv = autoRot * uv;

  uv = mat2(uRotation.x, -uRotation.y, uRotation.y, uRotation.x) * uv;

  vec3 col = vec3(0.0);

  for (float i = 0.0; i < 1.0; i += 1.0 / NUM_LAYER) {
    float depth = fract(i + uStarSpeed * uSpeed);
    float scale = mix(20.0 * uDensity, 0.5 * uDensity, depth);
    float fade = depth * (1.0 - smoothstep(0.9, 1.0, depth));
    col += StarLayer(uv * scale + i * 453.32) * fade;
  }

  // Keep space between the stars black without dimming their bright centers.
  float starEnergy = max(max(col.r, col.g), col.b);
  col *= smoothstep(0.015, 0.09, starEnergy);

  if (uLightMode > 0.5) {
    float energy = max(max(col.r, col.g), col.b);
    float coverage = clamp(smoothstep(0.0, 0.42, energy) * 0.92, 0.0, 0.92);
    vec3 ink = clamp(col * 0.48, 0.0, 0.82);
    gl_FragColor = vec4(mix(vec3(1.0), ink, coverage), 1.0);
  } else if (uTransparent) {
    float alpha = length(col);
    alpha = smoothstep(0.0, 0.3, alpha);
    alpha = min(alpha, 1.0);
    gl_FragColor = vec4(col, alpha);
  } else {
    gl_FragColor = vec4(col, 1.0);
  }
}
`;

export default function Galaxy({
  density = 1.3,
  glowIntensity = 0.2,
  saturation = 0.8,
  starSpeed = 0.12,
  speed = 0.4,
  twinkleIntensity = 0.26,
  rotationSpeed = 0.015,
  mouseInteraction = true,
  mouseRepulsion = true,
  repulsionStrength = 0.55,
}) {
  const containerRef = useRef(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Probe before constructing OGL so a missing GPU cannot break sign-in.
    const canvas = document.createElement("canvas");
    const contextOptions = { alpha: false, antialias: false, depth: false, powerPreference: "low-power" };
    const context = canvas.getContext("webgl", contextOptions);
    if (!context) return;
    const renderer = new Renderer({ canvas, webgl: 1, dpr: 1, ...contextOptions });
    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 1);

    const geometry = new Triangle(gl);
    const program = new Program(gl, {
      vertex: vertexShader,
      fragment: fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new Float32Array([1, 1, 1]) },
        uFocal: { value: new Float32Array([0.5, 0.5]) },
        uRotation: { value: new Float32Array([1, 0]) },
        uStarSpeed: { value: 0.12 },
        uDensity: { value: density },
        uColorStart: { value: new Color("#d41988") },
        uColorEnd: { value: new Color("#663b78") },
        uSpeed: { value: speed },
        uMouse: { value: new Float32Array([0.5, 0.5]) },
        uGlowIntensity: { value: glowIntensity },
        uSaturation: { value: saturation },
        uMouseRepulsion: { value: mouseRepulsion },
        uTwinkleIntensity: { value: twinkleIntensity },
        uRotationSpeed: { value: rotationSpeed },
        uRepulsionStrength: { value: repulsionStrength },
        uMouseActiveFactor: { value: 0 },
        uAutoCenterRepulsion: { value: 0 },
        uTransparent: { value: false },
        uLightMode: { value: 0 },
      },
    });
    const mesh = new Mesh(gl, { geometry, program });
    const targetMouse = { x: 0.5, y: 0.5, active: 0 };
    let frameId = 0;
    let lastFrame = 0;
    let elapsed = 0;
    let contextLost = false;

    function renderFrame() {
      if (!contextLost) renderer.render({ scene: mesh });
    }

    function resize() {
      // Bound shader work on ultrawide/high-DPI displays; stars remain soft.
      const scale = Math.min(1, 1600 / Math.max(container.clientWidth, container.clientHeight));
      renderer.setSize(Math.max(1, Math.round(container.clientWidth * scale)), Math.max(1, Math.round(container.clientHeight * scale)));
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      program.uniforms.uResolution.value.set([canvas.width, canvas.height, canvas.width / canvas.height]);
      renderFrame();
    }

    function update(time) {
      if (document.hidden || contextLost) return;
      frameId = requestAnimationFrame(update);
      if (time - lastFrame < 1000 / 30) return;
      elapsed += lastFrame ? Math.min(time - lastFrame, 100) / 1000 : 0;
      lastFrame = time;
      program.uniforms.uTime.value = elapsed;
      program.uniforms.uStarSpeed.value = 0.12 + elapsed * starSpeed / 10;
      const mouse = program.uniforms.uMouse.value;
      mouse[0] += (targetMouse.x - mouse[0]) * 0.08;
      mouse[1] += (targetMouse.y - mouse[1]) * 0.08;
      program.uniforms.uMouseActiveFactor.value += (targetMouse.active - program.uniforms.uMouseActiveFactor.value) * 0.08;
      renderFrame();
    }

    function updateInteraction(clientX, clientY) {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetMouse.x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      targetMouse.y = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      targetMouse.active = 1;
    }

    function handlePointerMove(event) {
      if (event.pointerType !== "touch") updateInteraction(event.clientX, event.clientY);
    }

    function handleTouchMove(event) {
      // Passive touch events continue during native panning, after pointercancel.
      if (event.touches.length === 1) updateInteraction(event.touches[0].clientX, event.touches[0].clientY);
      else handlePointerLeave();
    }

    function handlePointerLeave() {
      targetMouse.active = 0;
    }

    function handleVisibility() {
      cancelAnimationFrame(frameId);
      lastFrame = 0;
      if (!document.hidden && !reducedMotion && !contextLost) frameId = requestAnimationFrame(update);
    }

    function handleContextLost() {
      contextLost = true;
      cancelAnimationFrame(frameId);
      canvas.style.visibility = "hidden";
    }

    container.appendChild(canvas);
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    canvas.addEventListener("webglcontextlost", handleContextLost);
    document.addEventListener("visibilitychange", handleVisibility);
    if (!reducedMotion) {
      handleVisibility();
      if (mouseInteraction) {
        // Listen behind the entire page without intercepting the form or links.
        window.addEventListener("pointermove", handlePointerMove, { passive: true });
        window.addEventListener("touchstart", handleTouchMove, { passive: true });
        window.addEventListener("touchmove", handleTouchMove, { passive: true });
        window.addEventListener("touchend", handleTouchMove, { passive: true });
        window.addEventListener("touchcancel", handlePointerLeave, { passive: true });
        document.documentElement.addEventListener("pointerleave", handlePointerLeave);
        window.addEventListener("blur", handlePointerLeave);
      }
    }

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchstart", handleTouchMove);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchMove);
      window.removeEventListener("touchcancel", handlePointerLeave);
      document.documentElement.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("blur", handlePointerLeave);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      geometry.remove();
      program.remove();
      canvas.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [density, glowIntensity, saturation, starSpeed, speed, twinkleIntensity, rotationSpeed, mouseInteraction, mouseRepulsion, repulsionStrength, reducedMotion]);

  return <div ref={containerRef} className="galaxy-container" />;
}
