// 浏览器内的 WebGL 画面截图，支持对比不同镜头及相同时刻的版本。
import {openBrowser,openPage,loadScene} from './browser.mjs'
import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'

const [name='look',config='time=0',resolution='1440x810',base='http://127.0.0.1:5173',folder='.review']=process.argv.slice(2)
const [width,height]=resolution.split('x').map(Number)
await mkdir(folder,{recursive:true})
const browser=await openBrowser()
try {
  for(const [index,query] of config.split('|').entries()){
    // 每个机位独立加载，检查期间不会取消上一页的资源预加载。
    const {page,errors}=await openPage(browser,width,height)
    await loadScene(page,base,query)
    const file=folder+'/'+name+(config.includes('|')?'-'+(index+1):'')
    const png=await page.screenshot({path:file+'.png',timeout:30000})
    await sharp(png).resize(320).png().toFile(file+'-320.png')
    console.log(file,await page.evaluate(()=>window.plainReview.info()))
    if(errors.length) throw Error(errors.join('\n'))
    await page.close()
  }
} finally {await browser.close()}
