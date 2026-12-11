import {appUrl} from '../paths'
import {ProjectMedia} from './ProjectMedia'

import {covers} from './covers'

export function ProjectImage({id,entry,eager=false,sizes='100vw',decorative=false}){
  const cover=covers[id]
  if(cover){
    const base=appUrl('/portfolio/covers/'+cover[0])
    return <img src={base+'.webp'} srcSet={base+'.webp 480w, '+base+'-960.webp 960w, '+base+'-1440.webp 1440w'}
      sizes={sizes} width="480" height={cover[1]} alt={decorative?'':entry.title+' promotional cover'}
      loading={eager?'eager':'lazy'} decoding="async"/>
  }
  const image=id==='project.Aurelis'?['aurelis-cover','Waterfront residence from the Aurelis project']:entry.gallery?.[0]
  return image&&<ProjectMedia name={image[0]} alt={decorative?'':image[1]} eager={eager} sizes={sizes}/>
}
