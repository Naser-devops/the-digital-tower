import entries from '../exhibitions/registry.json'
import {covers} from './covers'
import {appUrl} from '../paths'
export {entries}
export const exhibitionPath=id=>appUrl('/exhibitions/'+encodeURIComponent(id)+'/')
export const projects=Object.entries(entries).filter(([id,e])=>id.startsWith('project.')&&!e.unpublished)
export const pathFor=id=>appUrl('/classic/work/'+id.split('.')[1].replace(/([a-z])([A-Z])/g,'$1-$2').toLowerCase())
export const workAt=path=>projects.find(([id])=>pathFor(id)===path.replace(/\/$/,''))
export const home=appUrl('/classic')
export function metadata(path){
  const match=workAt(path)
  if(match)return {title:match[1].title+' — Naser Bader',description:match[1].summary,image:appUrl(covers[match[0]]?'/portfolio/covers/'+covers[match[0]][0]+'.webp':'/portfolio/editorial/aurelis-cover-900.webp')}
  return {title:'Naser Bader — Full-stack developer',description:entries['profile.Timeline'].summary+' Selected projects, cloud infrastructure and professional background.'}
}
