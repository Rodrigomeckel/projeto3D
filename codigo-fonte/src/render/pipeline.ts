import * as THREE from 'three'
import {
  BlendFunction,
  BloomEffect,
  DepthOfFieldEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import type { PhotoSettings } from '../types'
import { BASE_EXPOSURE, type QualityCfg } from './presets'

/** Exposição e balanço de branco em espaço linear (antes do tone mapping). */
class GradeLinear extends Effect {
  constructor() {
    super(
      'GradeLinear',
      `uniform float uExposure; uniform vec3 uBalance;
       void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
         outputColor = vec4(inputColor.rgb * uExposure * uBalance, inputColor.a);
       }`,
      { blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['uExposure', new THREE.Uniform(1)], ['uBalance', new THREE.Uniform(new THREE.Vector3(1, 1, 1))]]) },
    )
  }
  set(ev: number, temp: number, tint: number) {
    this.uniforms.get('uExposure')!.value = Math.pow(2, ev)
    // temperatura: quente aumenta vermelho e reduz azul
    const b = this.uniforms.get('uBalance')!.value as THREE.Vector3
    b.set(1 + temp * 0.22 + tint * 0.05, 1 - Math.abs(temp) * 0.02 - tint * 0.12, 1 - temp * 0.26 + tint * 0.05)
  }
}

/** Contraste e saturação (após o tone mapping). */
class GradeDisplay extends Effect {
  constructor() {
    super(
      'GradeDisplay',
      `uniform float uContrast; uniform float uSat;
       void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
         vec3 c = inputColor.rgb;
         float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
         c = mix(vec3(l), c, uSat);
         c = (c - 0.18) * uContrast + 0.18;
         outputColor = vec4(max(c, 0.0), inputColor.a);
       }`,
      { blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['uContrast', new THREE.Uniform(1)], ['uSat', new THREE.Uniform(1)]]) },
    )
  }
  set(contrast: number, sat: number) {
    this.uniforms.get('uContrast')!.value = contrast
    this.uniforms.get('uSat')!.value = sat
  }
}

/** Nitidez (máscara de nitidez de 4 vizinhos). */
class Sharpen extends Effect {
  constructor() {
    super(
      'Sharpen',
      `uniform float uAmount;
       void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
         vec3 n = texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb + texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb
                + texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb + texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb;
         vec3 c = inputColor.rgb + (inputColor.rgb - n * 0.25) * uAmount * 1.6;
         outputColor = vec4(max(c, 0.0), inputColor.a);
       }`,
      { attributes: EffectAttribute.CONVOLUTION, blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['uAmount', new THREE.Uniform(0)]]) },
    )
  }
  set(a: number) {
    this.uniforms.get('uAmount')!.value = a
  }
}

export interface PipelineOpts {
  q: QualityCfg
  ao: boolean
  aoIntensity: number
  photo: PhotoSettings
  /** exposição geral do projeto (multiplicador) e EV da câmera */
  exposure: number
  camEv: number
  dof: boolean
  focus: number
  aperture: number
  /** desativa AO/DOF etc. para capturas parciais (panoramas) */
  lite?: boolean
}

const sig = (o: PipelineOpts) => [o.q.msaa, o.q.ao, o.q.smaa, o.q.bloom && o.photo.bloom > 0, o.dof && o.q.dof, o.photo.vignette > 0.001, o.photo.sharpen > 0.001, o.ao && o.q.ao !== 'off', o.photo.tone, o.lite].join('|')

/** Pipeline de pós-processamento compartilhado pela visualização ao vivo e pela exportação. */
export class Pipeline {
  composer: EffectComposer
  private autoClear: boolean
  private passes: { ao?: any; dof?: DepthOfFieldEffect; bloom?: BloomEffect; vig?: VignetteEffect; tone: ToneMappingEffect; g1: GradeLinear; g2: GradeDisplay; sharp?: Sharpen } = null as never
  private key = ''
  private o: PipelineOpts
  private size = new THREE.Vector2(1, 1)

  constructor(private gl: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera, o: PipelineOpts, w: number, h: number) {
    this.o = o
    this.autoClear = gl.autoClear // o EffectComposer desliga a limpeza de tela e não religa sozinho
    this.composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: 0 })
    this.size.set(w, h)
    this.build()
    this.apply(o)
  }

  private build() {
    const { composer, scene, camera, o } = this
    // remove passes antigos
    for (const p of [...composer.passes]) {
      composer.removePass(p)
      ;(p as unknown as { dispose?: () => void }).dispose?.()
    }
    composer.multisampling = Math.min(o.q.msaa, this.gl.capabilities.maxSamples)
    composer.addPass(new RenderPass(scene, camera))
    const wantAO = o.ao && o.q.ao !== 'off' && !o.lite
    let ao: any
    if (wantAO) {
      ao = new N8AOPostPass(scene, camera as THREE.PerspectiveCamera, this.size.x, this.size.y)
      ao.configuration.gammaCorrection = false
      ao.configuration.transparencyAware = true
      ao.setQualityMode(o.q.ao as 'Low' | 'Medium' | 'High' | 'Ultra')
      composer.addPass(ao)
    }
    const effects: Effect[] = []
    let dof: DepthOfFieldEffect | undefined
    if (o.dof && o.q.dof && !o.lite) {
      dof = new DepthOfFieldEffect(camera, { focusDistance: o.focus, focusRange: 2.5, bokehScale: 2, resolutionScale: 0.6 })
      effects.push(dof)
    }
    let bloom: BloomEffect | undefined
    if (o.q.bloom && o.photo.bloom > 0 && !o.lite) {
      bloom = new BloomEffect({ intensity: 0.4, luminanceThreshold: 1.6, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.7 })
      effects.push(bloom)
    }
    const g1 = new GradeLinear()
    const mode = o.photo.tone === 'agx' ? ToneMappingMode.AGX : o.photo.tone === 'neutral' ? ToneMappingMode.NEUTRAL : ToneMappingMode.ACES_FILMIC
    const tone = new ToneMappingEffect({ mode })
    const g2 = new GradeDisplay()
    effects.push(g1, tone, g2)
    let vig: VignetteEffect | undefined
    if (o.photo.vignette > 0.001) {
      vig = new VignetteEffect({ offset: 0.35, darkness: 0.5 })
      effects.push(vig)
    }
    composer.addPass(new EffectPass(camera, ...effects))
    let sharp: Sharpen | undefined
    if (o.photo.sharpen > 0.001) {
      sharp = new Sharpen()
      composer.addPass(new EffectPass(camera, sharp))
    }
    if (o.q.smaa) composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: o.q.ao !== 'off' ? SMAAPreset.HIGH : SMAAPreset.MEDIUM })))
    this.passes = { ao, dof, bloom, vig, tone, g1, g2, sharp }
    this.key = sig(o)
    composer.setSize(this.size.x, this.size.y, false)
  }

  /** Atualiza parâmetros; reconstrói o pipeline apenas se a estrutura mudou. */
  apply(o: PipelineOpts) {
    this.o = o
    if (sig(o) !== this.key) this.build()
    const P = this.passes
    const ph = o.photo
    P.g1.set(ph.ev + o.camEv + Math.log2(Math.max(0.05, o.exposure * BASE_EXPOSURE)), ph.temp, ph.tint)
    P.g2.set(ph.contrast, ph.saturation)
    if (P.ao) {
      P.ao.configuration.aoRadius = 1.4
      P.ao.configuration.distanceFalloff = 1
      P.ao.configuration.intensity = 3.2 * o.aoIntensity
    }
    if (P.dof) {
      P.dof.cocMaterial.worldFocusDistance = o.focus
      P.dof.cocMaterial.focusRange = 1.2 + (1 - o.aperture) * 6
      P.dof.bokehScale = 0.6 + o.aperture * 6
    }
    if (P.bloom) P.bloom.intensity = ph.bloom * 1.6
    if (P.vig) P.vig.darkness = ph.vignette * 1.6
    P.sharp?.set(ph.sharpen)
  }

  setSize(w: number, h: number) {
    this.size.set(w, h)
    this.composer.setSize(w, h, false)
  }

  render(dt = 0.016) {
    this.composer.render(dt)
  }

  dispose() {
    for (const p of [...this.composer.passes]) {
      this.composer.removePass(p)
      ;(p as unknown as { dispose?: () => void }).dispose?.()
    }
    this.composer.dispose()
    this.gl.autoClear = this.autoClear // sem isto, o modo Econômico deixava rastros na imagem
  }
}
