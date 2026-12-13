// 将地面与建筑放入静态场景。两种材质复用云影、环境色和实时深度。
import * as THREE from 'three'
import type {Sunlight} from './sun'
import air from './shaders/air.glsl?raw'
import shade from './shaders/shade.glsl?raw'
import meadow from './shaders/meadow.glsl?raw'
import stone from './shaders/stone.glsl?raw'
import {meadowGeometry} from './land'

/** 顶点位置和法向已由地形生成器或 Blender 资产变换到世界坐标。 */
const solidVertex=`
  varying vec3 vPos, vNorm;
  #ifdef STONE
    attribute vec4 aPigment;
    varying vec4 vPigment;
  #endif
  void main(){
    vNorm=normal;
    vPos=position;
    #ifdef STONE
      vPigment=aPigment;
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
  }
`
const soil=`
  varying vec3 vPos,vNorm;
  void main(){
    vec3 n=normalize(vNorm);
    float cloud=skyLight(vPos);
    float shadow=silhouette(vPos,n);
    vec4 contact=groundMark(vPos.xz);
    vec3 wind=breeze(vPos.xz);
    vec3 c=meadow(vPos,n,cloud,shadow,contact.r,contact.g,wind.x*.63);
    gl_FragColor=vec4(aerial(c,vPos),1.);
  }
`

/** 先画地形，再画石材，供光源及主相机两次使用。 */
export function scenery(light:Sunlight,rocks:THREE.BufferGeometry){
  const fixed=new THREE.Scene()
  const common=air+shade+meadow
  const earth=new THREE.ShaderMaterial({
    uniforms:light.uniforms,vertexShader:solidVertex,fragmentShader:common+soil
  })
  const limestone=new THREE.ShaderMaterial({
    uniforms:light.uniforms,vertexShader:solidVertex,fragmentShader:common+stone,defines:{STONE:1},side:THREE.DoubleSide
  })
  fixed.add(new THREE.Mesh(meadowGeometry(),earth),new THREE.Mesh(rocks,limestone))
  return fixed
}
