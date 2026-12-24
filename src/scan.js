// Rectified stereo for a level, constant-speed left-to-right camera slide.
// Compare the first frame to four later views using truncated absolute differences.
export function stereo(images,w,h,baseline,fov){
 const size=w*h,lum=images.map(im=>{
  const l=new Float32Array(size)
  for(let i=0;i<size;i++)l[i]=im[4*i]*.299+im[4*i+1]*.587+im[4*i+2]*.114
  return l
 })
 const anchor=lum[0],f=.5*w/Math.tan(fov*Math.PI/360)
 const best=new Float32Array(size).fill(1e8),runner=best.slice(),depth=new Float32Array(size)
 const sums=new Float32Array(size),shift=new Int32Array(images.length)
 const radius=4,limit=Math.floor(w*.25)
 for(let d=0;d<=limit;d++){
  for(let j=1;j<images.length;j++)shift[j]=Math.round(d*j/(images.length-1))
  for(let y=0;y<h;y++){
   let s=0
   for(let i=w*y;i<w*(y+1);i++){
    let cost=0
    for(let j=1;j<images.length;j++)cost+=Math.min(38,Math.abs(anchor[i]-lum[j][Math.max(0,i-shift[j])]))
    s+=cost;sums[i]=s+(y?sums[i-w]:0)
   }
  }
  for(let y=radius+1;y<h-radius;y++)for(let x=radius+1+d;x<w-radius;x++){
   const i=y*w+x,b=i+radius*w+radius,t=b-(2*radius+1)*w,g=2*radius+1
   const cost=sums[b]-sums[t]-sums[b-g]+sums[t-g]
   if(cost<best[i]){if(depth[i]<d-1)runner[i]=best[i];best[i]=cost;depth[i]=d}
   else if(d-depth[i]>1&&cost<runner[i])runner[i]=cost
  }
 }
 const points=[],im=images[0],zs=[]
 for(let y=7;y<h-7;y++)for(let x=7;x<w-7;x++){
  const i=y*w+x,d=depth[i]
  if(d<2||d>=limit||best[i]>5000||runner[i]<best[i]*1.08+14)continue
  if(Math.abs(depth[i-2]-d)>2||Math.abs(depth[i+w]-d)>2)continue
  const z=f*baseline/d
  points.push((x-w/2)*z/f,(h/2-y)*z/f,-z,im[4*i],im[4*i+1],im[4*i+2])
  zs.push(z)
 }
 if(zs.length<400)throw Error('Too few feature matches. Use a brighter, textured scene and slide the phone to the right without rotating it.')
 zs.sort((a,b)=>a-b)
 const median=zs[Math.floor(zs.length*.5)],filtered=[]
 const near=zs[Math.floor(zs.length*.01)],far=zs[Math.floor(zs.length*.99)]
 let low=Infinity
 for(let i=0;i<points.length;i+=6){
  if(-points[i+2]>Math.min(far,median*2.8)||-points[i+2]<near)continue
  low=Math.min(low,points[i+1])
  filtered.push(...points.slice(i,i+6))
 }
 for(let i=0;i<filtered.length;i+=6){
  filtered[i+1]-=low;filtered[i+2]+=median
 }
 return {parts:[{points:filtered}],engine:'Quick stereo',pointSize:Math.min(.35,median/f*5.1),frames:images.length,count:filtered.length/6,note:'Depth uses the stated travel distance and field of view. Only surfaces visible in the first frame are represented. No object labels in quick mode.'}
}
function event(target,name){
 return new Promise((resolve,reject)=>{
  const done=e=>{clearTimeout(timer);target.removeEventListener(name,done);target.removeEventListener('error',done)
   if(e?.type===name)resolve()
   else reject(Error('Could not decode video. Try an H.264 MP4 or WebM with a known duration.'))}
  const timer=setTimeout(done,16000)
  target.addEventListener(name,done);target.addEventListener('error',done)
 })
}
export async function processVideo(file,mode,baseline,fov,progress){
 const video=document.createElement('video'),can=document.createElement('canvas'),ctx=can.getContext('2d',{willReadFrequently:true})
 video.muted=true;video.playsInline=true;video.preload='auto'
 const url=URL.createObjectURL(file)
 try{
  const metadata=event(video,'loadedmetadata')
  video.src=url;await metadata
  if(!Number.isFinite(video.duration)||video.duration<.25||!video.videoWidth)throw Error('Choose a recording with at least 0.25 seconds of video and a known duration.')
  const quick=mode==='quick',factor=Math.min(1,(quick?432:1120)/Math.max(video.videoWidth,video.videoHeight))
  can.width=Math.round(video.videoWidth*factor);can.height=Math.round(video.videoHeight*factor)
  const frames=[],n=quick?5:Math.min(48,Math.max(8,Math.round(video.duration*2)))
  for(let i=0;i<n;i++){
   progress('Reading frame '+(i+1)+' of '+n+'…')
   const seek=event(video,'seeked')
   video.currentTime=.001+(video.duration-.05)*i/(n-1);await seek
   ctx.drawImage(video,0,0,can.width,can.height)
   frames.push(quick?ctx.getImageData(0,0,can.width,can.height).data:can.toDataURL('image/jpeg',.9).split(',')[1])
  }
  if(quick){
   progress('Matching pixels and estimating depth…')
   await new Promise(r=>setTimeout(r,60))
   return stereo(frames,can.width,can.height,baseline,fov)
  }
  progress('Reconstructing with COLMAP on the server…')
  const res=await fetch('/reconstruct',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({frames})})
  const data=await res.json().catch(()=>({}))
  if(!res.ok)throw Error(data.error||'Reconstruction failed.')
  return data
 }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
