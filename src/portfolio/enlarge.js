import {appUrl} from '../paths'
import images from './images.json'
export async function enlarge(gallery,index,trigger){
  const [{default:PhotoSwipe}]=await Promise.all([import('photoswipe'),import('photoswipe/style.css')])
  const viewer=new PhotoSwipe({index,dataSource:gallery.map(([file,alt])=>({src:appUrl('/portfolio/media/'+file),alt,...images[file.replace(/\.jpg$/,'')]})),returnFocus:false,showHideAnimationType:'none',showAnimationDuration:0,hideAnimationDuration:0})
  viewer.on('destroy',()=>trigger.focus({preventScroll:true}))
  viewer.init()
}
