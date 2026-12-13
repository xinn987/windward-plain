// 分块实例化草原。每个簇只保存根部位置、尺度、坡向和少量随机种子。
import * as THREE from 'three'
import { SurfaceField,randomStream } from './field'
import {heightAt,slopeAt} from './land'
import type {Sunlight} from './sun'
import air from './shaders/air.glsl?raw'
import shade from './shaders/shade.glsl?raw'
import meadow from './shaders/meadow.glsl?raw'
import vertex from './shaders/blade.vert.glsl?raw'
import fragment from './shaders/blade.frag.glsl?raw'

/** 六片叶子共根，叶宽和天然的外弯方向独立变化，顶端收在一个点。 */
function tuft(){
  const pos:number[]=[],form:number[]=[],ids:number[]=[]
  const rand=randomStream(2711)
  for(let blade=0;blade<6;blade++){
    const a=blade*2.4+.47
    const h=.62+rand()*.49
    const width=.061+rand()*.065
    const rad=.075+rand()*.325
    const offset=rand()
    for(const [t,side] of [[0,-1],[0,1],[.58,-.71],[.58,.71],[1,0]]){
      pos.push(side*width,t,h)
      form.push(Math.cos(a)*rad,Math.sin(a)*rad,offset,blade/6)
    }
    const k=blade*5
    ids.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4)
  }
  const geometry=new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geometry.setAttribute('aForm',new THREE.Float32BufferAttribute(form,4))
  geometry.setIndex(ids)
  return geometry
}

/** 利用互相偏转的长波形成野草高低带，减少随机点阵的均匀感。 */
export function fullness(x:number,z:number){
  return .5+.2*Math.sin(1.42*x+.52*z+1.69*Math.sin(z*.83-x*.36))+
    .14*Math.sin(.83*x-1.61*z+.63*Math.sin(x*2.86+z*3.75))+
    .085*Math.cos(4.11*x-3.18*z+Math.sin(x-z))+.075*Math.cos(.78*z+4.9*x)
}

/** 草叶的真实根部从高度场取样。视锥外的整块草不会提交到 GPU。 */
export function makeGrass(field:SurfaceField,light:Sunlight) {
  const stage=new THREE.Scene()
  const material=new THREE.ShaderMaterial({
    vertexShader:air+vertex,fragmentShader:air+shade+meadow+fragment,
    uniforms:light.uniforms,side:THREE.DoubleSide,
  })
  const tile=6,resolution=45
  const template=tuft()
  for(let j=-7;j<7;j++)for(let i=-7;i<7;i++){
    const anchors:number[]=[],params:number[]=[],margins:number[]=[]
    const rand=randomStream((i+180)*98537+(j+103)*42467)
    for(let b=0;b<resolution;b++)for(let a=0;a<resolution;a++){
      const x=(i+(a+rand())/resolution)*tile,z=(j+(b+rand())/resolution)*tile
      const mask=field.cover(x,z)
      if(mask>.914)continue
      const growth=fullness(x,z)
      if(rand()<.19-.2*growth)continue
      // 贴近碎石的草偶尔更长，只在最后几厘米压低，避免形成修剪过的整齐一圈。
      const edge=1-THREE.MathUtils.smoothstep(mask,.52,.97)*.81
      const drifts=.55+.45*Math.sin(.24*x+z*.8+1.4*Math.sin(.55*x-.37*z))
      const scale=(.098+(.245+.165*drifts)*growth+.083*(rand()-.44))*edge
      const normal=slopeAt(x,z)
      anchors.push(x,heightAt(x,z)-.016,z,scale)
      // 避让图记录 40 厘米内的距离，减去半格误差，保留不穿过石块的弯曲空间。
      margins.push(mask>0?Math.max(.005,.4*(1-mask)-.023):1.)
      params.push(normal.x,normal.z,rand()*Math.PI*2,rand())
    }
    const batch=new THREE.InstancedBufferGeometry()
    batch.setIndex(template.index)
    batch.setAttribute('position',template.getAttribute('position'))
    batch.setAttribute('aForm',template.getAttribute('aForm'))
    batch.setAttribute('aRoot',new THREE.InstancedBufferAttribute(Float32Array.from(anchors),4))
    batch.setAttribute('aSlope',new THREE.InstancedBufferAttribute(Float32Array.from(params),4))
    batch.setAttribute('aMargin',new THREE.InstancedBufferAttribute(Float32Array.from(margins),1))
    batch.instanceCount=anchors.length/4
    const cx=(i+.5)*tile,cz=(j+.5)*tile
    batch.boundingSphere=new THREE.Sphere(new THREE.Vector3(cx,heightAt(cx,cz),cz),tile*.92)
    stage.add(new THREE.Mesh(batch,material))
  }
  return stage
}
