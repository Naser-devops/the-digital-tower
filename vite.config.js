import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export const productionBase = '/the-digital-tower/'

// https://vite.dev/config/
export default defineConfig(({command,isPreview})=>({
  base:command==='build'||isPreview?productionBase:'/',
  build:{manifest:true},
  plugins:[{
    name:'exclude-owner-provenance',enforce:'pre',
    transform(code,id){
      if(!id.replaceAll('\\','/').endsWith('/exhibitions/registry.json'))return
      const entries=JSON.parse(code)
      for(const entry of Object.values(entries))delete entry.sources
      return {code:JSON.stringify(entries),map:null}
    }
  },react()],
}))
