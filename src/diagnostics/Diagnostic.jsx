import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { AgXToneMapping, PCFShadowMap } from 'three'
import { TowerScene } from '../tower/TowerScene'
import './diagnostic.css'

const views = ['Exterior', 'Reception', 'Creative studio', 'Backend lab', 'Cloud infrastructure', 'Security operations', 'Rooftop lounge', 'Elevator cabin', 'Main entrance']

export default function App() {
  const [view, setView] = useState(0)
  const [status, setStatus] = useState('Loading architecture')
  const [failure, setFailure] = useState('')
  useEffect(() => {
    const lost = () => setFailure('The graphics context was interrupted.')
    const failed = () => setFailure('This browser could not start WebGL 2.')
    document.addEventListener('webglcontextlost', lost, true)
    document.addEventListener('webglcontextcreationerror', failed, true)
    return () => {
      document.removeEventListener('webglcontextlost', lost, true)
      document.removeEventListener('webglcontextcreationerror', failed, true)
    }
  }, [])
  return <main>
    <header><span className="mark" aria-hidden="true">Ⅲ</span><h1>The Digital Tower</h1><small>Architecture study</small></header>
    <section className="stage" aria-label="Interactive architectural model">
      {!failure && <Canvas shadows={{type: PCFShadowMap}} frameloop="demand" dpr={[1, 2]} camera={{near: 0.035, far: 850}} gl={{powerPreference:'high-performance',antialias:true, toneMapping:AgXToneMapping, toneMappingExposure:2 ** 0.27}} fallback={<p>WebGL 2 is required to view the tower.</p>}>
        <TowerScene view={view} onStatus={setStatus} onError={setFailure}/>
      </Canvas>}
      {(failure || status) && <div className={failure || status === 'Loading architecture' ? 'status' : 'progress'} role="status">{failure || status}{failure && <button onClick={() => window.location.reload()}>Reload scene</button>}</div>}
    </section>
    <footer><div><small>{view === 8 ? 'Plaza level' : view === 0 ? 'District view' : view === 7 ? 'Vertical circulation' : 'Floor 0' + view}</small><h2>{views[view]}</h2></div>
      <span className="hint">{view === 0 ? 'Drag to orbit · Scroll to zoom' : 'Architectural camera'}</span>
      <label>Viewpoint<select id="viewpoint" disabled={!!status || !!failure} value={view} onChange={e => setView(Number(e.target.value))}>{views.map((label,i) => <option key={label} value={i}>{label}</option>)}</select></label>
    </footer>
  </main>
}



