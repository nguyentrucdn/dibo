import * as THREE from 'three';

/** Soft shadow where things meet: the scene is drawn off screen, shaded from its depth at half size, then mixed and toned. */
const QUAD = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Corners {
  private full = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  private half = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene(); private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private look = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { tDepth: { value: null }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, scale: { value: 1 } }, vertexShader: QUAD,
    fragmentShader: `varying vec2 at; uniform sampler2D tDepth; uniform mat4 inv; uniform vec2 px; uniform float scale;
      vec3 P(vec2 u){ vec4 p = inv * vec4(vec3(u, texture2D(tDepth, u).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main(){
        vec3 p = P(at); float far = -p.z; if (far > 90.0) { gl_FragColor = vec4(1.0); return; }
        vec3 r = P(at + vec2(px.x, 0.0)) - p, l = p - P(at - vec2(px.x, 0.0)), u = P(at + vec2(0.0, px.y)) - p, d = p - P(at - vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, sum = 0.0;
        for (int i = 0; i < 16; i++) { float k = (float(i) + 0.5) / 16.0, a = turn + float(i) * 2.4, R = 1.15 * k; vec2 o = vec2(cos(a), sin(a)) * R * scale / far; o.x *= px.x / px.y; vec3 v = P(at + o) - p; float vv = dot(v, v); sum += max(0.0, dot(v, n) - 0.035 - far * 0.003) / (vv + 0.02) * step(vv, 2.6); }
        gl_FragColor = vec4(vec3(mix(clamp(1.0 - sum * 0.105, 0.0, 1.0), 1.0, smoothstep(55.0, 90.0, far))), 1.0);
      }`,
  });
  private mix = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { tColor: { value: null }, tShade: { value: null }, tDepth: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: QUAD,
    fragmentShader: `varying vec2 at; uniform sampler2D tColor, tShade, tDepth; uniform vec2 px;
      float Z(vec2 u){ return 1.0 / (1.00001 - texture2D(tDepth, u).r); }
      void main(){
        float z = Z(at), s = 0.0, w = 0.0; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 u = at + (vec2(float(x), float(y)) + 0.5) * px; float k = 1.0 / (0.02 + abs(Z(u) / z - 1.0)); s += texture2D(tShade, u).r * k; w += k; }
        float ao = s / w; vec3 c = texture2D(tColor, at).rgb * mix(vec3(0.34, 0.32, 0.38), vec3(1.0), ao);
        c *= 1.0 - 0.09 * smoothstep(0.45, 0.95, length(at - 0.5) * 1.25);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  constructor(private gl: THREE.WebGLRenderer) { this.quad.frustumCulled = false; this.scene.add(this.quad); }
  size(w: number, h: number) { const k = this.gl.getPixelRatio(), W = Math.max(2, Math.floor(w * k)), H = Math.max(2, Math.floor(h * k)); this.full.setSize(W, H); this.half.setSize(W >> 1, H >> 1); this.look.uniforms.px.value.set(2 / W, 2 / H); this.mix.uniforms.px.value.set(2 / W, 2 / H); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const { gl } = this; gl.setRenderTarget(this.full); gl.render(scene, cam);
    this.look.uniforms.tDepth.value = this.mix.uniforms.tDepth.value = this.full.depthTexture; this.look.uniforms.inv.value.copy(cam.projectionMatrixInverse); this.look.uniforms.scale.value = 0.5 / Math.tan((cam.fov * Math.PI) / 360);
    this.quad.material = this.look; gl.setRenderTarget(this.half); gl.render(this.scene, this.flat);
    this.mix.uniforms.tColor.value = this.full.texture; this.mix.uniforms.tShade.value = this.half.texture; this.quad.material = this.mix; gl.setRenderTarget(null); gl.render(this.scene, this.flat);
  }
  dispose() { this.full.dispose(); this.half.dispose(); this.look.dispose(); this.mix.dispose(); }
}
