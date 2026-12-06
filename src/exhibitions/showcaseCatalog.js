export {projects} from '../portfolio/catalog'

export const catalogue={
  'project.Aurelis':{category:'Creative Studio / Real estate',style:'architecture',headline:'Architecture, in motion.'},
  'project.StackHouse':{category:'Creative Studio / Storefront',style:'storefront',headline:'From the menu to the cart.'},
  'project.Velora':{category:'Creative Studio / Commerce',style:'fragrance',headline:'A fragrance storefront.'},
  'project.YallaCar':{category:'Engineering Lab / Marketplace',style:'marketplace',headline:'Search, reserve and manage a fleet.'},
  'project.Taqweem':{category:'Engineering Lab / Clinic management',style:'clinic',headline:'A workflow for dental clinics.'},
  'project.GymReserve':{category:'Engineering Lab / Reservations',style:'training',headline:'From available slots to reservations.'},
  'project.StudentHub':{category:'Engineering Lab / Education',style:'education',headline:'Course management for students and staff.'},
}

export function workForFloor(id){
  return Object.keys(catalogue).filter(key=>catalogue[key].category.startsWith(id==='F02'?'Creative Studio':id==='F03'?'Engineering Lab':'\0'))
}
