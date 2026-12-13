// 用旅人当前的骨骼姿势，在真正挡住视线的石材表面保留一点轮廓色。
import * as THREE from 'three'
import vertex from './shaders/actor.vert.glsl?raw'

/** 单独渲染紧贴角色的正交小图，投影方向与主镜头相同，和场景深度图互不干扰。 */
export function makeImprint(){
  const camera=new THREE.OrthographicCamera(-1.38,1.38,1.38,-1.38,.1,16)
  const target=new THREE.WebGLRenderTarget(320,320,{samples:4})
  const center=new THREE.Vector3()
  const material=new THREE.ShaderMaterial({
    vertexShader:vertex,vertexColors:true,side:THREE.DoubleSide,
    // 红色通道存覆盖率，绿色通道区分暖色披风和其余部分。
    fragmentShader:`
      varying vec3 vDye;
      void main(){
        gl_FragColor=vec4(1.,smoothstep(.27,.60,vDye.r-vDye.g),0.,1.);
      }`
  })
  const uniforms={
    uMarkTexture:{value:target.texture},
    uMarkMatrix:{value:new THREE.Matrix4()},
    uMarkStrength:{value:0}
  }
  /** 只有接近高大石构件时才需要此图。主视角的正面及开阔草坡不增加绘制。 */
  function draw(renderer:THREE.WebGLRenderer,scene:THREE.Scene,view:THREE.Camera,actor:THREE.Vector3){
    const dist=Math.hypot(actor.x-3.84,actor.z+4.5)
    const weight=(1-THREE.MathUtils.smoothstep(dist,5.6,7.9))*(1-THREE.MathUtils.smoothstep(actor.z,-1.9,.4))
    uniforms.uMarkStrength.value=weight
    if(weight<=0)return
    camera.quaternion.copy(view.quaternion)
    center.copy(actor)
    center.y+=.86
    camera.position.set(0,0,7).applyQuaternion(camera.quaternion).add(center)
    camera.updateMatrixWorld()
    uniforms.uMarkMatrix.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    scene.overrideMaterial=material
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    scene.overrideMaterial=null
  }
  return {uniforms,draw}
}
