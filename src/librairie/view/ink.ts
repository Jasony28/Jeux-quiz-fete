/** Le trait à l'encre : des contours dessinés sur l'image, à partir des distances, comme dans une BD ligne claire. */
import {
  BufferGeometry, Color, DepthTexture, Float32BufferAttribute, FloatType, HalfFloatType, Mesh, NearestFilter, OrthographicCamera, type PerspectiveCamera, RGBAFormat, type Scene, ShaderMaterial, Vector2, type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { C } from './tools';

export type Quality = 'haute' | 'moyenne' | 'basse';

export class Ink {
  private readonly target: WebGLRenderTarget;
  /** Image calculée plus grande que l'écran, puis réduite : des traits bien lisses. */
  readonly scale: number;
  private readonly screen: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(samples: number, scale: number) {
    this.scale = scale;
    this.target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, format: RGBAFormat, samples });
    this.target.depthTexture = new DepthTexture(4, 4, FloatType);
    this.target.depthTexture.minFilter = this.target.depthTexture.magFilter = NearestFilter;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.screen = new Mesh(g, new ShaderMaterial({
      depthTest: false, depthWrite: false,
      defines: { TAPS: scale > 1 ? 4 : 1 },
      uniforms: { image: { value: this.target.texture }, depth: { value: this.target.depthTexture }, size: { value: new Vector2() }, tap: { value: new Vector2() }, ink: { value: new Color(C.encre) }, planes: { value: new Vector2() }, pixel: { value: 0.001 }, width: { value: 1 }, strength: { value: 1 } },
      vertexShader: 'varying vec2 at; void main(){ at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      // 1/z varie en ligne droite sur une surface plane : tout écart à la droite est une arête ou un bord.
      // On lit pile au centre des pixels, sinon les surfaces rasantes se couvrent de rayures.
      fragmentShader: `varying vec2 at; uniform sampler2D image; uniform highp sampler2D depth; uniform vec2 size; uniform vec2 tap; uniform vec3 ink; uniform vec2 planes; uniform float pixel; uniform int width; uniform float strength;
        float near1(ivec2 p){ return mix(planes.x, planes.y, texelFetch(depth, clamp(p, ivec2(0), ivec2(size) - 1), 0).r); }
        float bend(ivec2 p, float c, ivec2 d){ return near1(p - d) + near1(p + d) - 2. * c; }
        vec3 inked(vec2 uv){
          ivec2 p = ivec2(uv * size);
          vec3 colour = texelFetch(image, clamp(p, ivec2(0), ivec2(size) - 1), 0).rgb;
          float c = near1(p);
          float a = bend(p, c, ivec2(width, 0)); float b = bend(p, c, ivec2(0, width)); float e = bend(p, c, ivec2(width)); float f = bend(p, c, ivec2(width, -width));
          float k = 1. / (c * pixel * float(width));
          // Négatif : ce pixel est devant ses voisins, le trait se pose sur l'objet de devant.
          float front = -min(min(a, b), min(e, f) * .7) * k;
          float back = max(max(a, b), max(e, f) * .7) * k;
          float line = max(smoothstep(.55, 1.6, front), .45 * smoothstep(.9, 2.4, back));
          line *= strength * (1. - smoothstep(16., 46., 1. / c));
          return mix(colour, ink, line);
        }
        void main(){
          #if TAPS == 4
            vec3 c = (inked(at + tap) + inked(at - tap) + inked(at + vec2(tap.x, -tap.y)) + inked(at + vec2(-tap.x, tap.y))) * .25;
          #else
            vec3 c = inked(at);
          #endif
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.screen.frustumCulled = false;
  }

  resize(w: number, h: number) { this.target.setSize(Math.max(1, Math.round(w * this.scale)), Math.max(1, Math.round(h * this.scale))); }

  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const { width, height } = this.target;
    const u = this.screen.material.uniforms;
    u.size.value.set(width, height);
    u.tap.value.set((0.33 * this.scale) / width, (0.33 * this.scale) / height);
    u.planes.value.set(1 / camera.near, 1 / camera.far);
    u.pixel.value = ((camera.fov * Math.PI) / 180 / height) * 1.05;
    u.width.value = Math.max(1, Math.round(height / 950));
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.screen, this.flat);
  }

  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); this.screen.geometry.dispose(); this.screen.material.dispose(); }
}
