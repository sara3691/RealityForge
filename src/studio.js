import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {classroom,furniture} from './models'

const V=T.Vector3
function cloud(a,size=.11){
 const geometry=new T.BufferGeometry(),pos=[],rgb=[]
 for(let i=0;i<a.length;i+=6){
  pos.push(...a.slice(i,i+3));rgb.push(a[i+3]/255,a[i+4]/255,a[i+5]/255)
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 const cols=new T.Float32BufferAttribute(rgb,3)
 for(let i=0;i<cols.count;i++){
  const c=new T.Color().fromBufferAttribute(cols,i).convertSRGBToLinear()
  cols.setXYZ(i,c.r,c.g,c.b)
 }
 geometry.setAttribute('color',cols)
 geometry.computeBoundingBox()
 const center=geometry.boundingBox.getCenter(new V())
 geometry.translate(-center.x,-geometry.boundingBox.min.y,-center.z)
 const obj=new T.Points(geometry,new T.PointsMaterial({vertexColors:true,size}))
 obj.position.set(center.x,0,center.z)
 obj.position.y=a[1]-geometry.attributes.position.getY(0)
 return obj
}
function disposeGraph(g){
 g.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 g.removeFromParent()
}
export function studio(host,notify){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(24,1,.035,500)
 const rig=new T.Group();scene.add(rig);rig.add(camera)
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 const canvas=renderer.domElement
 const rect=document.createElement('div')
 rect.className='region';rect.hidden=true;host.append(rect)
 host.append(canvas);renderer.setPixelRatio(Math.min(1.7,devicePixelRatio))
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 const control=new OrbitControls(camera,canvas)
 control.minDistance=.75;control.maxDistance=150;control.maxPolarAngle=Math.PI*.496
 control.zoomSpeed=1.35;control.rotateSpeed=.78
 const sky=new T.HemisphereLight(0xfffaff,0xffe2c9,1.98),sun=new T.DirectionalLight(0xffe6bb,2.03)
 sun.position.set(-7,9,4);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-6.5,right:6.5,top:6.5,bottom:-6.5,near:.1,far:28})
 sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.012;sun.shadow.radius=3
 const fill=new T.DirectionalLight(0xf2f9ff,.77);fill.position.set(5,7,4)
 scene.add(sky,sun,fill)
 const ray=new T.Raycaster();ray.params.Points.threshold=.07
 const cursor=new T.Vector2(), peers=new Map(),keys={},marks=new T.Group()
 const outline=new T.Box3Helper(new T.Box3(),0x4c9aff)
 outline.material.depthTest=false;outline.material.transparent=true;outline.renderOrder=20
 scene.add(marks,outline);outline.visible=false
 const bounds=new T.Box3()
 let root,items=[],windows=[],active=null,mode='Orbit',tool='select',night=false,dirty=true,span=8,center=new V(),scan=false
 let measure=[],drag=null,previous=0,history=[],lastPresence=0,session=null,enclosure=null
 function syncScale(){
  control.minDistance=Math.min(.75,span*.2)
  control.maxDistance=Math.max(span*10,control.minDistance*2)
  ray.params.Points.threshold=span*.009
 }
 function refresh(shadows=false){
  dirty=true
  if(shadows)renderer.shadowMap.needsUpdate=true
  if(active)outline.box.setFromObject(active,true)
 }
 function list(){notify({items:[...items],undo:history.length>0});refresh(true)}
 function select(o){
  active=o||null;outline.visible=!!o
  notify({active});refresh()
 }
 function reset(){
  if(mode==='Walk'){
   camera.position.set(center.x,1.55+Math.min(0,bounds.min.y),scan?bounds.max.z+1.3:3.33)
   camera.lookAt(center.x,scan?center.y:1.25,center.z-2)
  }else{
   control.target.copy(center)
   const dir=new V(.83,.815,1.04).normalize()
   let dist=span*Math.max(3.13,(camera.aspect<.85?3.55:4.12)/camera.aspect)
   if(scan){
    const size=bounds.getSize(new V())
    dist=Math.max(size.y,size.x/camera.aspect)*3.24+size.z*.43
   }
   camera.position.copy(center).addScaledVector(scan?new V(.09,.065,1).normalize():dir,dist)
   control.update()
  }
  refresh()
 }
 function resize(){
  const {clientWidth:w,clientHeight:h}=host
  if(!w||!h)return
  renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()
  refresh()
 }
 function lighting(v){
  night=v;sky.intensity=v?.64:1.98;sky.color.set(v?0x7691ff:0xfffaff)
  sun.color.set(v?0x779aff:0xffe6bb);sun.intensity=v?.72:2.03
  fill.color.set(v?0xffc88a:0xf2f9ff);fill.intensity=v?1.07:.77
  windows.forEach(o=>o.material.color.set(v?0x243572:0xffffff))
  root.traverse(o=>{if(o.isPoints)o.material.color.set(v?0x778aca:0xffffff)})
  scene.background=null;notify({night:v});refresh(true)
 }
 function clearMeasure(){
  for(const o of [...marks.children])disposeGraph(o)
  measure=[];notify({distance:null});refresh()
 }
 function setTool(t){
  tool=t;notify({tool:t});clearMeasure()
  control.enabled=mode==='Orbit'&&t!=='region'
  rect.hidden=true
  if(t!=='select')select(null)
  if(['measure','place','region'].includes(t))canvas.style.cursor='crosshair'
  else canvas.style.cursor=mode==='Walk'?'move':'grab'
 }
 function setMode(m){
  if(enclosure)enclosure.visible=m==='Walk'
  mode=m;control.enabled=m==='Orbit';camera.fov=m==='Walk'?68:24;camera.updateProjectionMatrix()
  setTool('select');select(null);reset();notify({mode:m})
 }
 function load(data){
  if(root)disposeGraph(root)
  scan=!!data;history=[];windows=[];enclosure=null
  if(!data){({root,items,windows,enclosure}=classroom())}
  else{
   root=new T.Group();items=[]
   for(const part of data.parts){
    if(!part.points.length)continue
    let obj=cloud(part.points,data.pointSize||.11)
    root.add(obj)
    if(part.label){obj.userData.type=part.label;items.push(obj)}
   }
  }
  scene.add(root);bounds.setFromObject(root,true);bounds.getCenter(center)
  if(!scan)center.set(0,1.03,0)
  span=Math.max(...bounds.getSize(new V()).toArray(),.5);syncScale()
  setMode('Orbit');list();lighting(night)
 }
 function record(fn){history.push(fn);if(history.length>25)history.shift()}
 function add(type,at,replace){
  const o=furniture(type,items.length)
  o.userData.type=type
  o.position.copy(at);o.scale.setScalar(1/root.scale.x)
  if(replace){
   if(replace.isPoints)o.position.y=0
   o.rotation.copy(replace.rotation);root.remove(replace);const idx=items.indexOf(replace);if(idx>=0)items.splice(idx,1)
  }
  root.add(o);items.push(o)
  record(()=>{root.remove(o);const idx=items.indexOf(o);if(idx>=0)items.splice(idx,1);if(replace){root.add(replace);items.push(replace)}})
  setTool('select');select(o);list()
 }
 function edit(op,val){
  const o=active
  if(op==='undo'){
   if(!history.length)return
   history.pop()?.();setTool('select');select(null);lighting(night);list();return
  }
  if(!o)return
  if(op==='replace')return add(val,o.position,o)
  if(op==='delete'){
   record(()=>{root.add(o);items.push(o)});const idx=items.indexOf(o);if(idx>=0)items.splice(idx,1);root.remove(o);setTool('select');select(null)
  }else if(op==='rotate'){record(()=>o.rotation.y-=Math.PI/4);o.rotation.y+=Math.PI/4}
  else if(op==='move'){tool='move';notify({tool});canvas.style.cursor='crosshair';return}
  list()
 }
 function scaleTo(n){
  if(measure.length!==2||n<=0||!Number.isFinite(n))return
  const d=measure[0].distanceTo(measure[1])
  if(d<.001)return
  const old=root.scale.x
  root.scale.setScalar(old*n/d)
  function fit(){
   bounds.setFromObject(root,true);bounds.getCenter(center)
   if(!scan)center.set(0,1.03*root.scale.x,0)
   span=Math.max(...bounds.getSize(new V()).toArray(),.5);syncScale()
   clearMeasure();reset();list()
  }
  record(()=>{root.scale.setScalar(old);fit()});fit()
 }
 function cutRegion(e){
  rect.hidden=true
  root.updateMatrixWorld(true)
  const b=canvas.getBoundingClientRect()
  const x0=(Math.min(e.clientX,drag.x)-b.left)*2/b.width-1
  const x1=(Math.max(e.clientX,drag.x)-b.left)*2/b.width-1
  const y0=1-(Math.max(e.clientY,drag.y)-b.top)*2/b.height
  const y1=1-(Math.min(e.clientY,drag.y)-b.top)*2/b.height
  const v=new V(),c=new T.Color(),picked=[],survivors=[],old=[]
  for(const obj of root.children.filter(o=>o.isPoints&&!o.userData.type)){
   obj.updateMatrix()
   const {position,color}=obj.geometry.attributes
   const rest=[]
   for(let i=0;i<position.count;i++){
    v.fromBufferAttribute(position,i).applyMatrix4(obj.matrix)
    const x=v.x,y=v.y,z=v.z
    v.applyMatrix4(root.matrixWorld).project(camera)
    const arr=v.z<1&&v.z>-1&&v.x>=x0&&v.x<=x1&&v.y>=y0&&v.y<=y1?picked:rest
    c.fromBufferAttribute(color,i).convertLinearToSRGB()
    arr.push(x,y,z,c.r*255,c.g*255,c.b*255)
   }
   old.push(obj)
   if(rest.length)survivors.push(cloud(rest,obj.material.size))
  }
  if(picked.length<18)return notify({message:'Drag a box around unlabelled scan points.'})
  const o=cloud(picked,old[0].material.size);o.userData.type='Scan region'
  old.forEach(p=>root.remove(p));root.add(o,...survivors);items.push(o)
  record(()=>{root.remove(o,...survivors);const idx=items.indexOf(o);if(idx>=0)items.splice(idx,1);root.add(...old)})
  setTool('select');select(o);lighting(night);list()
 }
 function pick(e){
  let b=canvas.getBoundingClientRect()
  cursor.set(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height)
  ray.setFromCamera(cursor,camera)
  const hit=ray.intersectObjects(root.children.filter(o=>o.visible),true).find(h=>!h.object.material.transparent)
  if(tool==='place'||tool==='move'){
   let point=ray.ray.intersectPlane(new T.Plane(new V(0,1,0),0),new V())
   if(scan&&hit)point=hit.point.clone()
   if(!point||point.distanceTo(center)>span)return notify({message:'Choose a position closer to the scene.'})
   point=root.worldToLocal(point)
   if(tool==='place'){point.y=0;add(api.pending,point)}
   else if(active){const o=active,prev=o.position.clone();point.y=o.isPoints?o.position.y:0;record(()=>o.position.copy(prev));o.position.copy(point);setTool('select');list()}
   return
  }
  if(tool==='measure'){
   if(!hit)return
   if(measure.length===2)clearMeasure()
   const v=hit.point.clone();measure.push(v)
   const material=new T.MeshBasicMaterial({color:0x238fff,depthTest:false})
   const dot=new T.Mesh(new T.SphereGeometry(span*.006,18,12),material)
   dot.position.copy(v);dot.renderOrder=25;marks.add(dot)
   if(measure.length===2){
    const geom=new T.TubeGeometry(new T.LineCurve3(...measure),1,.012*span/8,8,false)
    const line=new T.Mesh(geom,material);line.renderOrder=24;marks.add(line)
    notify({distance:measure[0].distanceTo(v)})
   }else notify({distance:0})
   refresh();return
  }
  let o=hit?.object
  while(o&&o.parent!==root)o=o.parent
  select(items.includes(o)?o:null)
 }
 function key(e){
  if(e.target.matches('input,select,textarea')||document.querySelector('dialog[open]'))return
  keys[e.code]=e.type==='keydown'
  if(e.type==='keydown'){
   if(e.code==='Escape'){if(mode==='Walk')setMode('Orbit');else{setTool('select');select(null)}}
   if(e.code==='Delete')edit('delete')
   if(e.code==='KeyZ'&&(e.ctrlKey||e.metaKey)&&!e.shiftKey){e.preventDefault();edit('undo')}
  }
 }
 window.addEventListener('keydown',key);window.addEventListener('keyup',key)
 window.addEventListener('blur',()=>Object.keys(keys).forEach(k=>keys[k]=false))
 canvas.addEventListener('pointerdown',e=>{
  if(tool==='region'&&e.button!==0)return
  if(drag)return
  drag={x:e.clientX,y:e.clientY,id:e.pointerId}
  if(mode==='Walk'||tool==='region')canvas.setPointerCapture(e.pointerId)
 })
 canvas.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  if(tool==='region'){
   const r=canvas.getBoundingClientRect()
   rect.hidden=false
   Object.assign(rect.style,{left:Math.min(drag.x,e.clientX)-r.left+'px',top:Math.min(drag.y,e.clientY)-r.top+'px',width:Math.abs(drag.x-e.clientX)+'px',height:Math.abs(drag.y-e.clientY)+'px'})
   return
  }
  if(mode!=='Walk')return
  camera.rotation.order='YXZ'
  camera.rotation.y-=(e.clientX-drag.x)*.005
  camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-drag.y)*.005,-1.5,1.5)
  drag.x=e.clientX;drag.y=e.clientY;refresh()
 })
 canvas.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.id)return
  if(tool==='region'){cutRegion(e);drag=null;return}
  if(mode==='Orbit'&&e.button===0&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)pick(e)
  drag=null
 })
 canvas.addEventListener('pointercancel',e=>{if(!drag||e.pointerId!==drag.id)return;drag=null;rect.hidden=true})
 control.addEventListener('change',()=>refresh())
 function step(dt){
  const v=new V((keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),0,(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0))
  if(!v.lengthSq())return
  v.normalize().applyQuaternion(camera.quaternion);v.y=0;v.normalize()
  const p=camera.position.addScaledVector(v,dt*2.3)
  if(!scan){
   const s=root.scale.x
   p.x=T.MathUtils.clamp(p.x,-3.91*s,4.11*s);p.z=T.MathUtils.clamp(p.z,-3.39*s,3.62*s)
  }
  refresh()
 }
 function draw(ms){
  const dt=Math.min(.06,(ms-previous)/1000);previous=ms
  if(mode==='Walk'&&!session)step(dt)
  if(api.share&&ms-lastPresence>350){
   lastPresence=ms
   api.share(mode==='Walk'?camera.position.toArray():control.target.clone().add(new V(0,1,0)).toArray())
  }
  if(dirty||session){
   renderer.render(scene,camera);dirty=false
   const q=camera.quaternion.clone().invert()
   for(const [k,dir] of [['x',[1,0,0]],['y',[0,1,0]],['z',[0,0,1]]]){
    const el=document.getElementById('axis-'+k)
    if(!el)continue
    const v=new V(...dir).applyQuaternion(q)
    el.setAttribute('transform','translate('+v.x*33+' '+-v.y*33+')')
    document.getElementById('line-'+k).setAttribute('x2',v.x*33)
    document.getElementById('line-'+k).setAttribute('y2',-v.y*33)
   }
  }
 }
 const api={setMode,reset,load,setTool,select,lighting,edit,clearMeasure,scaleTo,
  place(t){api.pending=t;setTool('place')},
  move(k,v){keys[k]=v},
  zoom(f){if(mode==='Orbit'){camera.position.sub(control.target).multiplyScalar(f).add(control.target);control.update()}else{camera.fov=T.MathUtils.clamp(camera.fov*f,35,95);camera.updateProjectionMatrix()}refresh()},
  align(k){if(mode!=='Orbit')setMode('Orbit');let d=camera.position.distanceTo(control.target);camera.position.copy(control.target);camera.position[k]+=d;control.update();refresh()},
  async export(){
   select(null)
   const bin=await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true})
   return new Blob([bin],{type:'model/gltf-binary'})
  },
  async vr(){
   if(session)return
   if(!navigator.xr||!await navigator.xr.isSessionSupported('immersive-vr'))throw Error('Use an immersive WebXR headset on localhost or HTTPS.')
   const s=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']})
   try{
    renderer.xr.enabled=true
    await renderer.xr.setSession(s)
    session=s;setMode('Walk');rig.position.copy(camera.position);rig.position.y=0;camera.position.set(0,0,0)
    notify({mode:'VR'})
    s.addEventListener('end',()=>{session=null;renderer.xr.enabled=false;rig.position.set(0,0,0);setMode('Orbit')})
   }catch(e){
    session=null;renderer.xr.enabled=false;rig.position.set(0,0,0);setMode('Orbit')
    await s.end().catch(()=>{})
    throw e
   }
  },
  others(positions){
   for(const [id,obj] of peers)if(!positions[id]){disposeGraph(obj);peers.delete(id)}
   for(const [id,v] of Object.entries(positions)){
    if(!peers.has(id)){
     const m=new T.Mesh(new T.CapsuleGeometry(.16,.53,6,12),new T.MeshStandardMaterial({color:0x377aff}))
     scene.add(m);peers.set(id,m)
    }
    peers.get(id).position.fromArray(v).y-=.42
   }
   refresh()
  }}
 const watcher=new ResizeObserver(resize)
 resize();load(null);watcher.observe(host);renderer.setAnimationLoop(draw)
 return api
}

