// Glow: whatever is brighter than white is blurred at five sizes and added back. Tone mapping happens at the end.
import * as THREE from 'three';

const VS = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const half = { type: THREE.HalfFloatType, depthBuffer: false };

export class Glow {
  constructor(renderer) {
    this.renderer = renderer;
    this.hdr = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.mips = Array.from({ length: 5 }, () => [new THREE.WebGLRenderTarget(1, 1, half), new THREE.WebGLRenderTarget(1, 1, half)]);
    this.camera = new THREE.Camera();
    this.blur = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, step: { value: new THREE.Vector2() }, knee: { value: 0 } },
      vertexShader: VS,
      fragmentShader: `uniform sampler2D map; uniform vec2 step; uniform float knee; varying vec2 at;
        vec3 tap(float i) { vec3 c = texture2D(map, at + step * i).rgb; float m = max(c.r, max(c.g, c.b)); return min(c * max(m - knee, 0.0) / max(m, 1e-4), vec3(14.0)); }
        void main() { vec3 c = tap(0.0) * 0.227;
          c += (tap(1.0) + tap(-1.0)) * 0.1946 + (tap(2.0) + tap(-2.0)) * 0.1216 + (tap(3.0) + tap(-3.0)) * 0.054 + (tap(4.0) + tap(-4.0)) * 0.0162;
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.sum = new THREE.ShaderMaterial({
      uniforms: { base: { value: this.hdr.texture }, ...Object.fromEntries(this.mips.map((m, i) => [`b${i}`, { value: m[1].texture }])) },
      vertexShader: VS,
      fragmentShader: `uniform sampler2D base, b0, b1, b2, b3, b4; varying vec2 at;
        void main() {
          vec3 glow = texture2D(b0, at).rgb * 0.34 + texture2D(b1, at).rgb * 0.26 + texture2D(b2, at).rgb * 0.18 + texture2D(b3, at).rgb * 0.13 + texture2D(b4, at).rgb * 0.09;
          float edge = 1.0 - 0.32 * smoothstep(0.35, 0.85, length(at - 0.5));
          gl_FragColor = vec4((texture2D(base, at).rgb + glow * 0.85) * edge, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur);
    this.quad.frustumCulled = false;
  }

  setSize() { // call after renderer.setSize
    const px = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.hdr.setSize(px.x, px.y);
    this.mips.forEach((pair, i) => pair.forEach(rt => rt.setSize(Math.max(1, px.x >> (i + 1)), Math.max(1, px.y >> (i + 1)))));
  }

  _pass(target, material) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.camera);
  }

  render(scene, camera) {
    this.renderer.setRenderTarget(this.hdr);
    this.renderer.render(scene, camera);
    let source = this.hdr.texture;
    const u = this.blur.uniforms;
    this.mips.forEach(([a, b], i) => {
      u.map.value = source; u.knee.value = i ? 0 : 1.8; u.step.value.set(1 / a.width, 0);
      this._pass(a, this.blur);
      u.map.value = a.texture; u.knee.value = 0; u.step.value.set(0, 1 / a.height);
      this._pass(b, this.blur);
      source = b.texture;
    });
    this._pass(null, this.sum);
  }
}
