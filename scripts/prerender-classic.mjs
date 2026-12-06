import {createServer} from 'vite'
import {createElement} from 'react'
import {renderToString} from 'react-dom/server'
import {mkdir,readFile,writeFile} from 'node:fs/promises'

const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'})
const escape=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
try{
  const {default:Classic}=await vite.ssrLoadModule('/src/experience/Classic.jsx')
  const {projects,pathFor,metadata}=await vite.ssrLoadModule('/src/portfolio/catalog.js')
  const template=await readFile('dist/index.html','utf8')
  const manifest=JSON.parse(await readFile('dist/.vite/manifest.json','utf8'))
  // Include shared folio styles in the first paint of the pre-rendered studies.
  const seen=new Set(),styles=new Set()
  function collectStyles(key){
    if(seen.has(key))return
    seen.add(key)
    for(const dependency of manifest[key].imports||[])collectStyles(dependency)
    for(const file of manifest[key].css||[])styles.add(file)
  }
  collectStyles('src/experience/Classic.jsx')
  const css=[...styles].filter(file=>!template.includes('/'+file)).map(file=>'<link rel="stylesheet" href="/'+file+'">').join('')
  for(const path of ['/classic',...projects.map(([id])=>pathFor(id))]){
    const m=metadata(path),markup=renderToString(createElement(Classic,{path}))
    const socialImage=m.image||'/portfolio/editorial/aurelis-cover-900.webp'
    const html=template.replace(/<title>.*?<\/title>/,'<title>'+escape(m.title)+'</title>').replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(m.description)+'">')
      .replace('</head>',css+'<meta property="og:type" content="website"><meta property="og:title" content="'+escape(m.title)+'"><meta property="og:description" content="'+escape(m.description)+'"><meta property="og:image" content="'+socialImage+'"><meta name="twitter:card" content="summary_large_image"></head>')
      .replace('<div id="root"></div>','<div id="root" data-classic>'+markup+'</div>')
    await mkdir('dist'+path,{recursive:true});await writeFile('dist'+path+'/index.html',html)
  }
}finally{await vite.close()}
