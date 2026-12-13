// 沿同一条路线复查不同缩放下的画幅、门楣遮挡和探索区边缘，方便逐版比较。
import {openBrowser,openPage,loadScene} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const [base='http://127.0.0.1:5173',out='.review/framing',size='1280x720',scope='gate']=process.argv.slice(2)
const [width,height]=size.split('x').map(Number)
await mkdir(out,{recursive:true})
const browser=await openBrowser()
try{
  const {page,errors}=await openPage(browser,width,height)
  await loadScene(page,base,'step=1')
  const key=page.keyboard
  const pressed=new Set()
  /** 将相同的键盘输入分成 50 毫秒的小段，保留自然加减速和真实碰撞。 */
  async function hold(keys,frames=1){
    for(const k of pressed)if(!keys.includes(k)){await key.up(k);pressed.delete(k)}
    for(const k of keys)if(!pressed.has(k)){await key.down(k);pressed.add(k)}
    return page.evaluate(n=>{
      for(let i=0;i<n;i++)window.plainReview.step(.05)
      return window.plainReview.info()
    },frames)
  }
  /** 滚轮事件由浏览器异步送达，前后各用一帧同步。 */
  async function wheel(units){
    await page.mouse.wheel(0,units)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    return hold([],27)
  }
  /** 保留原图和小样，以便同时判断构图和材质。 */
  async function save(name){
    const info=await page.evaluate(()=>window.plainReview.info())
    console.log(name,info.player.map(v=>v.toFixed(2)),info.target.map(v=>v.toFixed(2)),+info.time.toFixed(2))
    const data=await page.screenshot({path:out+'/'+name+'.png'})
    await sharp(data).resize(480).png().toFile(out+'/'+name+'-small.png')
    return info
  }
  if(scope==='gate'){
    await hold(['Shift','d'],28)
    await hold(['Shift','w','d'],35)
    await hold(['Shift','w'],7)
    await hold([],14)
    const at=await save('gate')
    assert.ok(at.player[0]>3.65&&at.player[0]<4.8)
    await wheel(-329)
    await save('medium')
    await wheel(-236)
    await save('close')
    await wheel(-261)
    await save('near')
    await wheel(290)
    await hold(['Shift','w'],22)
    await save('pass')
    await hold(['Shift','w'],5)
    await save('lintel')
    await hold(['Shift','a'],10)
    await hold([],12)
    await save('hidden')
    await hold(['Shift','s'],9)
    await hold([],10)
    await save('pillar')
    await hold(['a'],12)
    await hold([],8)
    await save('side')
    await wheel(410)
    await save('distant')
  }else if(scope==='travel'){
    await wheel(-340)
    await save('start')
    await wheel(-410)
    await save('boots')
    await hold(['s','Shift'],26)
    await save('front')
    await hold(['s','Shift'],75)
    await hold([],14)
    await save('south')
    await hold(['a','Shift'],97)
    await hold([],14)
    await save('corner')
    await wheel(1100)
    await save('corner-far')
    await hold(['w','Shift'],241)
    await hold([],16)
    await save('north')
    await hold(['d','Shift'],240)
    await hold([],16)
    await save('east')
  }else throw Error('未知路线')
  assert.deepEqual(errors,[])
} finally {await browser.close()}
