// 读取 Blender 岩块并按镜头组织。所有静态石料共用一次绘制。
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {gate,heightAt,paving,slopeAt,localToField} from './land'
import {randomStream,SurfaceField} from './field'

/** 拼接后的向量属性依次存放色差、离地高度、石材分区和随机着色量。 */
export async function makeRuins(field:SurfaceField){
  const gltf=new GLTFLoader()
  const [entry,samples]=await Promise.all(['gate','stones'].map(key=>gltf.loadAsync('./models/'+key+'.glb')))
  const pieces:THREE.BufferGeometry[]=[]
  const rand=randomStream(2084)
  const up=new THREE.Vector3(0,1,0)

  /** 烘焙静态变换，以同一份顶点计算遮挡、落脚点和着色。 */
  function bake(mesh:THREE.Mesh,part:number){
    const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone()
    g.applyMatrix4(mesh.matrixWorld)
    const p=g.getAttribute('position'),col=g.getAttribute('color')
    const data=new Float32Array(p.count*4)
    const shade=(rand()-.5)*(part===1?.11:.066)
    for(let i=0;i<p.count;i++){
      data.set([col?col.getX(i):.9,p.getY(i)-heightAt(p.getX(i),p.getZ(i)),part,shade],i*4)
    }
    for(const key of Object.keys(g.attributes))if(!['position','normal'].includes(key))g.deleteAttribute(key)
    g.setAttribute('aPigment',new THREE.BufferAttribute(data,4))
    if(part<3)field.add(g,part===1)
    pieces.push(g)
  }

  entry.scene.position.set(gate.x,heightAt(gate.x,gate.z),gate.z)
  entry.scene.rotation.y=gate.yaw
  entry.scene.updateMatrixWorld()
  entry.scene.traverse(obj=>{
    if(obj instanceof THREE.Mesh){
      const accent=obj.material.name==='Recess'?0:1
      const kind=obj.userData.surface
      bake(obj,kind==='carving'?3+accent:kind==='crack'?5+accent:0)
    }
  })

  /** 铺石服从坡面法向。相邻几块土埋深度不同，以草和土遮掉过整齐的边。 */
  function place(key:string,x:number,z:number,w:number,h:number,d:number,yaw:number,offset:number,slab=false){
    const obj=samples.scene.getObjectByName(key) as THREE.Mesh
    obj.position.set(x,heightAt(x,z)+offset,z)
    obj.scale.set(w,h,d)
    obj.quaternion.setFromUnitVectors(up,slopeAt(x,z,.3))
    obj.rotateY(yaw)
    obj.updateMatrixWorld()
    bake(obj,slab?1:2)
  }
  paving.forEach(([x,z,w,d,a],i)=>{
    place('Path_0'+((i*5+4)%7),x,z,w,.255,d,a,-.056+rand()*.047,true)
  })

  /** 遗迹两侧、旧路和近景各自成组，留出无遮挡的大块草地。 */
  function pile(x:number,z:number,size:number,count:number){
    for(let j=0;j<count;j++){
      const k=j===0?1:.18+.61*rand()**2
      const r=j===0?0:(.56+1.32*rand())*size
      const a=rand()*6.283
      const w=size*k,h=w*(.38+rand()*.57),d=w*(.53+rand()*.54)
      place('Shale_0'+Math.floor(9*rand()),x+Math.cos(a)*r,z+Math.sin(a)*r*.71,w,h,d,a,.092*h)
    }
  }
  for(const [x,z,s,n] of [[-3.5,1.0,.69,8],[-4.6,-.65,.48,4],[2.41,1.62,.63,7],[5.61,.45,1.11,10],[6.4,-.65,.68,6],[-2.61,-1.3,.45,3]]){
    const p=localToField(x,z)
    pile(p.x,p.z,s,n)
  }
  pile(-10.72,4.23,.76,8)
  pile(-3.17,4.13,.29,5)
  pile(7.76,8.53,1.07,6)
  pile(-15.36,-7.9,.72,6)
  pile(15.6,-8.5,.89,9)
  // 可探索的外圈仍有疏落的岩群，密度远低于遗迹周围。
  for(let j=0;j<26;j++){
    const angle=rand()*6.283,r=18+rand()*10
    pile(Math.cos(angle)*r,Math.sin(angle)*r,.57+rand()*1.4,4+Math.floor(rand()*6))
  }
  const geometry=mergeGeometries(pieces)!
  geometry.computeBoundingSphere()
  return geometry
}
