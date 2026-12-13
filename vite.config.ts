// 将变化少的 Three.js 核心、WebGL 渲染器和场景代码分开缓存。
import {defineConfig} from 'vite'

export default defineConfig({
  base:'./',
  build:{
    target:'es2022',
    rolldownOptions:{
      output:{
        codeSplitting:{
          groups:[
            {name:'three-core',test:/three[\\/]build[\\/]three\.core\.js/},
            {name:'three-webgl',test:/three[\\/]build[\\/]three\.module\.js/}
          ]
        }
      }
    }
  }
})
