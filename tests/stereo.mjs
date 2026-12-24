import {stereo} from '../src/scan.js'
import assert from 'node:assert/strict'

// Five fronto-parallel images. With f = 80 pixels, b = 0.2 m and d = 8 or 16 px,
// the two surfaces must be exactly 2 m and 1 m from the camera.
const w=160,h=100
let seed=7
const rand=()=> (seed=seed*16807%2147483647)%256
const noise=Uint8Array.from({length:(w+16)*h},rand)
const frames=Array.from({length:5},(_,t)=>{
 const im=new Uint8Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const v=noise[y*(w+16)+x+(y<h/2?2:4)*t]
  im.fill(v,(y*w+x)*4,(y*w+x)*4+3)
 }
 return im
})
const data=stereo(frames,w,h,.2,90)
const zs=data.parts[0].points.filter((_,i)=>i%6===2).sort((a,b)=>a-b)
const gap=zs[Math.floor(.8*zs.length)]-zs[Math.floor(.2*zs.length)]
assert(Math.abs(gap-1)<1e-5)
assert(data.count>6000)
assert.throws(()=>stereo(Array(5).fill(frames[0]),w,h,.2,90),/Too few/)
console.log('Stereo test passed. Two planes separated by',gap.toFixed(3),'m.')

