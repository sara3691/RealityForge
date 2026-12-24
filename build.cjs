const {buildSync}=require('esbuild'), fs=require('fs')
const licenses=['three','react','react-dom','scheduler','lucide-react'].map(name=>name+'\n'+fs.readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
fs.writeFileSync('THIRD_PARTY.txt',licenses)
const js=buildSync({entryPoints:['src/App.jsx'],bundle:true,minify:true,write:false,define:{'process.env.NODE_ENV':'"production"'},legalComments:'inline',target:'es2021'}).outputFiles[0].text
fs.writeFileSync('RealityForge.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#11141b"><title>RealityForge • 3D Studio</title><style>${fs.readFileSync('src/style.css','utf8')}</style></head><body><div id="root"></div><script>${js.replace(/<\/script/gi,'<\\/script')}</script></body><!--\n${licenses}\n--></html>`)

