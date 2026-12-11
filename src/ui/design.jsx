import {appUrl} from '../paths'


export function Header({classic=false,onWork}){
  return <header className="mast"><a className="identity" href={appUrl('/')}><img src={appUrl('/identity/nb.svg')} alt="The Digital Tower"/><span>Naser Bader <small className="identity-role">Junior Full-Stack Developer</small></span></a><div className="mast-links">{onWork&&<button className="quiet-link" onClick={onWork}>Selected Work</button>}<a className="quiet-link" href={appUrl(classic?'/':'/classic')}>{classic?'The Digital Tower':'Classic Portfolio'}</a></div></header>
}
export function Action({children,...props}){
  return <button className="primary-action" {...props}>{children}</button>
}

