import images from './images.json'
import {appUrl} from '../paths'

export function ProjectMedia({name,alt,sizes='(max-width: 700px) 100vw, 55vw',eager=false,...props}){
  const key=name.replace(/\.jpg$/,''),info=images[key]
  const url=w=>appUrl('/portfolio/editorial/'+key+'-'+w+'.webp')
  return <img {...props} src={url(info.widths.at(-1))} srcSet={info.widths.map(w=>url(w)+' '+w+'w').join(', ')} sizes={sizes} width={info.width} height={info.height} alt={alt} loading={eager?'eager':'lazy'} decoding={eager?"sync":"async"} fetchPriority={eager?'high':undefined}/>
}
