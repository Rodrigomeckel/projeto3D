// Reflexo "de verdade" nos materiais brilhantes: a sonda (cubemap da própria cena) é aplicada em intensidade total
// somente aos metais, vidros, louças e pedras polidas, com projeção em caixa (box projection) para que o reflexo
// acompanhe as paredes do ambiente em vez de parecer um céu infinito.
import * as THREE from 'three'

export const boxUniforms = {
  uBoxMin: { value: new THREE.Vector3() },
  uBoxMax: { value: new THREE.Vector3() },
  uBoxPos: { value: new THREE.Vector3() },
  uBoxOn: { value: 0 },
  uEnvDiffuse: { value: 0.3 },
}

const shiny = new Set<THREE.MeshStandardMaterial>()
let env: THREE.Texture | null = null

function patch(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, boxUniforms)
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vRWPos;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 rwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          rwp = instanceMatrix * rwp;
        #endif
        vRWPos = (modelMatrix * rwp).xyz;
      }`,
    )
  let chunk = THREE.ShaderChunk.envmap_physical_pars_fragment
  // só o reflexo especular é reprojetado
  chunk = chunk.replace(
    'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
    `if (uBoxOn > 0.5 && all(greaterThan(vRWPos, uBoxMin - 0.3)) && all(lessThan(vRWPos, uBoxMax + 0.3))) {
        vec3 rd = reflectVec + vec3(1e-5);
        vec3 tf = max((uBoxMax - vRWPos) / rd, (uBoxMin - vRWPos) / rd);
        float dist = max(min(min(tf.x, tf.y), tf.z), 0.0);
        reflectVec = normalize(vRWPos + reflectVec * dist - uBoxPos);
      }
      vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );`,
  )
  // a parte difusa continua com a mesma força do restante da cena
  chunk = chunk.replace('return PI * envMapColor.rgb * envMapIntensity;', 'return PI * envMapColor.rgb * envMapIntensity * uEnvDiffuse;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vRWPos;\nuniform vec3 uBoxMin;\nuniform vec3 uBoxMax;\nuniform vec3 uBoxPos;\nuniform float uBoxOn;\nuniform float uEnvDiffuse;')
    .replace('#include <envmap_physical_pars_fragment>', chunk)
}

/** Registra o material se ele for brilhante o bastante para mostrar reflexo. */
export function registerShiny(m: THREE.Material) {
  const s = m as THREE.MeshPhysicalMaterial
  if (!s.isMeshStandardMaterial) return
  if (!(s.roughness <= 0.35 || s.metalness >= 0.5 || (s.clearcoat ?? 0) > 0.3)) return
  s.onBeforeCompile = patch
  s.customProgramCacheKey = () => 'real-reflect'
  s.envMap = env
  shiny.add(s)
  s.addEventListener('dispose', () => shiny.delete(s))
}

export function setReflectionEnv(tex: THREE.Texture | null) {
  env = tex
  shiny.forEach((m) => (m.envMap = tex))
}

/** Executa um render em OUTRO renderer (miniaturas): a textura da sonda não existe lá. */
export function withoutProbe<T>(local: THREE.Texture | null, fn: () => T): T {
  const prev = env
  const on = boxUniforms.uBoxOn.value
  const diff = boxUniforms.uEnvDiffuse.value
  setReflectionEnv(local)
  boxUniforms.uBoxOn.value = 0
  boxUniforms.uEnvDiffuse.value = 0.35
  try {
    return fn()
  } finally {
    setReflectionEnv(prev)
    boxUniforms.uBoxOn.value = on
    boxUniforms.uEnvDiffuse.value = diff
  }
}
