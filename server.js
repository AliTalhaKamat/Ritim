const http=require('node:http'), https=require('node:https'), dns=require('node:dns').promises
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const ip=require('ipaddr.js'), run=require('node:util').promisify(require('node:child_process').execFile)
const ff=path.join(__dirname,'node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe')
const host='127.0.0.1:3791', limit=100*1024*1024
function fail(message){throw Object.assign(new Error(message),{public:true})}
async function download(url,file,signal,hops=0){
 if(hops>4||!['http:','https:'].includes(url.protocol)||url.port||url.username||url.password) fail('Standart bir HTTP veya HTTPS bağlantısı gir.')
 const name=url.hostname.replace(/^\[|\]$/g,'')
 const {address,family}=await dns.lookup(name)
 if(ip.process(address).range()!=='unicast'||family===6&&!ip.parse(address).match(ip.parse('2000::'),3))fail('Yalnızca herkese açık bağlantılar destekleniyor.')
 const response=await new Promise((resolve,reject)=>{
  const client=url.protocol==='https:'?https:http
  client.get(url,{agent:false,signal,family,lookup:(_,opts,cb)=>cb(null,address,family)},resolve).on('error',reject)
 })
 const {statusCode:s,headers:h}=response
 if(s>=300&&s<400&&h.location){response.destroy();return download(new URL(h.location,url),file,signal,hops+1)}
 if(s!==200||/text\/|html|json|mpegurl/i.test(h['content-type'])){response.destroy();fail('Dosyaya erişilemedi. Sayfa adresi yerine doğrudan medya bağlantısını kullan.')}
 const handle=await fs.promises.open(file,'wx')
 let size=0
 try{for await(const chunk of response){
  size+=chunk.length
  if(size>limit||Number(h['content-length'])>limit)fail('Dosya 100 MB sınırını aşıyor.')
  await handle.writeFile(chunk)
 }}finally{await handle.close()}
}
async function convert(dir,format){
 const out=path.join(dir,'ritim.'+format)
 const args=format==='mp3'?['-map','0:a:0','-ac','2','-c:a','libmp3lame','-b:a','192k']:['-map','0:V:0','-map','0:a:0?','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-threads','3','-c:a','aac','-movflags','+faststart']
 await run(ff,['-nostdin','-v','error','-protocol_whitelist','file','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mp3,wav,flac,ogg,aac,avi,mpeg,mpegts','-i',path.join(dir,'input'),'-map_metadata','-1',...args,out],{windowsHide:true,timeout:180000})
 return out
}

function youtubeId(u){
 const host=u.hostname.replace(/^(www|m|music)\./,'')
 if(!['youtube.com','youtu.be'].includes(host))return null
 const id=host==='youtu.be'?u.pathname.split('/')[1]:u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]
 if(!id||!/^[-\w]{11}$/.test(id))fail('Tek bir YouTube videosunun bağlantısını gir.')
 return id
}
async function youtube(id,dir,format){
 const selection=format==='mp3'?'ba[ext=m4a]/ba/b':'bv[height<=720][ext=mp4][vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4][vcodec^=avc1][acodec^=mp4a]/b[ext=webm]'
 const args=['--ignore-config','--no-playlist','--no-progress','--cache-dir',path.join(os.tmpdir(),'ritim-player-cache'),'--concurrent-fragments','4','--socket-timeout','15','--postprocessor-args','Merger+ffmpeg_o:-movflags +faststart','--js-runtimes','node:'+process.execPath,'--ffmpeg-location',ff,'--match-filter','!is_live','--max-filesize',String(limit),'--retries','2','-f',selection,'-o','source.%(ext)s','--','https://www.youtube.com/watch?v='+id]
 try{
 await run(path.join(__dirname,'yt-dlp.exe'),args,{cwd:dir,windowsHide:true,timeout:180000})
 }catch(e){
 if(/private|sign in|members.only/i.test(e.stderr))fail('Bu video için oturum açılması gerekiyor. Herkese açık bir video seç.')
 if(/too large|max.filesize/i.test(e.stderr))fail('Dosya 100 MB sınırını aşıyor.')
 throw e
 }
 const file=(await fs.promises.readdir(dir)).find(x=>/^source\.(mp4|m4a|webm|mkv|opus)$/.test(x))
 if(!file)fail('Video indirilemedi. Canlı yayınlar ve 100 MB üzerindeki dosyalar desteklenmiyor.')
 const src=path.join(dir,file)
 if((await fs.promises.stat(src)).size>limit)fail('Dosya 100 MB sınırını aşıyor.')
 await fs.promises.rename(src,path.join(dir,'input'))
 return file==='source.mp4'
}
// Only public YouTube results are shared. Bound memory and lifetime independently.
const results=new Map(), pending=new Map()
const budget=128*1024*1024
function remember(key,data){
 if(data.length>budget)return
 let total=data.length
 for(const item of results.values())total+=item.length
 for(const [k,item] of results){
  if(total<=budget)break
  total-=item.length
  results.delete(k)
 }
 results.set(key,data)
 const expires=Date.now()+300000
 data.expires=expires
 setTimeout(()=>{if(results.get(key)?.expires===expires)results.delete(key)},300000).unref()
}
async function prepare(link,id,format){
 const dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'ritim-'))
 let retain=false
 let stage='Dosya indirilemedi. Bağlantıyı kontrol et.'
 try{
  const input=path.join(dir,'input')
  const video=id&&format==='mp3'&&results.get(id+'mp4')
  let ready=false
  const started=Date.now()
  if(video)await fs.promises.writeFile(input,video)
  else if(id){
   stage='YouTube videosu indirilemedi. Videonun herkese açık olduğunu kontrol edip tekrar dene.'
   ready=await youtube(id,dir,format)&&format==='mp4'
  }else await download(link,input,AbortSignal.timeout(60000))
  console.log(format,'source',Date.now()-started,'ms')
  stage='Dönüşüm tamamlanamadı. Dosyanın '+(format==='mp3'?'ses':'video')+' içerdiğini kontrol et.'
  const start=Date.now()
  const output=ready?input:await convert(dir,format)
  console.log(format,ready?'copy':'encode',Date.now()-start,'ms')
  if(!id){retain=true;return {output,dir}}
  const data=await fs.promises.readFile(output)
  remember(id+format,data)
  return {data}
 }catch(e){if(e.public)throw e;fail(stage)}
 finally{if(!retain)await cleanup(dir)}
}
async function cleanup(dir){
 await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>{})
}

const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Frame-Options','DENY')
 if(req.headers.host!==host)return res.writeHead(403).end()
 if(req.method==='GET'&&req.url==='/')return fs.createReadStream(path.join(__dirname,'index.html')).pipe(res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}))
 if(req.method!=='POST'||req.url!=='/convert'||req.headers.origin!=='http://'+host||!(Number(req.headers['content-length'])<=8192))return res.writeHead(403).end()
 let dir,key,stage='Bağlantıyı kontrol edip tekrar dene.'
 try{
  let body=''
  for await(const part of req)body+=part
  const {url,format}=JSON.parse(body)
  if(!['mp3','mp4'].includes(format))fail('Geçersiz biçim.')
  const link=new URL(url.match(/https?:\/\/[^\s]+/i)?.[0]||url)
  const id=youtubeId(link)
  key=id?id+format:Symbol()
  let job=pending.get(key)
  if(results.has(key))job={data:results.get(key)}
  if(!job){
   if(pending.size>=2)return res.writeHead(429).end('İki işlem sürüyor. Biraz sonra tekrar dene.')
   job=prepare(link,id,format).finally(()=>pending.delete(key))
   pending.set(key,job)
  }
  const result=await job
  dir=result.dir
  const size=result.data?.length??(await fs.promises.stat(result.output)).size
  res.setHeader('Content-Length',size)
  res.writeHead(200,{'Content-Type':format==='mp3'?'audio/mpeg':'video/mp4','Content-Disposition':'attachment; filename=ritim.'+format})
  if(result.data)return res.end(result.data)
  await require('node:stream/promises').pipeline(fs.createReadStream(result.output),res)
 }catch(e){if(!res.headersSent)res.writeHead(400).end(e.public?e.message:stage)}
 finally{if(dir)await cleanup(dir)}
})
if(require.main===module)server.listen(3791,'127.0.0.1',()=>console.log('http://'+host))
module.exports={convert,ff,server}


