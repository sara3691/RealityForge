import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

let seed=3
const rand=()=> (seed=seed*16807%2147483647)/2147483647
const materials=new Map(), textures={}
const ink=0x2f3c43, oak=0xc78c57, lightOak=0xedb578, forest=0x257b78, metal=0x50626a
const colors=[0x347bb0,0xe56243,0xf4ba48,0x588989,0xeee6c9,0x365478]
function mat(c){
 if(c?.isMaterial)return c
 if(!materials.has(c)) materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.82}))
 return materials.get(c)
}
function texture(key,w,h,paint){
 if(!textures[key]){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'),w,h)
  const t=textures[key]=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
 }
 return textures[key]
}
function group(p,x=0,y=0,z=0){
 const g=new T.Group();p?.add(g);g.position.set(x,y,z);return g
}
function mesh(p,geo,c,x,y,z){
 const m=new T.Mesh(geo,mat(c));m.castShadow=m.receiveShadow=true;p.add(m);m.position.set(x,y,z);return m
}
function box(p,c,x,y,z,w,h,d,r=0){
 return mesh(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)
}
function cyl(p,c,x,y,z,r,h,b=r){
 return mesh(p,new T.CylinderGeometry(r,b,h,20),c,x,y,z)
}
function ball(p,c,x,y,z,a,b=a,d=a){
 const m=mesh(p,new T.SphereGeometry(1,14,10),c,x,y,z);m.scale.set(a,b,d);return m
}
function panel(p,map,x,y,z,w,h,lit=true){
 let m=mesh(p,new T.PlaneGeometry(w,h),lit?new T.MeshStandardMaterial({map}):new T.MeshBasicMaterial({map}),x,y,z)
 m.castShadow=false;return m
}
// Bake static coloured parts into one draw call per editable item.
function batch(p){
 p.updateWorldMatrix(true,true)
 const inv=p.matrixWorld.clone().invert(),parts=[],old=[]
 p.traverse(o=>{
  if(!o.isMesh || o.material.map || !o.castShadow)return
  const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
  g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
  const a=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<a.length;i+=3)o.material.color.toArray(a,i)
  g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g);old.push(o)
 })
 old.forEach(o=>{o.geometry.dispose();o.removeFromParent()})
 if(parts.length){
  mesh(p,mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.78}),0,0,0)
  parts.forEach(g=>g.dispose())
 }
 return p
}
function shadow(p,x,z,w,d,y=.008){
 const map=texture('shade',128,128,c=>{
  const gr=c.createRadialGradient(64,64,0,64,64,64)
  gr.addColorStop(0,'#231815bc');gr.addColorStop(.56,'#28180f70');gr.addColorStop(1,'#25181400')
  c.fillStyle=gr;c.fillRect(0,0,128,128)
 })
 const m=mesh(p,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.55}),x,y,z)
 m.rotation.x=-Math.PI/2;m.castShadow=false;m.receiveShadow=false
}
function book(p,x,y,z,k,scale=1){
 const g=group(p,x,y,z);g.rotation.y=rand()*.38-.19;g.scale.setScalar(scale)
 box(g,colors[k%6],0,.019,0,.24,.038,.31,.006);box(g,0xfff8e6,.003,.019,.005,.24,.022,.304)
 box(g,0xfaf4db,0,.039,-.065,.12,.002,.046)
}
function plant(p,s=1){
 const g=group(p);g.scale.setScalar(s)
 cyl(g,0xfff3d8,0,.225,0,.24,.45,.17);cyl(g,0xd9c5a7,0,.45,0,.255,.065)
 cyl(g,0x583823,0,.486,0,.222,.012)
 for(let i=0;i<22;i++){
  const a=i*2.4,r=.12+rand()*.38,h=.5+rand()*.72
  const b=group(g);b.rotation.y=a
  const stem=cyl(b,0x547734,r*.44,.47+h*.38,0,.009,h*.82);stem.rotation.z=-Math.atan(r/h)
  const leaf=ball(b,[0x377e43,0x67a03e,0x2a6a42,0x93b952][i%4],r,.47+h*.77,0,.089+rand()*.039,.32,.048)
  leaf.rotation.z=-.2-r*1.7;leaf.rotation.y=rand()*2
 }
 shadow(g,0,0,1.1,1)
}
function chair(p){
 const g=group(p)
 for(let i of [-1,1]){
  for(let j of [-1,1]){
   const l=cyl(g,metal,i*.213,.231,j*.194,.018,.46)
   l.rotation.z=i*.095;l.rotation.x=-j*.1
   cyl(g,ink,i*.234,.025,j*.215,.023,.05)
  }
  cyl(g,metal,i*.189,.62,.2,.019,.42).rotation.x=.09
 }
 box(g,forest,0,.47,0,.51,.075,.495,.035)
 box(g,0x2a8986,0,.785,.235,.525,.308,.064,.032).rotation.x=.12
 box(g,0x184f54,0,.87,.283,.166,.032,.007,.003)
 shadow(g,0,0,1,.93)
}
function desk(p,k,teacher=false){
 const w=teacher?1.85:1.18,d=teacher?.78:.63
 box(p,0xac6e3e,0,.748,0,w,.066,d,.018)
 box(p,lightOak,0,.784,0,w+.015,.034,d+.012,.014)
 box(p,teacher?oak:metal,0,teacher?.44:.656,-d*.39,w-.095,teacher?.55:.123,.038)
 for(let i of [-1,1]){
  for(let j of [-1,1]){
   let x=i*(w/2-.075),z=j*(d/2-.065)
   box(p,metal,x,.365,z,.042,.72,.042)
   box(p,ink,x,.023,z,.055,.045,.055)
   shadow(p,x,z,.21,.2)
  }
  box(p,metal,i*(w/2-.075),.23,0,.034,.032,d-.095)
 }
 shadow(p,0,0,w*1.5,d*1.74)
 if(teacher){
  box(p,oak,.57,.405,0,.49,.66,.67)
  for(let i=0;i<3;i++)book(p,-.65,.802+.048*i,.015,i,1.24)
  box(p,0xd4dcdf,.12,.819,-.06,.52,.035,.36,.012)
  box(p,ink,.12,.99,.113,.52,.35,.026,.012).rotation.x=.17
  ball(p,0xadb9ba,.12,.99,.13,.032,.032,.006)
  cyl(p,0xf4d794,.69,.892,.13,.073,.18)
  for(let j=0;j<5;j++)cyl(p,colors[j],.662+j*.014,1,.13,.009,.21+rand()*.12).rotation.z=.26-j*.12
 } else if(k%3!==1){
  book(p,k%2?.26:-.21,.803,0,k)
  if(k%4===0)book(p,-.21,.842,0,3)
  cyl(p,0x314d60,k%2?-.08:.04,.812,.01,.011,.24).rotation.x=1.58
 }
}
export const types=['Desk','Chair','Plant','Bookcase','Teacher desk','Bench']
export function furniture(type,k=0){
 let g=group()
 if(type==='Desk'||type==='Teacher desk')desk(g,k,type==='Teacher desk')
 if(type==='Chair')chair(g)
 if(type==='Plant')plant(g)
 if(type==='Bench'){
  box(g,lightOak,0,.45,0,1.5,.09,.45,.025)
  for(let i of [-.62,.62])box(g,ink,i,.22,0,.07,.44,.38)
  shadow(g,0,0,2,.8)
 }
 if(type==='Bookcase'){
  box(g,0x885832,0,.65,-.192,1.55,1.3,.04)
  for(let x of [-.76,0,.76])box(g,oak,x,.65,0,.047,1.3,.43)
  for(let j=0;j<4;j++){
   const y=.072+j*.407
   box(g,lightOak,0,y,0,1.6,.055,.452)
   if(j<3)for(let side of [-.719,.035]){
    for(let i=0;i<6+rand()*4;i++){
     const h=.21+rand()*.125,x=side+.043+i*.067
     box(g,colors[Math.floor(rand()*6)],x,y+h/2+.029,.02,.062,h,.303)
     box(g,0xf7efd6,x,y+.1,.173,.06,.023,.005)
    }
   }
  }
  shadow(g,0,0,2.3,.9)
  const a=group(g,.49,1.323,0);plant(a,.42)
  book(g,-.38,1.323,0,2,1.14);book(g,-.38,1.369,0,1)
 }
 return batch(g)
}

function floorMap(){
 return texture('wood',1536,1536,(c,w,h)=>{
  c.fillStyle='#977655';c.fillRect(0,0,w,h)
  for(let y=0;y<h;y+=44){
   for(let x=-rand()*330;x<w;x+=345){
    const hue=29+rand()*5
    c.fillStyle='hsl('+hue+' 52% '+(66+rand()*9)+'%)';c.fillRect(x,y,344,43)
    for(let j=0;j<80;j++){
     c.fillStyle=rand()>.5?'#76331b12':'#fff8dd24'
     c.fillRect(x+rand()*228,y+rand()*42,rand()*117,.25+rand()*.95)
    }
   }
  }
  for(let i=0;i<4;i++){
   c.rotate(Math.PI/2);c.translate(0,-h)
   const gr=c.createLinearGradient(0,0,0,67)
   gr.addColorStop(0,'#411e0a73');gr.addColorStop(1,'#37221800')
   c.fillStyle=gr;c.fillRect(0,0,w,67)
  }
 })
}
function chalk(){
 return texture('board',1536,570,(c,w,h)=>{
  c.fillStyle='#194f46';c.fillRect(0,0,w,h)
  for(let j=0;j<16000;j++){c.fillStyle='#eeeeee0c';c.fillRect(rand()*w,rand()*h,rand()*44,rand()*3)}
  c.fillStyle=c.strokeStyle='#ebf3dc';c.lineWidth=4
  c.font='italic 56px Georgia';c.fillText('Pythagorean Theorem',75,99)
  c.beginPath();c.moveTo(70,125);c.lineTo(590,122);c.stroke()
  c.font='italic 79px Georgia';c.fillText('a² + b² = c²',112,283)
  c.font='italic 46px Georgia';c.fillText('3² + 4² = 5²',138,395);c.fillText('9 + 16 = 25',141,475)
  c.beginPath();c.moveTo(825,448);c.lineTo(825,115);c.lineTo(1325,448);c.closePath();c.stroke()
  c.strokeRect(825,402,47,46)
  c.fillStyle='#fce295';c.fillText('a',759,282);c.fillText('b',1068,504);c.fillText('c',1097,247)
  for(let i=0;i<16000;i++){c.fillStyle='#194f4655';c.fillRect(rand()*w,rand()*h,rand()*5,rand()*4)}
 })
}
function glass(){
 return texture('sky',640,768,(c,w,h)=>{
  let gr=c.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#aaddff');gr.addColorStop(.64,'#f6fcff');gr.addColorStop(1,'#d1e8cc')
  c.fillStyle=gr;c.fillRect(0,0,w,h)
  for(let i=0;i<110;i++){
   c.beginPath();c.fillStyle=['#8bbc7365','#b1d28092','#76ab8875'][i%3]
   c.arc(rand()*w,500+rand()*330+110*Math.sin(i*.5),20+rand()*87,0,7);c.fill()
  }
 })
}
export function classroom(){
 seed=3
 const root=group(),structure=group(root),items=[],windows=[]
 const add=(type,x,z,a=0,k=0)=>{
  const o=furniture(type,k);o.position.set(x,0,z);o.rotation.y=a
  root.add(o);items.push(o);o.userData.type=type;return o
 }
 const ivory=0xfff4dc, trim=0xfff7e6,green=0x7caeaa
 box(structure,0x4a5054,0,-.207,0,8.58,.3,7.65,.05)
 box(structure,oak,0,-.067,0,8.56,.128,7.64,.022)
 let floor=panel(structure,floorMap(),0,.001,0,8.54,7.62)
 floor.rotation.x=-Math.PI/2
 const rear=group(structure,0,0,-3.7),left=group(structure,-4.17,0,0)
 left.rotation.y=Math.PI/2
 for(let [wall,len] of [[rear,8.55],[left,7.62]]){
  box(wall,green,0,.55,0,len,1.1,.2)
  box(wall,trim,0,1.09,.01,len,.065,.237)
  box(wall,0x526862,0,.079,.109,len,.156,.045)
  box(wall,trim,0,3.366,0,len,.08,.23)
 }
 box(rear,ivory,0,2.211,0,8.55,2.232,.2)
 box(left,ivory,0,3.129,0,7.62,.44,.2)
 for(let x of [-3.545,-1.18,1.18,3.545])box(left,ivory,x,2,0,.524,1.84,.2)
 for(let x of [-2.36,0,2.36]){
  let pane=panel(left,glass(),x,2,-.06,1.88,1.82,false)
  pane.material.side=T.DoubleSide;windows.push(pane)
  for(let i of [-1,1]){
   box(left,trim,x+i*.92,2,.05,.095,1.9,.2)
   box(left,trim,x,2+i*.9,.05,1.93,.085,.2)
  }
  box(left,trim,x,2,.045,.075,1.8,.097)
  box(left,trim,x,2.32,.045,1.88,.066,.097)
  box(left,trim,x,1.073,.135,2.03,.087,.33)
  box(left,0xc8975b,x,2.961,.139,2.026,.09,.11)
  for(let y of [2.86,2.81,2.76])box(left,0xe3be83,x,y,.133,1.95,.047,.067)
 }
 box(rear,0x80512f,-.56,1.923,.159,4.25,1.595,.116)
 box(rear,0xffcf86,-.56,1.923,.214,4.18,1.535,.024)
 panel(rear,chalk(),-.56,1.923,.229,4.084,1.454)
 box(rear,lightOak,-.56,1.124,.248,4.29,.066,.194)
 box(rear,0xd09b56,.77,1.185,.283,.224,.059,.089)
 for(let x of [-2,-1.7])box(rear,0xffffff,x,1.169,.265,.16,.024,.028)
 // Wall clock, cork pinboard, and a timber door with frosted glass
 const clock=group(rear,2.13,2.73,.156)
 for(let [r,c,z] of [[.279,ink,0],[.24,0xfff8ee,.031]])cyl(clock,c,0,0,z,r,.048).rotation.x=Math.PI/2
 for(let i=0;i<12;i++){
  let a=i*Math.PI/6;box(clock,ink,.196*Math.cos(a),.196*Math.sin(a),.06,.032,.014,.011).rotation.z=a
 }
 box(clock,ink,.045,.066,.068,.018,.175,.009).rotation.z=-.6
 box(clock,ink,-.053,.018,.071,.13,.022,.009).rotation.z=-.32
 box(rear,0x95603a,3.27,1.232,.146,1.313,2.464,.16)
 box(rear,0xd99757,3.27,1.183,.224,1.126,2.366,.033)
 box(rear,0x855839,3.27,1.71,.254,.72,.82,.037)
 box(rear,0xb6dfe5,3.27,1.71,.276,.63,.735,.023)
 box(rear,ink,2.85,1.045,.282,.075,.224,.03);box(rear,ink,2.937,1.056,.325,.19,.038,.046)
 box(rear,oak,-3.375,2,.151,1.093,1.421,.094)
 box(rear,0x996444,-3.375,2,.203,.984,1.318,.018)
 for(let i=0;i<6;i++){
  const x=-3.59+i%2*.427,y=2.416-Math.floor(i/2)*.41
  box(rear,[0xf7e4ae,0xe7efe9,0x8dc4ce,0xf39a7a][i%4],x,y,.224,.31,.348,.012).rotation.z=rand()*.29-.145
  ball(rear,ink,x,y+.135,.239,.018)
  for(let j=0;j<3;j++)box(rear,0x817064,x,y+.04-j*.05,.234,.19-j*.017,.012,.004)
 }
 batch(structure)
 // Close the cutaway for first-person and headset views.
 const enclosure=group(root)
 for(const [x,z,length,angle] of [[4.17,0,7.62,-Math.PI/2],[0,3.7,8.55,Math.PI]]){
  const wall=group(enclosure,x,0,z);wall.rotation.y=angle
  box(wall,ivory,0,2.23,0,length,2.34,.2)
  box(wall,green,0,.55,0,length,1.1,.2)
  box(wall,trim,0,1.08,0,length,.065,.245)
  box(wall,0x526862,0,.079,.109,length,.156,.045)
  for(let i=-2;i<=2;i+=2){
   box(wall,oak,i,1.99,.121,1.15,1.12,.063)
   box(wall,0xfff0d8,i,1.99,.158,1.06,1.03,.018)
   for(let j=0;j<5;j++)box(wall,colors[(i+2+j)%6],i-.36+j*.18,1.6+.09*(j+1),.172,.134,.18*(j+1),.012)
  }
 }
 box(enclosure,ivory,0,3.45,0,8.5,.12,7.6)
 for(let x of [-2,0,2])for(let z of [-1.7,1.7])box(enclosure,0xffffff,x,3.368,z,1.26,.06,.34)
 enclosure.traverse(o=>o.castShadow=false)
 enclosure.visible=false
 for(let row=0;row<3;row++)for(let col=0;col<4;col++){
  const x=[-2.62,-.97,1.05,2.7][col],z=-.94+row*1.57
  add('Desk',x,z,0,col+row*4);add('Chair',x,z+.55,rand()*.2-.1)
 }
 add('Teacher desk',-.98,-2.284,Math.PI)
 add('Chair',-.97,-2.992,Math.PI-.24)
 add('Plant',-3.52,-3.06)
 add('Bookcase',-3.808,2.491,Math.PI/2)
 add('Bookcase',-3.808,.857,Math.PI/2)
 add('Plant',1.967,-3.108).scale.setScalar(.81)
 return {root,items,windows,enclosure}
}
