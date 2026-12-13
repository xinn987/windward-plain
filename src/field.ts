// 靠近地面的真实石块和铺路石同时决定接触阴影、草根避让及人物落脚点。
import * as THREE from 'three'
import { heightAt } from './land'

/** 世界中心地表贴图，一格约 3 厘米。远离遗迹时自然回到普通草地。 */
export const MAP_METRES=64
const N=2048
const U=N/MAP_METRES
type Top={x:number,z:number,y:number,bx:number,bz:number,by:number,cx:number,cz:number,cy:number,inv:number}
type Support={minX:number,maxX:number,minZ:number,maxZ:number,high:number,top:Top[],outline:THREE.Vector2[],slab:boolean}

/** 可复现的采样序列，每个美术层有单独的种子。 */
export function randomStream(seed:number) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296}
}

/** 以投影轮廓而非轴对齐盒确定穿插范围，保留破口周围的负空间。 */
function hull(points:THREE.Vector2[]){
  const set=points.sort((a,b)=>a.x-b.x||a.y-b.y)
  const half=(values:THREE.Vector2[])=>{
    const result:THREE.Vector2[]=[]
    for(const p of values){
      while(result.length>1){
        const a=result[result.length-2],b=result[result.length-1]
        if((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)>.000001) break
        result.pop()
      }
      result.push(p)
    }
    result.pop()
    return result
  }
  return half(set).concat(half(set.reverse()))
}

/** 有符号距离。凸包逆时针，外侧为正，法向用于滑墙。 */
export function clearance(s:Support,x:number,z:number,output?:THREE.Vector2){
  let edge=-Infinity,ox=0,oz=0
  for(let i=0,j=s.outline.length-1;i<s.outline.length;j=i++){
    const a=s.outline[j],b=s.outline[i]
    const nx=b.y-a.y,nz=a.x-b.x
    const length=Math.sqrt(nx*nx+nz*nz)
    const value=((x-a.x)*nx+(z-a.y)*nz)/length
    if(value>edge){edge=value;ox=nx/length;oz=nz/length}
  }
  output?.set(ox,oz)
  return edge
}

/** 铺石表面通过重心坐标求高。即使石块发生了斜切和旋转，脚底也能贴合。 */
function surface(s:Support,x:number,z:number){
  let y=-Infinity
  for(const t of s.top) {
    const u=((x-t.x)*t.cz-(z-t.z)*t.cx)*t.inv
    const v=((z-t.z)*t.bx-(x-t.x)*t.bz)*t.inv
    if(u>=0 && v>=0 && u+v<=1)y=Math.max(y,t.y+t.by*u+t.cy*v)
  }
  return y
}

/** 在生成植被前建立一次静态地图，逐帧只需查询人物附近少数几块石头。 */
export class SurfaceField {
  private supports:Support[]=[]
  private upper:Support[]=[]
  private pixels=new Uint8Array(N*N*4)
  readonly texture=new THREE.DataTexture(this.pixels,N,N)
  constructor(){
    this.texture.magFilter=THREE.LinearFilter
    this.texture.minFilter=THREE.LinearMipmapLinearFilter
    this.texture.generateMipmaps=true
    this.texture.needsUpdate=true
  }

  /** 只记录可接近的实体，门楣的投影不会挡住门下的通道。 */
  add(g:THREE.BufferGeometry,slab:boolean){
    const p=g.getAttribute('position')
    const box=new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute)
    const c=box.getCenter(new THREE.Vector3())
    const overhead=box.min.y>heightAt(c.x,c.z)+1.75
    const points:THREE.Vector2[]=[]
    const top:Top[]=[]
    for(let i=0;i<p.count;i+=3){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
      const bx=p.getX(i+1)-x,bz=p.getZ(i+1)-z,by=p.getY(i+1)-y
      const cx=p.getX(i+2)-x,cz=p.getZ(i+2)-z,cy=p.getY(i+2)-y
      const det=bx*cz-cx*bz
      if(det<-.000001)top.push({x,z,y,bx,bz,by,cx,cz,cy,inv:1/det})
      for(let j=i;j<i+3;j++)points.push(new THREE.Vector2(p.getX(j),p.getZ(j)))
    }
    const s:Support={minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z,high:box.max.y,outline:hull(points),top,slab}
    if(overhead){this.upper.push(s);return}
    this.supports.push(s)
    this.paint(s,box.min.y-heightAt(c.x,c.z))
  }

  /** R 接地暗部，G 石板路苔色，B 根部避让，A 预留给植被边界。 */
  private paint(s:Support,elevation:number) {
    if(elevation>.56)return
    const radius=s.slab?.45:Math.min(.92,(s.maxX-s.minX)*.47)
    for(let iz=Math.max(0,Math.floor((s.minZ-radius)*U+N/2));iz<Math.min(N,(s.maxZ+radius)*U+N/2);iz++){
      for(let ix=Math.max(0,Math.floor((s.minX-radius)*U+N/2));ix<Math.min(N,(s.maxX+radius)*U+N/2);ix++){
        const x=(ix+.5-N/2)/U,z=(iz+.5-N/2)/U
        const d=clearance(s,x,z)
        if(d>radius)continue
        const k=4*(iz*N+ix)
        const ao=Math.max(0,1-Math.max(0,d)/radius)
        this.pixels[k]=Math.max(this.pixels[k],Math.round((s.slab?143:244)*ao*ao))
        if(s.slab)this.pixels[k+1]=Math.max(this.pixels[k+1],Math.round(255*ao))
        this.pixels[k+2]=Math.max(this.pixels[k+2],Math.round(255*Math.max(0,1-Math.max(0,d)/.40)))
        if(!s.slab)this.pixels[k+3]=Math.max(this.pixels[k+3],Math.round(255*ao))
      }
    }
  }

  /** 草尖在靠近硬边时缩短，埋入面内的草根直接剔除。 */
  cover(x:number,z:number){
    const ix=Math.floor(x*U+N/2),iz=Math.floor(z*U+N/2)
    return ix<0||ix>=N||iz<0||iz>=N?0:this.pixels[(iz*N+ix)*4+2]/255
  }

  /** 在水平面内沿石块轮廓滑行。脚高足以越过低矮石块时允许落在上面。 */
  resolve(x:number,z:number,feet:number,radius=.298) {
    const n=new THREE.Vector2()
    for(let pass=0;pass<3;pass++){
      for(const s of this.supports){
        if(s.slab||s.high<feet+.205||x<s.minX-radius||x>s.maxX+radius||z<s.minZ-radius||z>s.maxZ+radius)continue
        const d=clearance(s,x,z,n)
        if(d>=radius)continue
        const y=surface(s,x-n.x*(d+.135),z-n.y*(d+.135))
        if(Number.isFinite(y)&&y<feet+.205&&surface(s,x,z)<feet+.21)continue
        x+=n.x*(radius-d);z+=n.y*(radius-d)
      }
    }
    return {x,z}
  }

  /** 对于垂直截面，取玩家可够到的最高面。 */
  floor(x:number,z:number,limit=Infinity){
    let h=heightAt(x,z)
    for(const s of this.supports){
      if(x<s.minX||x>s.maxX||z<s.minZ||z>s.maxZ||s.high<h)continue
      const y=surface(s,x,z)
      if(y<=limit)h=Math.max(h,y)
    }
    return h
  }
  /** 门楣也是附生植被的着床点，独立查询以保留其下方的通路。 */
  anchor(x:number,z:number,estimate:number){
    let h=this.floor(x,z,estimate+.29)
    for(const s of this.upper){
      if(x<s.minX||x>s.maxX||z<s.minZ||z>s.maxZ||s.high<h)continue
      const y=surface(s,x,z)
      if(y<=estimate+.29)h=Math.max(h,y)
    }
    return h
  }
}
