// 通过 Chrome 的真实键盘和滚轮输入穿过石门，独立验证碰撞、动作、跟随和跳跃。
import {openBrowser,openPage,loadScene} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const [base='http://127.0.0.1:5173',folder='.review']=process.argv.slice(2)
await mkdir(folder,{recursive:true})
const browser=await openBrowser()
try{
  const {page,errors}=await openPage(browser,1366,768)
  const info=()=>page.evaluate(()=>window.plainReview.info())
  /** 截图时记录世界中的位置，供失败后定位。 */
  async function frame(name){
    const data=await info()
    console.log(name,data.pace,data.player.map(v=>v.toFixed(3)),data.target.map(v=>v.toFixed(3)),data.grounded)
    await page.screenshot({path:folder+'/'+name+'.png'})
    return data
  }
  /** 等待通过目标坐标，减少高低刷新率设备下测试的差异。 */
  async function reach(axis,value,sign=1){
    await page.waitForFunction(([axis,value,sign])=>sign*(window.plainReview.info().player[axis]-value)>=0,[axis,value,sign],{timeout:6500})
  }
  const key=page.keyboard
  await loadScene(page,base,'')
  await key.down('d')
  await reach(0,-4.64)
  const walk=await frame('walk')
  assert.equal(walk.pace,'Walk')
  await key.down('Shift')
  await reach(0,-3.8)
  await key.press('Space')
  await page.waitForFunction(()=>window.plainReview.info().vertical>0&&window.plainReview.info().vertical<1.1)
  const jump=await frame('leap')
  assert.equal(jump.pace,'Jump')
  assert.ok(!jump.grounded)
  await reach(0,-.56)
  await key.down('w')
  await reach(0,1)
  const run=await frame('run')
  assert.equal(run.pace,'Run')
  assert.ok(run.grounded)
  await reach(0,3.92)
  await key.up('d')
  await reach(2,-1.98,-1)
  await key.up('w')
  await key.up('Shift')
  await page.waitForTimeout(490)
  const gate=await frame('passage')
  assert.ok(gate.player[0]>3.55&&gate.player[0]<4.88)
  await page.mouse.wheel(0,-565)
  await page.waitForTimeout(1180)
  await frame('close')
  await key.down('a')
  await page.waitForTimeout(930)
  const impact=await frame('abutment')
  assert.ok(impact.player[0]>3.21)
  await key.up('a')
  await key.down('d')
  await reach(0,4.32)
  await key.up('d')
  await key.down('w')
  await key.down('Shift')
  await reach(2,-5.82,-1)
  await frame('behind')
  await reach(2,-10.5,-1)
  await key.up('w')
  await key.up('Shift')
  await page.waitForTimeout(720)
  const far=await frame('follow')
  assert.ok(far.target[2]<-5.9)
  assert.equal(far.pace,'Idle')
  assert.deepEqual(errors,[])
} finally {await browser.close()}
