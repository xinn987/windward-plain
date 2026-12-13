// 摄影机保留灰模对比后的正交首帧，按可见范围边缘给角色留出提前量。
import * as THREE from 'three'
import type {Sunlight} from './sun'
import {gate,heightAt,localToField} from './land'

const FRAME=7.62
const PITCH=41*Math.PI/180
const HOME=new THREE.Vector3(0,1.75,-.82)
const DESKTOP=16/9
// 断楣左后角是主轮廓最高处。将它投影到视平面，作为近景保留上方留白的参考。
const crown=localToField(-2.74,-.68)
const ROOF=(heightAt(gate.x,gate.z)+4.81)*Math.cos(PITCH)-crown.z*Math.sin(PITCH)

/** 使用实际画幅调节取景，略窄的窗口仍可看到石门及旅人。 */
export class View {
  camera=new THREE.OrthographicCamera(-10,10,10,-10,.1,160)
  target=HOME.clone()
  private goal=HOME.clone()
  private guide=HOME.clone()
  private subject=HOME.clone()
  private zoom=1
  private desired=1
  private offset:number
  private halfH=FRAME
  private halfW=FRAME*DESKTOP
  private bearing:number
  constructor(private light:Sunlight,angle=0){
    this.bearing=angle*Math.PI/180
    this.offset=HOME.y-heightAt(HOME.x,HOME.z)
    this.resize()
    window.addEventListener('wheel',e=>{
      e.preventDefault()
      const delta=e.deltaMode===1?e.deltaY*18:e.deltaY
      this.desired=THREE.MathUtils.clamp(this.desired*Math.exp(-delta*.0014),.75,2.65)
    },{passive:false})
  }
  /** 记录窗口的半长与半高，不随屏幕像素密度改变世界中的人物比例。 */
  resize(){
    const aspect=innerWidth/innerHeight
    this.halfH=FRAME*Math.max(1,Math.min(1.86,1.56/aspect))
    this.halfW=aspect*this.halfH
  }
  /** 美术检查专用定点机位，近看资产接地和穿插。 */
  inspect(x:number,y:number,z:number,magnification:number){
    this.target.set(x,y,z)
    this.goal.copy(this.target)
    this.zoom=this.desired=magnification
  }
  /** 角色位于舒适区时摄影机静止，超出后使用阻尼跟随。 */
  update(position:THREE.Vector3,dt:number){
    this.zoom=THREE.MathUtils.damp(this.zoom,this.desired,6.9,dt)
    const w=this.halfW/this.zoom,h=this.halfH/this.zoom
    const a=Math.sin(PITCH),b=Math.cos(PITCH)
    const dx=position.x-this.goal.x
    const ground=heightAt(position.x,position.z)
    const dy=(this.goal.y-ground-.85)*b+(position.z-this.goal.z)*a
    // 远景的位置与放大分开记录。原地拉近再还原时，可以重新看到最初的构图。
    const focus=THREE.MathUtils.smoothstep(this.zoom,1.,2.04)
    const width=this.halfW*.58/Math.min(this.zoom,1),height=this.halfH*.591/Math.min(this.zoom,1)
    this.goal.x+=dx-THREE.MathUtils.clamp(dx,-width,width)
    this.goal.z+=(dy-THREE.MathUtils.clamp(dy,-height,height))*.75
    this.goal.y=heightAt(this.goal.x,this.goal.z)+this.offset
    // 放大时把人物带回画心。跟随地形高度，不因跳跃上下抖动。
    const near=1-THREE.MathUtils.smoothstep(Math.hypot(position.x-gate.x,position.z-gate.z),2.55,7.25)
    this.subject.set(position.x-.47*near,ground+1.,position.z)
    this.guide.lerpVectors(this.goal,this.subject,focus)
    // 门下取景让出一点前方空间，优先保住断楣。很近时仍确保脚下留白。
    const top=ROOF-this.guide.y*b+this.guide.z*a
    const foot=(this.guide.y-ground)*b+(position.z-this.guide.z)*a
    const lift=near*THREE.MathUtils.clamp(top-.84*h,0,Math.max(0,.72*h-foot))
    this.guide.y+=lift*b
    this.guide.z-=lift*a
    this.target.lerp(this.guide,1-Math.exp(-(6+focus*1.7)*dt))
    this.camera.position.set(43*b*Math.sin(this.bearing),43*a,43*b*Math.cos(this.bearing)).add(this.target)
    Object.assign(this.camera,{left:-w,right:w,bottom:-h,top:h})
    this.camera.lookAt(this.target)
    this.camera.updateProjectionMatrix()
    this.light.uniforms.uEye.value.copy(this.camera.position)
    this.light.uniforms.uLook.value.copy(this.target)
    this.light.uniforms.uZoom.value=this.zoom
  }
}
