// 世界坐标采用 Three.js 的 Y 向上，+Z 指向首帧下沿。地形、草根和物理共用高度。
import * as THREE from 'three'

/** 椭圆状坡体，保证边界以连续曲率过渡。 */
export function dome(x:number,z:number,cx:number,cz:number,rx:number,rz:number) {
  return Math.exp(-(((x-cx)/rx)**2+((z-cz)/rz)**2))
}

/** 从近坡到门后缓慢抬升，道路穿过鞍部，左右留出更高的起伏。 */
export function heightAt(x:number,z:number) {
  return 0.33*Math.sin(x*.24+z*.085)+.33*Math.cos(z*.27-x*.11)
    +1.36*dome(x,z,5.1,-4.8,5.6,4.7)+2.41*dome(x,z,-11,-5.7,7.6,5)
    +1.55*dome(x,z,11.5,7.5,5.7,5.5)+.62*dome(x,z,-9,6,4,5)
    +1.54*dome(x,z,-5.4,-10.6+.29*x,8.8,2.9)
    -1.42*dome(x,z,7.6,-11.79+.36*x,8.4,2.75)
    +.82*dome(x,z,-13,3.8+.41*x,5.96,2.8)
    -.39*dome(x,z,-3,2.8,3,5)+.15*Math.sin(.46*x+.7*z)+.06*Math.sin(.67*x-.32*z)
    +.7*Math.sin(-.13*z-.03*x)
}

/** 同一高度函数的中心差分，向坡外的法向用于放置物体。 */
export function slopeAt(x:number,z:number,h=.09) {
  return new THREE.Vector3(heightAt(x-h,z)-heightAt(x+h,z),2*h,heightAt(x,z-h)-heightAt(x,z+h)).normalize()
}

/** 高度场延伸至摄像机最远位置以外，画布范围内没有可见边界。 */
export function meadowGeometry(size=106,segments=430) {
  const g=new THREE.PlaneGeometry(size,size,segments,segments)
  g.rotateX(-Math.PI/2)
  const p=g.getAttribute('position')
  for(let i=0;i<p.count;i++)p.setY(i,heightAt(p.getX(i),p.getZ(i)))
  g.computeVertexNormals()
  return g
}

/** 固定首帧的造景坐标，石门轴线向右下微斜。 */
export const gate={x:4.25,z:-2.18,yaw:-.38}
export const spawn={x:-5.25,z:3.52}
/** 沿旧路中心线散布的铺石组，越靠近门越稀疏。 */
export const paving=[
  [-11,10.4,2.2,1.11,.27],[-9.7,9.1,2.26,1.04,.49],[-8.15,8.6,1.13,.65,.72],[-9.18,7.75,1.72,1.24,.57],
  [-8.29,6.42,1.17,.89,.57],[-7.17,6.92,.85,.57,.84],[-7.12,5.71,1.28,.74,.67],[-6.1,4.8,.84,.62,.99],
  [-5.28,3.51,1.43,1.04,.57],[-4.04,3.19,.82,.88,.43],[-4.29,2.3,1.23,.79,.41],
  [-2.73,1.95,1.32,1.13,.22],[-1.97,1.06,.9,.44,.5],[-.28,.88,1.1,.65,.28],[1.22,-.24,.69,.46,.5],
]
/** 相机走向不依赖石门建模原点。 */
export function localToField(x:number,z:number) {
  const c=Math.cos(gate.yaw),s=Math.sin(gate.yaw)
  return {x:gate.x+c*x+s*z,z:gate.z-s*x+c*z}
}
