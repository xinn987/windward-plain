// 通过 Chrome 依次渲染网页画布。前段展示固定机位，后段通过真实键盘事件走向石门。
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {dirname} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {openBrowser,openPage,loadScene} from './browser.mjs'
import assert from 'node:assert/strict'

const [base='http://127.0.0.1:4173',file='gallery/windward.mp4',resolution='1920x1080',rate='30',span='46']=process.argv.slice(2)
const [w,h]=resolution.split('x').map(Number)
const fps=Number(rate)
const seconds=Number(span)
await mkdir(dirname(file),{recursive:true})
const browser=await openBrowser()
const encoder=spawn('python',['-X','utf8','tools/encode.py',file,String(w),String(h),String(fps)],{stdio:['pipe','inherit','inherit'],windowsHide:true})
const done=once(encoder,'close')
try {
  const {page,errors}=await openPage(browser,w,h)
  await loadScene(page,base,'step=1')
  const key=page.keyboard
  let phase=0
  let previous
  let scroll=0
  for(let i=0;i<Math.round(seconds*fps);i++){
    const t=i/fps
    // 从第 36 秒起步，在真实地形上奔跑、跳跃，并停在两根石柱之间。
    if(t>=36.2&&phase===0){await key.down('d');phase++}
    if(t>=37.67&&phase===1){await key.down('Shift');phase++}
    if(t>=37.78&&phase===2){await key.press('Space');phase++}
    if(phase===3&&previous?.player[0]>=-.59){await key.down('w');phase++}
    if(phase===4&&previous?.player[0]>=3.92){await key.up('d');phase++}
    if(phase===5&&previous?.player[2]<=-1.99){
      await key.up('w');await key.up('Shift');phase++
    }
    // 以分段滚轮事件缓入，给收尾的近景留出静止观看时间。
    if(phase===6&&t>=41.11){
      const progress=Math.min(1,(t-41.11)/2.75)
      const next=Math.round(458*progress*progress*(3-2*progress))
      if(next>scroll){
        await page.mouse.wheel(0,scroll-next)
        scroll=next
      }
      if(progress===1)phase++
    }
    const result=await page.evaluate(dt=>{
      const live=window.plainReview
      live.step(dt)
      return {state:live.info(),buffer:document.querySelector('canvas').toDataURL('image/png').split(',')[1]}
    },i===0?0:1/fps)
    previous=result.state
    const png=Buffer.from(result.buffer,'base64')
    const length=Buffer.alloc(4)
    length.writeUInt32LE(png.length)
    encoder.stdin.write(length)
    if(!encoder.stdin.write(png))await once(encoder.stdin,'drain')
    if(i%(fps*5)===0||i===Math.round(seconds*fps)-1)console.log('场景秒数',t.toFixed(2),previous.pace,previous.player.map(v=>v.toFixed(2)))
  }
  if(seconds>=45)assert.equal(phase,7)
  assert.deepEqual(errors,[])
} finally {
  encoder.stdin.end()
  await browser.close()
  const [status]=await done
  assert.equal(status,0,'编码器退出异常，请检查本机 Python 和 PyAV')
}
