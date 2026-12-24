import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Orbit,Footprints,Headset,MousePointer2,Ruler,Armchair,Layers,Sun,Moon,Plus,Minus,Maximize,Scan,Box,ChevronDown,Download,Users,Undo2,Mouse,Hand,MoveVertical,Move,RotateCw,Trash2,ArrowRightLeft,Check,X,UploadCloud,CircleHelp,Video,ArrowUp,ArrowDown,ArrowLeft,ArrowRight,Copy,LoaderCircle,ScanLine,Cloud} from 'lucide-react'
import {studio} from './studio'
import {types} from './models'
import {processVideo} from './scan'
const local=location.protocol==='file:'
function Button({icon:Icon,label,children,active=false,className='',...props}){
 return <button aria-label={label} title={label} className={className+(active?' active':'')} {...props}><Icon size={19} strokeWidth={1.85}/>{children}</button>
}
function Logo(){return <svg viewBox="0 0 38 40" width="36" height="38" fill="none"><path fill="#76bbff" d="M19 1 36 10.5 19 20 2 10.5z"/><path fill="#3985ff" d="M2 14l15 8.4v16L2 30z"/><path fill="#245be2" d="M36 14 21 22.4v16L36 30z"/><path fill="#111d3b" d="M19 7.2 25 10.6 19 14l-6-3.4z"/><path fill="#121e39" d="m8 23 9 5v4l-9-5z"/></svg>}
function Axis({api}){return <svg className="axis" viewBox="-48 -48 96 96">{['x','z','y'].map((k,i)=><g key={k} fill={['#fc777e','#619dff','#62dbad'][i]}>
 <line id={'line-'+k} stroke="currentColor" style={{color:['#fb6b73','#568cef','#53cda1'][i]}} strokeWidth="2.3"/>
 <g id={'axis-'+k} onClick={()=>api.current.align(k)}><circle r="10"/><text y="3.4" fill="#0e1828" textAnchor="middle" fontSize="10" fontWeight="800">{k.toUpperCase()}</text></g></g>)}<circle r="4" fill="#aab4c4"/></svg>}
function App(){
 const host=useRef(),api=useRef(),fileRef=useRef(),timer=useRef(),project=useRef()
 const [ui,set]=useState({mode:'Orbit',tool:'select',items:[],night:false})
 const [name,setName]=useState('Classroom 01'),[modal,show]=useState(''),[panel,open]=useState(''),[file,choose]=useState(null),[progress,busy]=useState(''),[err,error]=useState(''),[engine,method]=useState('quick'),[scan,scanned]=useState(null),[room,join]=useState(''),[people,count]=useState(0),[ready,status]=useState(false),[scale,known]=useState(''),[list,saveList]=useState([])
 const progressRef=useRef('')
 progressRef.current=progress
 const update=p=>{set(s=>({...s,...p}));if(p.message){clearTimeout(timer.current);timer.current=setTimeout(()=>set(s=>({...s,message:''})),3500)}}
 const toast=message=>update({message})
 const dialog=m=>{if(progress)return;show(m);open('');error('');choose(null)}
 const a=()=>api.current
 function leave(){
  a().share=null;a().others({});join('');count(0)
  if(!local)history.replaceState(null,'',location.pathname)
 }
 function change(data,title){
  leave();a().load(data);scanned(data);setName(title);open('');show('');project.current=data
 }
 function connect(id){
  if(local)return
  const user=crypto.getRandomValues(new Uint32Array(2)).join('')
  let pending=false
  const shareFn=async position=>{
   if(pending)return
   pending=true
   try{
    const r=await fetch('/presence/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user,position})})
    if(!r.ok)throw Error()
    const peers=await r.json()
    if(a().share!==shareFn)return
    a().others(peers);count(Object.keys(peers).length+1)
   }catch{if(a().share===shareFn){leave();toast('The shared session ended.')}}finally{pending=false}
  }
  a().share=shareFn
  join(id);history.replaceState(null,'','?room='+id)
 }
 useEffect(()=>{
  try{api.current=studio(host.current,update)}catch(e){console.error(e);error('WebGL 2 is required. Enable graphics acceleration and reload.');show('Graphics unavailable');return}
  const id=new URLSearchParams(location.search).get('room')
  if(!local)fetch('/capabilities').then(r=>{if(!r.ok)throw Error();return r.json()}).then(c=>{
   status(Boolean(c.colmap))
   if(id&&/^[a-f0-9]{16}$/.test(id))fetch('/session/'+id).then(r=>{if(!r.ok)throw Error();return r.json()}).then(({name,data})=>{if(typeof name!=='string')throw Error();change(data||null,name);connect(id)}).catch(()=>toast('This invite is no longer available.'))
  }).catch(()=>{})
  const onKey=e=>{if(e.key==='Escape'){open('');if(!progressRef.current)show('')}}
  window.addEventListener('keydown',onKey)
  return ()=>{window.removeEventListener('keydown',onKey);clearTimeout(timer.current)}
 },[])
 async function startRoom(){
  try{
   busy('Creating session…')
   const r=await fetch('/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,data:project.current||null})})
   if(r.status===404)throw Error('Shared sessions need the local Python server (server.py).')
   if(!r.ok)throw Error('Session could not be created.')
   connect((await r.json()).room)
  }catch(e){error(e.message)}finally{busy('')}
 }
 async function generate(e){
  e.preventDefault();if(!file)return
  error('')
  try{
   const form=new FormData(e.currentTarget)
   busy('Reading recording…')
   const data=await processVideo(file,engine,Number(form.get('baseline')),Number(form.get('fov')),busy)
   let title=file.name.replace(/\.[^.]+$/,'').slice(0,45)||'Untitled scan'
   change(data,title);saveList(v=>[{data,title},...v].slice(0,4))
   toast(data.count.toLocaleString()+' points · '+data.frames+' frames')
  }catch(e){error(e.message||'Could not process this video.')}finally{busy('')}
 }
 async function download(){
  try{
   busy('Preparing GLB…')
   const obj=await a().export()
   const link=document.createElement('a')
   const safeName=name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim()||'RealityForge'
   link.download=safeName+'.glb';link.href=URL.createObjectURL(obj);link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);show('');toast('GLB export ready')
  }catch(e){error(e.message)}finally{busy('')}
 }
 const walk=ui.mode==='Walk',measure=ui.tool==='measure',selection=ui.active
 const tool=t=>{open('');if(walk)a().setMode('Orbit');a().setTool(t);if(t==='select')a().select(null)}
 const side=t=>{tool('select');open(panel===t?'':t)}
 const close=()=>{open('');a().select(null);a().setTool('select')}
 const roomLink=location.href
 const tools=[['select',MousePointer2,'Select object'],['measure',Ruler,'Measure distance'],['Furniture',Armchair,'Add furniture'],['Objects',Layers,'Scene objects']]
 if(scan)tools.push(['region',ScanLine,'Select scan region'])
 return <main className={ui.night?'night':''}>
 <header>
 <div className="brand"><Logo/><strong>Reality<span>Forge</span></strong></div>
 <i className="divider"/>
 <button className="project" onClick={()=>open(panel==='Scenes'?'':'Scenes')}><Box/><b>{name}</b><ChevronDown size={15}/></button>
 {!scan&&<small className="badge">Demo</small>}
 <div className="spacer"/>
 <Button label="Controls and help" icon={CircleHelp} className="quiet help" onClick={()=>dialog('Studio guide')}/>
 <Button label="Invite" icon={Users} className="quiet" onClick={()=>dialog('Explore together')}><span>{room?people+' online':'Invite'}</span></Button>
 <Button label="Export" icon={Download} className="secondary" onClick={()=>dialog('Export scene')}><span>Export</span></Button>
 <Button label="New scan" icon={Plus} className="primary" onClick={()=>dialog('New scan')}><span>New scan</span></Button>
 </header>
 <section className="stage">
 <div className="grid"/><div className="ground" hidden={walk||!!scan}/>
 <div className="view" ref={host} onPointerDown={()=>open('')}/>
 <div className="modes bar">{[['Orbit',Orbit],['Walk',Footprints],['VR',Headset]].map(([t,I])=><Button key={t} icon={I} label={t} active={ui.mode===t} onClick={async()=>{
  open('');if(t==='VR'){try{await a().vr()}catch(e){dialog('Virtual reality');error(e.message)}}else a().setMode(t)
 }}>{t}</Button>)}</div>
 <Axis api={api}/>
 {!walk&&<aside className="tools bar">{tools.map(([t,I,l],i)=><Button label={l} key={t} icon={I} active={panel===t||(!panel&&ui.tool===t)} onClick={()=>i<2||t==='region'?tool(t):side(t)}/>)}<hr/><Button label="Undo edit" icon={Undo2} disabled={!ui.undo} onClick={()=>a().edit('undo')}/></aside>}
 <div className="nav">
 <div className="bar"><Button label="Zoom in" icon={Plus} onClick={()=>a().zoom(.83)}/><Button label="Zoom out" icon={Minus} onClick={()=>a().zoom(1.2)}/><hr/><Button label="Reset view" icon={Scan} onClick={()=>a().reset()}/></div>
 <Button label="Fullscreen" icon={Maximize} className="bar full" onClick={async()=>{try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{toast('Fullscreen is unavailable in this browser.')}}}/>
 </div>
 <div className="lighting bar"><Button icon={Sun} label="Day" active={!ui.night} onClick={()=>a().lighting(false)}>Day</Button><Button icon={Moon} label="Night" active={ui.night} onClick={()=>a().lighting(true)}>Night</Button></div>
 {walk&&<div className="pad">{[['KeyW',ArrowUp],['KeyA',ArrowLeft],['KeyS',ArrowDown],['KeyD',ArrowRight]].map(([k,I])=><Button key={k} className="bar" label={k.slice(3)} icon={I} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);a().move(k,true)}} onLostPointerCapture={()=>a().move(k,false)}/>)}</div>}
 <div className={walk?"hints walking":"hints"}>{walk?<><span>W A S D &nbsp; Move</span><span><Mouse/>Drag to look</span><span>Esc to exit</span></>:<><span><Mouse/>Rotate</span><span><Hand/>Right drag to pan</span><span><MoveVertical/>Scroll to zoom</span></>}</div>
 {scan&&<button className="stats" onClick={()=>dialog('Scan details')}><Cloud size={16}/>{scan.count.toLocaleString()} points · Estimated scale</button>}
 {panel==='Scenes'&&<article className="scenes"><h4>Scenes</h4>
 <button onClick={()=>{if(scan)change(null,'Classroom 01');open('')}}><Box/>Classroom 01{!scan&&<Check/>}</button>
 {list.map(({title,data},i)=><button key={i} onClick={()=>change(data,title)}><Cloud/>{title}{data===scan&&<Check/>}</button>)}
 <hr/><button onClick={()=>dialog('New scan')}><Plus/>New scan</button></article>}
 {['Objects','Furniture','Replace'].includes(panel)&&<article className="inspector">
 <h3>{panel}{panel==='Objects'?' ('+ui.items.length+')':''}<Button label="Close" icon={X} onClick={close}/></h3>
 {panel==='Objects'?<>
 {!ui.items.length&&<p>Use Select scan region to isolate points, or add furniture to this scene.</p>}
 {ui.items.map((o,i)=><button key={o.uuid} onClick={()=>{a().select(o);open('')}}><Box/>{o.userData.type} {ui.items.slice(0,i+1).filter(v=>v.userData.type===o.userData.type).length}</button>)}</>:types.map(t=><button key={t} onClick={()=>{open('');if(panel==='Replace')a().edit('replace',t);else a().place(t)}}><Armchair/>{t}<Plus/></button>)}
 </article>}
 {selection&&!panel&&ui.tool==='select'&&<div className="editor bar"><b>{selection.userData.type}</b><Button label="Move" icon={Move} onClick={()=>a().edit('move')}/><Button label="Rotate 45°" icon={RotateCw} onClick={()=>a().edit('rotate')}/><Button label="Replace" icon={ArrowRightLeft} onClick={()=>open('Replace')}/><Button label="Remove" icon={Trash2} onClick={()=>a().edit('delete')}/><Button label="Close" icon={X} onClick={close}/></div>}
 {ui.tool==='region'&&<div className="editor bar"><b>Drag a box to select points through all depths</b><Button label="Close" icon={X} onClick={close}/></div>}
 {(measure||['place','move'].includes(ui.tool))&&<div className="editor bar">
 <b>{measure?(ui.distance==null?'Pick the first point':ui.distance===0?'Pick the second point':(scan?'≈ ':'')+ui.distance.toFixed(2)+' m'):'Click a position on the floor'}</b>
 {measure&&ui.distance>0&&<><Button label="Clear" icon={Undo2} onClick={()=>a().clearMeasure()}/><button onClick={()=>{known('');dialog('Calibrate scale')}}>Calibrate</button></>}
 <Button label="Close" icon={X} onClick={close}/></div>}
 {ui.message&&<div className="toast">{ui.message}</div>}
 </section>
 {modal&&<div className="backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)dialog('')}}><dialog open>
 <h2>{modal}<Button label="Close" icon={X} disabled={!!progress} onClick={()=>dialog('')}/></h2>
 {modal==='New scan'&&<form onSubmit={generate}>
 <p>Turn a phone recording into a coloured 3D point cloud.</p>
 <label className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const f=e.dataTransfer.files?.[0];if(f){choose(f);error('')}}}>
 <input ref={fileRef} type="file" accept="video/*" hidden onChange={e=>{const f=e.target.files?.[0];if(f){choose(f);error('')}}}/>{file?<Video/>:<UploadCloud/>}
 <b>{file?file.name:'Drop a video or browse files'}</b><span>{file?Math.round(file.size/1024)+' KB · Click to change':'MP4, MOV or WebM · Use a short, steady clip'}</span></label>
 <label>Reconstruction<select value={engine} onChange={e=>method(e.target.value)}><option value="quick">Quick stereo · Local browser</option><option value="colmap" disabled={!ready}>COLMAP · {ready?'Multi-view':'Python setup required'}</option></select></label>
 {engine==='quick'?<><p>Slide the camera slowly to the right, keeping it level and facing forward. Use a textured, stationary subject. Avoid turning or zooming.</p>
 <div className="fields"><label>Travel distance (m)<input name="baseline" type="number" min=".01" max="10" step=".01" defaultValue=".25" required/></label><label>Horizontal FOV (°)<input name="fov" type="number" min="30" max="120" defaultValue="65" required/></label></div></>:<p>Walk around the subject with overlapping views. Up to 48 sampled frames go to your Python server. Processing may take several minutes.</p>}
 <button className="primary wide" disabled={!file||!!progress}><ScanLine/>Generate 3D scene</button>
 </form>}
 {modal==='Studio guide'&&<><p><b>Orbit</b> — Drag to rotate, scroll to zoom, or right-drag to pan. Tap the coloured axes to snap the view.</p><p><b>Walk</b> — Use WASD or arrow keys and drag to look. Press Esc to return.</p><p><b>Edit</b> — Select a model to move, rotate, replace or remove it. Use Ctrl+Z to undo. Choose the ruler to measure between surfaces.</p><p>Edits last until you switch scenes or reload. Export a GLB to keep your work.</p><button className="secondary wide" onClick={()=>dialog('Virtual reality')}>VR setup</button></>}
 {modal==='Calibrate scale'&&<form onSubmit={e=>{e.preventDefault();a().scaleTo(Number(scale));show('');toast('Scene rescaled')}}><p>Enter the actual distance between your two points. This rescales the entire scene.</p><label>Known length (m)<input type="number" min=".001" max="10000" step="any" required value={scale} onChange={e=>known(e.target.value)}/></label><button className="primary wide">Apply scale</button></form>}
 {modal==='Virtual reality'&&<p>Open the studio in a headset browser that supports immersive WebXR. Use HTTPS or localhost, then choose VR. Walk within your headset’s play area.</p>}
 {modal==='Export scene'&&<><p>Save {name} with the current object layout. Scans export as coloured points and need a point-compatible viewer.</p><div className="file"><Box/>{name}.glb</div><button className="primary wide" disabled={!!progress} onClick={download}><Download/>Download GLB</button></>}
 {modal==='Scan details'&&scan&&<><p>{scan.engine} · {scan.frames} frames · {scan.count.toLocaleString()} points</p><p>{scan.note}</p><p>Use Select scan region to edit unlabelled points inside a rectangle at all depths. For scale, use the ruler and choose Calibrate with a known length. Depth is approximate.</p></>}
 {modal==='Explore together'&&<>{local?<p>Start the included Python server and open the studio at localhost to share a session. This standalone file works in single-player mode.</p>:<>
 <p>Visitors share the original scene and see each other’s positions. Furniture edits stay on each device. Only share with trusted people on the same server.</p>
 {room?<><div className="file"><input readOnly onClick={e=>e.target.select()} value={roomLink}/><Button label="Copy invitation" icon={Copy} onClick={async()=>{try{await navigator.clipboard.writeText(roomLink);toast('Link copied');show('')}catch{error('Select and copy the link manually.')}}}/></div><p>{people} connected. A localhost link works on this computer only.</p><button className="secondary wide" onClick={()=>{leave();show('')}}>Leave session</button></>:<button className="primary wide" disabled={!!progress} onClick={startRoom}>Create invite link</button>}</>}</>}
 {progress&&<p className="progress"><LoaderCircle/>{progress}</p>}
 {err&&<p className="error">{err}</p>}
 </dialog></div>}
 </main>
}
createRoot(document.getElementById('root')).render(<App/>)
