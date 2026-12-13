// 原创旅人的运动控制、落脚修正和骨骼动作混合。正前方为 -Z。
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {gate,spawn} from './land'
import type {SurfaceField} from './field'
import type {Sunlight} from './sun'
import air from './shaders/air.glsl?raw'
import shade from './shaders/shade.glsl?raw'
import vertex from './shaders/actor.vert.glsl?raw'
import fragment from './shaders/actor.frag.glsl?raw'

type Pace='Idle'|'Walk'|'Run'|'Jump'
const WALK=1.51
const RUN=3.53
const GRAVITY=14.4
const LEAP=4.96
const REACH=19
const UP=new THREE.Vector3(0,1,0)

/** 根据和着色器相同的双线性噪声采样，得出旅人位置的风头强度。 */
function windAt(p:THREE.Vector3,time:number,light:Sunlight){
  const stream=.897*p.x-.442*p.z-2.28*time
  const cross=.442*p.x+.897*p.z
  const x=stream*.37,z=cross*.34+time*.036
  const a=Math.floor(x),b=Math.floor(z)
  const tx=THREE.MathUtils.smoothstep(x-a,0,1),tz=THREE.MathUtils.smoothstep(z-b,0,1)
  const source=light.uniforms.uNoise.value.image.data!
  const read=(u:number,v:number,c:number)=>source[((u&255)+(v&255)*256)*4+c]/255
  const channel=(c:number)=>THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(read(a,b,c),read(a+1,b,c),tx),THREE.MathUtils.lerp(read(a,b+1,c),read(a+1,b+1,c),tx),tz)
  const swell=Math.sin(stream*1.23+Math.sin(cross*.83+.27*time)*1.18+1.32*channel(1))
  const accent=Math.sin(.83*(stream+.79*time)+.43*Math.sin(cross*.68+channel(0))+.94*channel(2))
  let crest=THREE.MathUtils.smoothstep(swell,.045,1)*(.39+.62*channel(2))
  crest*=.50+.53*THREE.MathUtils.smoothstep(accent,-.69,.72)
  crest+=THREE.MathUtils.smoothstep(accent,.4,1)*(.11+.16*channel(0))
  const d=THREE.MathUtils.euclideanModulo(stream+11.27-.46*time+.83*Math.sin(cross*.61)+.77*channel(0)+15,30)-15
  const gust=(1-THREE.MathUtils.smoothstep(Math.abs(d),.06,1.4))*(.63+.34*channel(3))
  return Math.min(1.35,crest*.79+gust*.88)
}

/** 用按键状态驱动角色，按键只在画布页处于焦点时有效。 */
export async function makeTraveler(field:SurfaceField,light:Sunlight,review:URLSearchParams){
  const asset=await new GLTFLoader().loadAsync('./models/traveler.glb')
  const actor=new THREE.Group()
  const model=asset.scene
  const cloth=new THREE.ShaderMaterial({uniforms:light.uniforms,vertexShader:vertex,
    fragmentShader:air+shade+fragment,vertexColors:true,side:THREE.DoubleSide})
  model.traverse(obj=>{if(obj instanceof THREE.Mesh){obj.material=cloth;obj.frustumCulled=false}})
  actor.add(model)
  actor.position.set(spawn.x,field.floor(spawn.x,spawn.z),spawn.z)
  actor.rotation.y=-Math.atan2(gate.x-spawn.x,spawn.z-gate.z)
  const mixer=new THREE.AnimationMixer(model)
  const actions={} as Record<Pace,THREE.AnimationAction>
  for(const clip of asset.animations){
    // Blender 从第 1 帧开始，移除 GLB 开头的空帧以免循环时顿一下。
    const start=Math.min(...clip.tracks.map(track=>track.times[0]))
    // glTF 可让几十条轨道共用一个时间数组，必须每个数组仅调整一次。
    for(const times of new Set(clip.tracks.map(track=>track.times))){
      for(let k=0;k<times.length;k++)times[k]-=start
    }
    clip.resetDuration()
    const action=mixer.clipAction(clip)
    if(clip.name==='Jump'){
      action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true
    }
    actions[clip.name as Pace]=action
    action.setEffectiveWeight(clip.name==='Idle'?1:0).play()
  }
  const hem=model.getObjectByName('Hem')!,locks=model.getObjectByName('Locks')!,cape=model.getObjectByName('Cape')!
  const feet=['Foot_L','Foot_R'].map(n=>model.getObjectByName(n)!)
  const layers=[cape,hem,locks].map(bone=>({bone,base:bone.quaternion.clone()}))
  const local=new THREE.Vector3(),rot=new THREE.Quaternion()
  const keys=new Set<string>()
  const velocity=new THREE.Vector2()
  const target=new THREE.Vector2()
  let vertical=0,grounded=true,buffer=0,pace:Pace='Idle',stepClock=0
  let windPrevious=0,windLower=0
  const trail=light.uniforms.uTrail.value
  const fixed=review.has('review')&&review.has('time')
  if(fixed&&review.has('facing'))actor.rotation.y=Number(review.get('facing'))*Math.PI/180
  const allowed=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight']
  window.addEventListener('keydown',e=>{
    if(!allowed.includes(e.code)||e.ctrlKey||e.altKey||e.metaKey)return
    e.preventDefault()
    if(e.code==='Space'&&!e.repeat)buffer=.14
    keys.add(e.code)
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();buffer=0})

  /** 短步分段积分。在掉帧和急转时依然沿石块外沿滑行。 */
  function physics(dt:number){
    const p=actor.position
    const running=keys.has('ShiftLeft')||keys.has('ShiftRight')
    const speed=running?RUN:WALK
    target.set(
      Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),
      Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))
    ).normalize().multiplyScalar(speed)
    velocity.lerp(target,1-Math.exp(-dt*(grounded?17:5)))
    if(grounded&&buffer>0){vertical=LEAP;grounded=false;buffer=0}
    buffer=Math.max(0,buffer-dt)
    const x=THREE.MathUtils.clamp(p.x+velocity.x*dt,-REACH,REACH)
    const z=THREE.MathUtils.clamp(p.z+velocity.y*dt,-REACH,REACH)
    const next=field.resolve(x,z,p.y)
    // 紧贴边缘的碎石可能把解算点向外推几厘米。移动距离以最后实际落点为准。
    const toX=THREE.MathUtils.clamp(next.x,-REACH,REACH),toZ=THREE.MathUtils.clamp(next.z,-REACH,REACH)
    const distance=Math.hypot(toX-p.x,toZ-p.z)
    p.x=toX;p.z=toZ
    const floor=field.floor(p.x,p.z,p.y+.21)
    if(grounded&&p.y-floor>.197)grounded=false
    if(grounded)p.y=floor
    else {
      p.y+=vertical*dt-.5*GRAVITY*dt*dt
      vertical-=GRAVITY*dt
      if(p.y<=floor&&vertical<=0){p.y=floor;grounded=true;vertical=0}
    }
    if(target.lengthSq()>.01){
      const desired=Math.atan2(-target.x,-target.y)
      const angle=desired-actor.rotation.y
      actor.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*17))
    }
    return distance
  }

  /** 记录最近的落脚位置。只在有接触时压弯叶丛，跳起后留下短时回弹。 */
  function footprints(dt:number){
    stepClock+=dt
    for(let i=1;i<trail.length;i++)trail[i].w=Math.max(0,trail[i].w-dt*1.43)
    if(stepClock>.067){
      stepClock%=.067
      for(let i=trail.length-1;i>0;i--)trail[i].copy(trail[i-1])
    }
    const p=actor.position
    trail[0].set(p.x,p.y,p.z,grounded?1:0)
  }

  /** 附加摆动绕角色局部轴施加，使用父级逆旋转变换至当前骨的关节空间。 */
  function secondary(bone:THREE.Object3D,angle:number,side:number){
    bone.parent!.getWorldQuaternion(rot).invert()
    local.set(Math.cos(actor.rotation.y)*angle,0,-Math.sin(actor.rotation.y)*angle)
      .addScaledVector(UP,side).applyQuaternion(rot)
    const theta=local.length()
    if(theta>1e-5)bone.quaternion.premultiply(rot.setFromAxisAngle(local.normalize(),theta))
  }

  /** 在动画支撑脚下测量真实坡面，消除角色整体漂浮或双脚陷进石板的情况。 */
  function plantFeet(dt:number){
    const previous=model.position.y
    model.position.y=0
    let correction=-Infinity
    for(const foot of feet){
      foot.getWorldPosition(local)
      correction=Math.max(correction,field.floor(local.x,local.z,actor.position.y+.185)-local.y+.103)
    }
    const aim=grounded?THREE.MathUtils.clamp(correction,-.094,.102):0
    model.position.y=dt?THREE.MathUtils.damp(previous,aim,31,dt):aim
    // 获取真实脚踝而非角色中心，左右脚在支撑和腾空时会各自留下接触阴影。
    for(let k=0;k<2;k++){
      const sole=light.uniforms.uBoots.value[k]
      feet[k].getWorldPosition(sole)
      sole.y-=.103
      sole.x-=.046*Math.sin(actor.rotation.y)
      sole.z-=.046*Math.cos(actor.rotation.y)
    }
  }

  /** 四个动作连续混合，行走和奔跑按照实际速度校准步频。 */
  function update(dt:number,time:number){
    let distance=0
    for(let t=dt;t>0;t-=1/90)distance+=physics(Math.min(t,1/90))
    footprints(dt)
    const speed=dt?distance/dt:0
    let next:Pace=!grounded?'Jump':speed>2.24?'Run':speed>.18?'Walk':'Idle'
    if(fixed&&review.has('pose')&&review.get('pose')! in actions)next=review.get('pose') as Pace
    if(next!==pace){
      if(next==='Jump')actions.Jump.reset().play()
      if((next==='Walk'||next==='Run')&&(pace==='Walk'||pace==='Run')){
        actions[next].time=actions[pace].time/actions[pace].getClip().duration*actions[next].getClip().duration
      }
      pace=next
    }
    for(const [key,action] of Object.entries(actions)){
      const weight=key===pace?1:0
      action.setEffectiveWeight(dt?THREE.MathUtils.damp(action.weight,weight,16,dt):weight)
      if(fixed)action.time=time%action.getClip().duration
      if(key==='Walk'||key==='Run'){
        const ratio=speed/(key==='Walk'?WALK:RUN)
        action.timeScale=THREE.MathUtils.clamp(ratio,.64,1.6)
      }
    }
    // 先还原上帧附加风摆，避免夹持在最后一帧的动作持续累加偏转。
    for(const layer of layers)layer.bone.quaternion.copy(layer.base)
    mixer.update(dt)
    for(const layer of layers)layer.base.copy(layer.bone.quaternion)
    const breeze=windAt(actor.position,time,light)
    windPrevious=dt?THREE.MathUtils.damp(windPrevious,breeze,10,dt):breeze
    windLower=dt?THREE.MathUtils.damp(windLower,windPrevious,6,dt):breeze
    const direction=Math.cos(actor.rotation.y-.458)
    secondary(cape,-.086*windPrevious,.12*direction*windPrevious)
    secondary(hem,-.26*windLower-.049*Math.sin(time*3.7),.26*direction*windLower)
    secondary(locks,-.17*windPrevious+.04*Math.sin(time*3.1),.08*direction*windPrevious)
    plantFeet(dt)
  }
  return {actor,update,status:()=>({pace,grounded,vertical,heading:actor.rotation.y,velocity:velocity.toArray(),
    feetOffset:model.position.y,cycle:actions[pace].getClip().duration,phase:actions[pace].time})}
}
