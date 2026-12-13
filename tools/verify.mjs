// 生产预览验收：浏览器实时 RAF、资源加载、固定机位云影、不同尺寸及缩略图。
import {openBrowser,openPage,loadScene} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {performance} from 'node:perf_hooks'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import os from 'node:os'

const [base='http://127.0.0.1:4173',out='gallery']=process.argv.slice(2)
await mkdir(out,{recursive:true})
const browser=await openBrowser()
const result={browser:browser.version(),os:os.type()+' '+os.release(),cpu:os.cpus()[0].model,
    mode:'Headless Chrome / ANGLE D3D11 / deviceScaleFactor 1',views:[],shots:[]}

/** 以实际墙钟计算平均帧率，并列出帧间隔中位数与较慢的长尾。 */
function stats(samples,wall,count){
  const values=samples.slice().sort((a,b)=>a-b)
  const percentile=p=>Number(values[Math.floor(p*(values.length-1))].toFixed(2))
  return {seconds:+(wall/1000).toFixed(3),frames:count,averageFPS:+(count*1000/wall).toFixed(2),
    medianMs:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),above25ms:values.filter(n=>n>25).length}
}

/** 对静态审片图使用浏览器原生截图，同时生成 320 像素小样，同时检查画布上没有多余文字。 */
async function photograph(page,name){
  const image=await page.screenshot({path:out+'/'+name+'.png',timeout:30000})
  const hud=await page.evaluate(()=>document.body.innerText.trim())
  assert.equal(hud,'')
  const {width,height}=await sharp(image).metadata()
  await sharp(image).resize(320).png().toFile(out+'/'+name+'-320.png')
  const {channels}=await sharp(image).resize(100).removeAlpha().stats()
  assert.ok(channels[1].stdev>16,'画面缺少足够的空间变化')
  return {width,height}
}

/** 正式计时与截图分开，避免 PNG 编码的时间污染帧时。 */
async function profile(width,height,duration){
  const {page,errors}=await openPage(browser,width,height)
  const warnings=[]
  page.on('console',m=>{if(m.type()==='warning')warnings.push(m.text())})
  await loadScene(page,base,'')
  await page.waitForFunction(()=>window.plainReview.info().time>1.7)
  const first=await page.evaluate(()=>{
    const review=window.plainReview
    review.frameTimes.length=0
    return review.info()
  })
  const start=performance.now()
  await page.waitForTimeout(duration)
  const measure=await page.evaluate(()=>({last:window.plainReview.info(),times:window.plainReview.frameTimes.slice()}))
  const length=performance.now()-start
  const {last,times}=measure
  assert.deepEqual(first.target,last.target)
  assert.deepEqual(last.size,[width,height])
  const checks=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas')
    const gl=canvas.getContext('webgl2')
    return {webgl:gl.getParameter(gl.VERSION),antialias:gl.getContextAttributes().antialias,
      glError:gl.getError(),assets:performance.getEntriesByType('resource').map(item=>item.name.split('/').pop()).filter(u=>u.endsWith('.glb'))}
  })
  assert.equal(checks.glError,0)
  assert.deepEqual(checks.assets.sort(),['gate.glb','stones.glb','traveler.glb'])
  const data={size:last.size,gpu:last.gpu,drawCalls:last.calls,triangles:last.triangles,
    timing:stats(times,length,last.frame-first.frame),checks,errors,warnings}
  console.log('实测',JSON.stringify(data))
  result.views.push(data)
  if(width===1366)await photograph(page,'laptop')
  await page.close()
  assert.deepEqual(errors,[])
}

/** 在同一个正常运行的页面等待真实云影经过，不跳转、不暂停，也不改时间。 */
async function passage(){
  const {page,errors}=await openPage(browser,1920,1080)
  await loadScene(page,base,'')
  const start=performance.now()
  let anchor
  for(const [name,t] of [['sunlit-grass',1.88],['passing-cloud',22.12],['returning-light',39.64]]){
    await page.waitForFunction(time=>window.plainReview.info().time>=time,t,{timeout:50000})
    const here=await page.evaluate(()=>window.plainReview.info())
    anchor??=here.target
    assert.deepEqual(here.target,anchor)
    const screen=await photograph(page,name)
    const {data,info}=await sharp(out+'/'+name+'.png').extract({left:1147,top:183,width:40,height:28})
      .removeAlpha().raw().toBuffer({resolveWithObject:true})
    let luminance=0
    for(let i=0;i<data.length;i+=3)luminance+=data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722
    const shot={name,...screen,sceneTime:+here.time.toFixed(3),camera:anchor,
      capLuma:+(luminance/(info.width*info.height)).toFixed(1)}
    result.shots.push(shot)
    console.log('光照',shot)
  }
  result.observationSeconds=+((performance.now()-start)/1000).toFixed(2)
  assert.ok(result.observationSeconds>=15)
  const [a,b,c]=result.shots
  assert.ok(a.capLuma>b.capLuma+40&&c.capLuma>b.capLuma+40,'石门的受光变化不足')
  await page.close()
  assert.deepEqual(errors,[])
}

/** 额外保留原生 4K 渲染和偏转机位，以便核对边缘、接地及视差。 */
async function staticShot(width,height,query,name){
  const {page,errors}=await openPage(browser,width,height)
  await loadScene(page,base,query)
  const size=await photograph(page,name)
  assert.equal(size.width,width)
  assert.equal(size.height,height)
  await page.close()
  assert.deepEqual(errors,[])
}

try {
  await profile(1920,1080,15000)
  await profile(1366,768,8500)
  await passage()
  await staticShot(1920,1080,'time=0','first-frame')
  await staticShot(3840,2160,'time=1.8','windward-4k')
  await staticShot(1440,810,'time=1.8&angle=23','parallax')
  await staticShot(1440,810,'time=3.36&look=-6.38,.25,3.28,3.05','wayfarer')
  await writeFile(out+'/measurements.json',JSON.stringify(result,null,2)+'\n')
} finally {await browser.close()}
