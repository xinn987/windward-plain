// 将固定的遗迹和实时运动的旅人分别投进日光深度图，统一在各材质里采样。
import * as THREE from 'three'
import {makeImprint} from './visibility'
import {randomStream,SurfaceField,MAP_METRES} from './field'

/** 左后上方日照，可从阴影长度直接读出柱高与坡度。 */
const SUN=new THREE.Vector3(-.76,1,-.98).normalize()

/** 四个通道为独立的平铺随机格点，着色器以不同尺度重组笔触和大云形。 */
function noiseTile() {
  const rand=randomStream(134723)
  const pixels=Uint8Array.from({length:256*256*4},()=>Math.floor(rand()*256))
  const tile=new THREE.DataTexture(pixels,256,256)
  tile.magFilter=THREE.LinearFilter
  tile.minFilter=THREE.LinearMipmapLinearFilter
  tile.generateMipmaps=true
  tile.wrapS=tile.wrapT=THREE.RepeatWrapping
  tile.needsUpdate=true
  return tile
}

/** 定向光源的正交深度图。三个图层共用同一日照方向。 */
function depthLayer(size:number,half:number,depth:number) {
  const target=new THREE.WebGLRenderTarget(size,size,{depthTexture:new THREE.DepthTexture(size,size,THREE.UnsignedIntType)})
  const camera=new THREE.OrthographicCamera(-half,half,half,-half,.1,depth)
  const matrix=new THREE.Matrix4()
  const material=new THREE.MeshDepthMaterial({side:THREE.DoubleSide})
  material.colorWrite=false
  const texel=new THREE.Vector2(1/size,1/depth)
  /** 只渲染光源视角，无需为每根草单独生成投影。 */
  function draw(renderer:THREE.WebGLRenderer,scene:THREE.Scene,origin:THREE.Vector3,depthMaterial:THREE.Material=material){
    camera.position.copy(origin).addScaledVector(SUN,depth*.48)
    camera.lookAt(origin)
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    scene.overrideMaterial=depthMaterial
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    scene.overrideMaterial=null
  }
  return {draw,matrix,target,texel}
}

/** 在同一套世界坐标和时间轴上驱动石头、草坡、植被和人物。 */
export function makeLight(field:SurfaceField){
  const fixed=depthLayer(4096,27,95)
  const moving=depthLayer(1024,4.3,18)
  const leaves=depthLayer(2048,18,56)
  const imprint=makeImprint()
  const uniforms={
    ...imprint.uniforms,
    uTime:{value:0},
    uEye:{value:new THREE.Vector3()},
    uLook:{value:new THREE.Vector3()},
    uSun:{value:SUN},
    uNoise:{value:noiseTile()},
    uMapSize:{value:MAP_METRES},
    uContact:{value:field.texture},
    uStoneShadow:{value:fixed.target.depthTexture},
    uStoneMatrix:{value:fixed.matrix},
    uStoneTexel:{value:fixed.texel},
    uManShadow:{value:moving.target.depthTexture},
    uManMatrix:{value:moving.matrix},
    uManTexel:{value:moving.texel},
    uLeafShadow:{value:leaves.target.depthTexture},
    uLeafMatrix:{value:leaves.matrix},
    uLeafTexel:{value:leaves.texel},
    uHero:{value:new THREE.Vector3()},
    uBoots:{value:[new THREE.Vector3(),new THREE.Vector3()]},
    uTrail:{value:Array.from({length:10},()=>new THREE.Vector4(0,0,0,0))},
    uZoom:{value:1},
  }
  return {uniforms,fixed,moving,leaves,imprint}
}
export type Sunlight=ReturnType<typeof makeLight>
