// 残门上的常春藤、野蕨和几丛野花。植物由折叶、茎和花冠的真实三角面组成。
import * as THREE from 'three'
import {gate,heightAt,localToField} from './land'
import {randomStream,SurfaceField} from './field'
import type {Sunlight} from './sun'
import air from './shaders/air.glsl?raw'
import shade from './shaders/shade.glsl?raw'

const V=THREE.Vector3
type Point=THREE.Vector3
const up=new V(0,1,0)

/** 花和藤都响应同一个风头，悬垂叶片位移比自由草叶小。 */
const vertex=`
  attribute vec4 aTone;
  varying vec3 vColor,vWorld;
  void main(){
    vec3 wind=breeze(position.xz);
    vec3 p=position;
    p.xz+=vec2(.91,-.4)*aTone.a*(.19+.79*wind.x+.32*wind.y);
    p.y+=.05*aTone.a*sin(2.6*uTime+position.x*2.+position.z*1.7);
    // 高草、花茎和叶片也会让开脚步，使用与实例草相同的衰减历史。
    if(distance(position.xz,uHero.xz)<4.3){
      vec3 shift=vec3(0.);
      float pressed=0.;
      for(int i=0;i<10;i++){
        vec3 d=position-uTrail[i].xyz;
        float force=(1.-smoothstep(.08,.42,length(d.xz)))*uTrail[i].w;
        force*=smoothstep(.01,.21,d.y)*(1.-smoothstep(.58,.91,d.y));
        if(force>pressed){
          shift=vec3(d.x,-.57*d.y,d.z);
          pressed=force;
        }
      }
      p+=pressed*shift;
    }
    vColor=aTone.rgb;
    vWorld=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`
const fragment=`
  varying vec3 vColor,vWorld;
  void main(){
    float sun=skyLight(vWorld);
    float lit=silhouette(vWorld,vec3(0,1,0));
    vec3 cool=vColor*vec3(.4,.6,.71)+vec3(.02,.087,.135);
    vec3 ink=mix(cool,vColor,lit*sun);
    gl_FragColor=vec4(aerial(ink,vWorld),1.);
  }
`

/** 与可见几何复用完全相同的摆动，防止地表投影留在无风时的位置。 */
export function leafDepth(light:Sunlight){
  return new THREE.ShaderMaterial({uniforms:light.uniforms,vertexShader:air+vertex,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}',side:THREE.DoubleSide,colorWrite:false})
}

/** 批量收集带色三角面，整个植被层仅需一次调用。 */
class Leaves {
  constructor(private field:SurfaceField){}
  pos:number[]=[]
  tones:number[]=[]
  rand=randomStream(32604)
  /** 输入色板值为最终显示空间，避免重复校正。 */
  point(p:Point,color:number,brightness:number,amp:number){
    this.pos.push(p.x,p.y,p.z)
    this.tones.push((color>>16)/255*brightness,((color>>8)&255)/255*brightness,(color&255)/255*brightness,amp)
  }
  /** 统一的条带茎，头尾两端可单独指定风的振幅。 */
  stem(a:Point,b:Point,width:number,color:number,amp=0,end=amp){
    const tangent=b.clone().sub(a)
    const n=tangent.cross(new V(0,.69,.72)).normalize().multiplyScalar(width)
    const a0=a.clone().add(n),a1=a.clone().sub(n),b0=b.clone().add(n),b1=b.clone().sub(n)
    this.point(a0,color,.78,amp);this.point(b0,color,1,end);this.point(b1,color,1,end)
    this.point(a0,color,.78,amp);this.point(b1,color,1,end);this.point(a1,color,.78,amp)
  }
  /** 尖卵形折叶，主脉和向光的叶肩单独提亮。 */
  blade(a:Point,b:Point,side:Point,width:number,color:number,amp:number,end=amp,curve=.35){
    const t=b.clone().sub(a).normalize()
    const lateral=side.clone().addScaledVector(t,-side.dot(t)).normalize().multiplyScalar(width)
    const normal=t.clone().cross(lateral).normalize()
    if(normal.y+.7*normal.z<0)normal.negate()
    const peak=a.clone().lerp(b,.43).addScaledVector(normal,curve*width)
    for(const s of [-1,1]){
      const joint=a.clone().lerp(b,.26).addScaledVector(lateral,s*.92)
      const edge=a.clone().lerp(b,.61).addScaledVector(lateral,s*.71)
      const v=s===1?.92:1.04
      const half=amp*.6+end*.4
      this.point(a,color,.77*v,amp);this.point(joint,color,.94*v,half);this.point(peak,color,1.09*v,half)
      this.point(peak,color,1.09*v,half);this.point(joint,color,.94*v,half);this.point(edge,color,v,half)
      this.point(peak,color,1.09*v,half);this.point(edge,color,v,half);this.point(b,color,1.1*v,end)
    }
  }
  /** 制作带不对称分枝的藤蔓，偶尔越过一段没有叶子的空隙。 */
  ivy(x:number,y:number,z:number,length:number,lean:number,scale:number){
    const rand=this.rand
    const level=heightAt(gate.x,gate.z)
    const pt=(i:number)=>{
      const p=localToField(x+i*lean+.061*Math.sin(8*i+.2)+.033*Math.sin(13*i+1.5),z+.066*i+.033*Math.sin(8*i))
      return new V(p.x,level+y-i*length,p.z)
    }
    let prev=pt(0)
    // 让最上方的木质枝条从石缝弯折到外沿，避开悬空断头。
    const hook=localToField(x,z-.254)
    const levelAt=this.field.anchor(hook.x,hook.z,level+y)
    const root=new V(hook.x,levelAt-.036,hook.z)
    const bend=root.clone().lerp(prev,.38)
    bend.y=Math.max(prev.y,levelAt)+.025
    this.stem(root,bend,.017,0x719336)
    this.stem(bend,prev,.017,0x719336)
    this.blade(bend,prev.clone().add(new V(.095,.025,0)),new V(1,0,0),.082,0x87ae37,0,.012)
    const steps=Math.max(5,Math.ceil(length/(scale*.073)))
    for(let k=1;k<=steps;k++){
      const i=k/steps,at=pt(i),motion=.015+i*i*.069
      this.stem(prev,at,.012*scale,0x638342,motion-.007,motion)
      prev=at
      if(rand()<.14)continue
      const s=(k%2===0?-1:1),r=scale*(.66+rand()*.5)*(1-i*.38)
      const dest=at.clone().add(new V(s*(.105+.094*rand())*r,-(.078+rand()*.154)*r,(.13*rand()+.04*s)*r))
      const tone=rand()*.76+(1-i)*.39
      const color=tone>.89?0xb3c837:tone>.66?0x8bb42d:tone>.41?0x619b34:0x468338
      this.blade(at,dest,new V(1,-.22*s,.31),.112*r,color,motion,motion+.018)
    }
  }
  /** 水平石沿的成丛小叶，不在门楣正中平均排布。 */
  crown(x:number,y:number,z:number,radius:number,size:number,count:number){
    const rand=this.rand
    const level=heightAt(gate.x,gate.z)
    for(let j=0;j<count;j++){
      const theta=rand()*6.283,r=radius*Math.sqrt(rand())
      const a=localToField(x+Math.cos(theta)*r,z+Math.sin(theta)*r*.72)
      const seat=this.field.anchor(a.x,a.z,level+y)
      if(Math.abs(seat-level-y)>.23)continue
      const root=new V(a.x,seat-.014,a.z)
      const h=(rand()*.45+.65)*size
      const dir=theta+2.75*(rand()-.5)
      const tip=root.clone().add(new V(Math.cos(dir)*h,h*(.47+rand()*.67),Math.sin(dir)*h))
      const color=rand()>.56?0x97b72c:rand()>.5?0x659928:0x799a1d
      this.blade(root,tip,new V(-Math.sin(dir),0,Math.cos(dir)),h*.4,color,.003,.037,.53)
    }
  }

  /** 从岩石根部朝外弯曲的野蕨，靠近地面的叶片以冷色打底。 */
  fern(x:number,z:number,size:number,count:number){
    const rand=this.rand
    const root=new V(x,heightAt(x,z)-.02,z)
    for(let i=0;i<count;i++){
      const theta=i*2.399+rand()*.31
      const h=size*(rand()*.5+.67)
      const dir=new V(Math.sin(theta),0,Math.cos(theta))
      const side=new V(dir.z,0,-dir.x)
      const loc=(k:number)=>root.clone().addScaledVector(dir,k*h*(.44+k*.49)).addScaledVector(up,h*(1.92*k-1.23*k*k))
      const tone=rand()>.59?0x8db737:rand()>.42?0x5c9e36:0x408e42
      for(let n=0;n<9;n++){
        const t=n/9,p=loc(t),q=loc((n+1)/9)
        const motion=t*t*.145*h
        this.stem(p,q,.013*h,tone,motion,motion+.017*h)
        if(n<2)continue
        for(const sign of [-1,1]){
          const k=(1.07-t)*h
          const end=p.clone().addScaledVector(dir,h*.16).addScaledVector(side,sign*.39*k).addScaledVector(up,(rand()-.74)*.09*h)
          this.blade(p,end,dir,.047*h,tone,motion,motion+.018*h)
        }
      }
      this.blade(loc(.81),loc(1.08),side,.064*h,tone,.12*h,.15*h)
    }
  }

  /** 燕麦草从同一根分出几片长叶和一两支淡色穗头。 */
  oats(x:number,z:number,h:number,seed:boolean){
    const rand=this.rand
    if(this.field.cover(x,z)>.35)return
    const root=new V(x,heightAt(x,z)-.02,z)
    const color=rand()>.45?0x9bbe36:rand()>.55?0x71a737:0x5b983b
    for(let i=0;i<7;i++){
      const theta=i*2.4+.83*rand()
      const length=h*(.49+rand()*.48)
      const q=new V(Math.sin(theta),0,Math.cos(theta))
      const top=root.clone().addScaledVector(q,(.27+.41*rand())*h).addScaledVector(up,length)
      top.x+=h*.17
      const side=new V(q.z,.27*rand(),-q.x)
      this.blade(root,top,side,.035*h+rand()*.026,color,0,.37*length,1.5)
    }
    if(!seed)return
    const k=h*(1.12+.24*rand()),lean=.18+rand()*.31
    const mid=root.clone().add(new V(h*.064,.56*k,0))
    const tip=root.clone().add(new V(h*lean,k,-h*.18))
    this.stem(root,mid,.012,0x80a43e,0,.092)
    this.stem(mid,tip,.009,0xcbc557,.092,.34*h)
    const end=tip.clone().add(new V(.084,k*.123,-h*.055))
    this.blade(tip,end,new V(1,0,.5),.021,rand()<.4?0xffec9b:0xe6d675,h*.34,h*.4)
  }
  /** 不规则五瓣小花，淡黄色花盘稍高于花冠。 */
  flower(x:number,z:number,h:number,radius:number,warm:boolean){
    if(this.field.cover(x,z)>.28)return
    const rand=this.rand
    const root=new V(x,heightAt(x,z),z)
    const arch=rand()*Math.PI*2
    const top=root.clone().add(new V(h*(.13+.20*Math.sin(arch)),h,h*(.19*Math.cos(arch)-.085)))
    const mid=root.clone().lerp(top,.41+rand()*.21)
    mid.x-=.026*rand()
    this.stem(root,mid,.0069,0x719d4a,0,h*.05)
    this.stem(mid,top,.0054,0x91b54e,h*.05,h*.23)
    for(const s of [-1,1]){
      const lean=arch+s*.91
      const p=root.clone().lerp(mid,.46+.53*rand())
      const tip=p.clone().add(new V(Math.sin(lean)*.091,.049+rand()*.069,Math.cos(lean)*.097))
      this.blade(p,tip,new V(Math.cos(lean),0,-Math.sin(lean)),.026,0x80ad34,h*.04,h*.116)
    }
    const phase=rand()*3.14
    const petals=warm?0xffcb36:0xfff9d9
    const t=h*.23
    for(let j=0;j<5;j++){
      const a=j*1.25663+phase
      const tip=top.clone().add(new V(Math.cos(a)*radius,radius*(.28+rand()*.48+.23*Math.cos(a+arch)),Math.sin(a)*radius))
      this.blade(top,tip,new V(Math.sin(a),0,-Math.cos(a)),radius*.43,petals,t,t,.36)
      const p=top.clone().add(new V(Math.cos(a)*radius*.43,radius*.29,Math.sin(a)*radius*.43))
      const q=top.clone().add(new V(Math.cos(a+1.257)*radius*.43,radius*.29,Math.sin(a+1.257)*radius*.43))
      this.point(p,0xffbd39,1,t);this.point(q,0xffbd39,1,t);this.point(top.clone().addScaledVector(up,radius*.52),0xffe476,1,t)
    }
  }
  /** 将所有顶点一次上传，动画由顶点着色器完成。 */
  finish(light:Sunlight){
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3))
    g.setAttribute('aTone',new THREE.Float32BufferAttribute(this.tones,4))
    const mat=new THREE.ShaderMaterial({uniforms:light.uniforms,vertexShader:air+vertex,
      fragmentShader:air+shade+fragment,side:THREE.DoubleSide})
    return new THREE.Mesh(g,mat)
  }
}

/** 上部仅点缀残缺门楣的一侧，下部避开可步行的中间通道。 */
export function makeFlora(field:SurfaceField,light:Sunlight){
  const a=new Leaves(field)
  a.crown(-2.52,4.81,.36,.43,.229,102)
  a.crown(-1.95,4.79,.54,.225,.125,40)
  a.crown(-.15,4.625,.392,.17,.114,29)
  a.ivy(-2.66,4.838,.827,1.66,.045,1.12)
  a.ivy(-2.51,4.807,.84,.91,.135,.96)
  a.ivy(-2.28,4.817,.878,.67,.365,.74)
  a.ivy(-1.94,4.757,.845,.46,.22,.62)
  a.ivy(-2.836,4.711,.58,1.142,-.24,.89)
  a.ivy(-.07,4.616,.794,.69,.119,.63)
  a.ivy(3.12,1.14,.449,.93,.081,1.04)
  a.ivy(3.38,1.15,.46,.69,.28,.92)
  a.crown(3.197,1.165,.17,.285,.176,53)
  a.crown(-3.35,.55,.27,.25,.154,43)
  for(const [x,z,s,n] of [[-3.36,.7,.81,8],[-3.88,.92,.55,5],[-2.75,1.18,.45,7],[-5.02,.05,.47,6],
    [2.23,1.37,.64,7],[3.75,1.94,.73,9],[4.16,1.08,.84,6],[5.46,1.12,.92,10],[6.17,.42,.55,5]]){
    const p=localToField(x,z)
    a.fern(p.x,p.z,s,n)
  }
  a.fern(-10.41,4.43,.74,7)
  a.fern(-11.25,4.49,.51,8)
  a.fern(7.41,8.47,.74,7)
  const rand=randomStream(9857)
  // 穗子主要落在近坡、道路转折及阴影的边缘，留出大面积的中景。
  for(const [x,z,rx,rz,h,n] of [[-11.36,5.48,2.68,1.72,.62,68],[-10.2,2.9,1.8,.74,.54,21],
      [-6.78,3.52,1.21,.65,.47,18],[-3.35,4.39,1.22,.68,.44,17],
      [-.39,-1.41,1.64,.59,.51,24],[1.53,-.75,.93,.51,.47,12],[2.16,.18,.91,.34,.51,9],
      [9.46,2.02,1.78,.83,.57,38],[11.86,1.14,1.21,.64,.51,12],
      [6.46,8.64,2.27,1.17,.7,62],[10.12,8.79,1.7,.78,.53,23],
      [-10.67,-5.67,1.77,.42,.38,16],[15.52,-11.57,1.24,.8,.31,14]]){
    for(let n0=0;n0<n;n0++){
      const t=rand()*6.283,f=Math.sqrt(rand())
      const px=x+Math.cos(t)*f*rx,pz=z+Math.sin(t)*f*rz
      a.oats(px,pz,h*(.73+rand()*.4),rand()<.38)
    }
  }
  // 两处野花，一处在旅人身旁，另一处靠近石门左侧的坡脚。
  for(const [x,z,rx,rz,n] of [[-6.88,3.5,1.14,.57,22],[-7.9,4.17,.58,.42,8],
      [.34,-1.61,1.02,.47,15],[1.48,-.87,.47,.38,6]]){
    for(let k=0;k<n;k++){
      const t=rand()*6.28,d=Math.sqrt(rand())
      a.flower(x+Math.cos(t)*d*rx,z+Math.sin(t)*d*rz,.31+rand()*.23,.043+.045*rand(),rand()<.22)
    }
  }
  return a.finish(light)
}
