// 小范围活动的粉蝶和风中飘动的草籽。使用独立的三维轨迹，受草、人物及石门遮挡。
import * as THREE from 'three'
import {heightAt} from './land'
import {randomStream,SurfaceField} from './field'
import type {Sunlight} from './sun'
import air from './shaders/air.glsl?raw'
import shade from './shaders/shade.glsl?raw'

const TAU=Math.PI*2
const colorVertex=`
  varying vec3 vPos,vPaint;
  attribute vec3 aHue;
  void main(){
    vPos=position;
    vPaint=aHue;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }
`
const colorFragment=`
  varying vec3 vPos,vPaint;
  void main(){
    float sunny=skyLight(vPos)*silhouette(vPos,vec3(0,1,0));
    vec3 cold=vPaint*vec3(.64,.74,.88);
    gl_FragColor=vec4(aerial(mix(cold,vPaint,sunny),vPos),1.);
  }
`

/** 细小三角面合并到一个动态缓冲。每只蝴蝶有两对独立的翼面和腹部。 */
export function inTheAir(field:SurfaceField,light:Sunlight){
  const stage=new THREE.Scene()
  const geometry=new THREE.BufferGeometry()
  const positions=new THREE.BufferAttribute(new Float32Array(1536*3),3).setUsage(THREE.DynamicDrawUsage)
  const hues=new THREE.BufferAttribute(new Float32Array(1536*3),3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position',positions)
  geometry.setAttribute('aHue',hues)
  const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({vertexShader:colorVertex,fragmentShader:air+shade+colorFragment,
    uniforms:light.uniforms,side:THREE.DoubleSide}))
  mesh.frustumCulled=false
  stage.add(mesh)
  const rand=randomStream(95058)
  const seed=Array.from({length:68},()=>({x:rand()*33-24,z:rand()*25-10,h:rand()*1.96+.5,
    shift:rand(),size:(rand()*.75+.36),speed:rand()*.57+.85,phase:rand()*TAU}))
  let count=0
  /** 一次写入位置和色调。 */
  function put(x:number,y:number,z:number,c:number){
    positions.setXYZ(count,x,y,z)
    hues.setXYZ(count,(c>>16)/255,((c>>8)&255)/255,(c&255)/255)
    count++
  }

  /** 短暂停留、贴近地表觅食、散开时交替拍翅，旅人靠近会惊起。 */
  function wings(cx:number,cz:number,phase:number,time:number,tone:number){
    const t=time*.92+phase
    const hover=.5+.5*Math.sin(t*.71)
    const orbit=.55+hover*.52
    const x=cx+orbit*Math.cos(t*.92)+.16*Math.sin(t*2.4)
    const z=cz+orbit*.59*Math.sin(t*1.137)+.141*Math.cos(t*2.56)
    const hero=light.uniforms.uHero.value
    const alarm=1.-THREE.MathUtils.smoothstep(Math.hypot(hero.x-x,hero.z-z),.64,2.24)
    const h=heightAt(x,z)+.48+.436*hover+.082*Math.sin(t*4.37)+.6*alarm
    const yaw=Math.atan2(-.92*orbit*Math.sin(.92*t)+.384*Math.cos(t*2.4),orbit*.67*Math.cos(t*1.137)-.36*Math.sin(t*2.56))
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const cycle=t*29.+2.4*Math.sin(t*2.4)+alarm*.5
    const beat=.39+.74*Math.sin(cycle)
    const factor=.94+alarm*.17
    const w=Math.cos(beat)*factor,up=Math.sin(beat)*factor
    const point=(a:number,b:number,color:number)=>{
      put(x+c*a*w+s*b,h+Math.abs(a)*up+.196*b,z-s*a*w+c*b,color)
    }
    for(const side of [-1,1]){
      const tip=.128*side,base=.014*side
      point(0,0,0xe8ae40);point(tip,.037,tone);point(tip*.69,.092,tone)
      point(base,.052,tone);point(0,0,0xffdf6a);point(tip*.69,.092,tone)
      point(0,-.031,0xd9a232);point(tip*.675,-.064,tone);point(tip,.037,tone)
      point(0,0,0xffd151);point(0,-.031,0xffeb9d);point(tip,.037,tone)
    }
    point(-.012,0,0x4d3932);point(0,-.06,0x543a28);point(.012,.034,0x633e21)
  }

  /** 轨迹沿风轴漂移并缓慢翻滚，始末收小，不在石头中穿行。 */
  function update(time:number){
    count=0
    wings(-7.42,3.02,.91,time,0xfffae2)
    wings(-.24,-.81,4.37,time,0xffe887)
    for(const p of seed){
      const u=(time*p.speed*.102+p.shift)%1
      const t=time*1.34+p.phase
      const x=p.x+u*13.7+.25*Math.sin(t*1.4)
      const z=p.z-u*6.55+.32*Math.cos(t*.98)
      const y=heightAt(x,z)+.28+p.h*Math.sin(u*Math.PI)+.199*Math.cos(t*1.49)
      const clear=field.anchor(x,z,y+5.4)
      const size=p.size*Math.sin(u*Math.PI)*THREE.MathUtils.smoothstep(y-clear,0,.41)
      if(size<.17)continue
      const lean=.036*size
      const width=lean*(.27+.17*Math.sin(t*3.2))
      const dx=lean*(1.07+.51*Math.sin(t*2.1))
      const dy=lean*(.69*Math.sin(t*2.7))
      const hue=p.h>1.1?0xfff5bc:0xfce66d
      put(x-dx,y-dy,z+lean*.49,0xd6a84b);put(x,y+width,z,hue);put(x+dx,y+dy,z-lean*.49,0xfff9dc)
      put(x-dx,y-dy,z+lean*.49,0xfceb96);put(x,y-width,z,0xfff6c7);put(x+dx,y+dy,z-lean*.49,0xfefadc)
    }
    geometry.setDrawRange(0,count)
    positions.needsUpdate=hues.needsUpdate=true
  }
  return {stage,update}
}
