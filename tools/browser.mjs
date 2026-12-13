// 仅为项目自动化验收启动临时 Chrome 进程，不连接用户的浏览器会话。
import {chromium} from 'playwright-core'
import {existsSync} from 'node:fs'

/** 按本机安装位置选择 Chrome，允许用环境变量在其他系统指定可执行文件。 */
export async function openBrowser() {
  const executablePath=[process.env.CHROME_PATH,'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p && existsSync(p))
  return chromium.launch({executablePath, headless:true, args:['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
}

/** 捕获着色器编译失败、脚本异常、加载失败等无法从图片直接判断的问题。 */
export async function openPage(browser,width,height) {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text()); console.error(m.text())}else if(m.type()==='warning')console.warn(m.text())})
  page.on('response',res=>{if(res.status()>=400) errors.push(res.url()+' '+res.status())})
  page.on('requestfailed',req=>errors.push(req.url()+' '+req.failure()?.errorText))
  return {page,errors}
}

/** 等待页面首帧实际绘制完成。 */
export async function loadScene(page,base,query) {
  await page.goto(base+'/?review=1&'+query,{waitUntil:'load'})
  await page.waitForFunction(()=>window.plainReview?.ready,null,{timeout:20000})
  // Vite 开发态在正文加载后还会预取模块。
  if(base.includes(':5173'))await page.waitForLoadState('networkidle')
}
