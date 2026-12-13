// 风过旧石门 · Three.js 主循环。画面直接在 WebGL 2 上绘制，正常访问没有检查面板。
import * as THREE from 'three'
import {SurfaceField} from './field'
import {makeLight} from './sun'
import {makeTraveler} from './avatar'
import {makeRuins} from './ruins'
import {scenery} from './layers'
import {View} from './view'
import {makeGrass} from './grass'
import {makeFlora,leafDepth} from './flora'
import {inTheAir} from './airborne'

const canvas=document.querySelector<HTMLCanvasElement>('#plain')!
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
renderer.setSize(innerWidth,innerHeight,false)
renderer.autoClear=false
renderer.info.autoReset=false
const params=new URLSearchParams(location.search)
const review=params.has('review')
const frozen=review&&params.has('time')
const stepping=review&&params.has('step')
const field=new SurfaceField()
const light=makeLight(field)
const view=new View(light,review?Number(params.get('angle')):0)
if(frozen&&params.has('look')){
  const [x,y,z,k]=params.get('look')!.split(',').map(Number)
  view.inspect(x,y,z,k)
}
const [rocks,player]=await Promise.all([makeRuins(field),makeTraveler(field,light,params)])
const fixed=scenery(light,rocks)
const flora=new THREE.Scene()
flora.add(makeFlora(field,light))
const stems=leafDepth(light)
const center=new THREE.Vector3()
const grass=makeGrass(field,light)
const specks=inTheAir(field,light)
const traveler=new THREE.Scene()
const figure=player.actor
figure.position.y=field.floor(figure.position.x,figure.position.z)
traveler.add(figure)

let clock=Number(params.get('time'))||0
let last=0
let frameCount=0
const frameTimes:number[]=[]
let needStatic=true

/** 静态深度只在首次或上下文恢复时更新。 */
function paint(stamp:number,controlled?:number){
  const elapsed=controlled??(last?(stamp-last)/1000:0)
  const delta=frozen?0:Math.min(.065,elapsed)
  if(review&&elapsed&&frameCount>4&&frameTimes.length<32000)frameTimes.push(elapsed*1000)
  last=stamp
  clock+=delta
  light.uniforms.uTime.value=clock
  player.update(delta,clock)
  light.uniforms.uHero.value.copy(figure.position)
  specks.update(clock)
  view.update(figure.position,delta)
  renderer.info.reset()
  renderer.autoClear=true
  if(needStatic){light.fixed.draw(renderer,fixed,center);needStatic=false}
  light.leaves.draw(renderer,flora,center,stems)
  light.moving.draw(renderer,traveler,figure.position)
  light.imprint.draw(renderer,traveler,view.camera,figure.position)
  renderer.autoClear=false
  renderer.clear()
  renderer.render(fixed,view.camera)
  renderer.render(flora,view.camera)
  renderer.render(grass,view.camera)
  renderer.render(traveler,view.camera)
  renderer.render(specks.stage,view.camera)
  frameCount++
  if(!frozen&&!stepping)requestAnimationFrame(paint)
}
window.addEventListener('resize',()=>{
  renderer.setSize(innerWidth,innerHeight,false);view.resize()
  if(frozen)paint(performance.now())
})
canvas.addEventListener('webglcontextrestored',()=>{needStatic=true})
paint(performance.now())

// 自动验收接口只在显式请求时启用；正常访问没有参数 UI 或调试状态。
if(review){
  const gl=renderer.getContext(),gpu=gl.getExtension('WEBGL_debug_renderer_info')
  Object.assign(window,{plainReview:{
    ready:true,
    info:()=>({gpu:gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):'',size:[canvas.width,canvas.height],
        frame:frameCount,time:clock,player:figure.position.toArray(),...player.status(),target:view.target.toArray(),
        calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}),
    frameTimes,
    // 定步长取样只供离线审片使用。实际帧率测试始终采用原生 requestAnimationFrame。
    step:stepping?(dt:number)=>paint(performance.now(),dt):undefined
  }})
}
