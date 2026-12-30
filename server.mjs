import http from 'node:http';
import {readFile} from 'node:fs/promises';
const API='https://generativelanguage.googleapis.com/v1beta';
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
http.createServer(async(req,res)=>{try{
const u=new URL(req.url,'http://localhost');
if(req.method==='GET'&&u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(await readFile(new URL('./index.html',import.meta.url)))}
if(req.method==='GET'&&['/fond.jpg','/miloud-tete.jpg','/salma-tete.jpg'].includes(u.pathname)){const bytes=await readFile(new URL('.'+u.pathname,import.meta.url));res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=3600'});return res.end(bytes)}
if(req.method==='GET'&&u.pathname==='/engines')return json(res,200,{engines:[{id:'flux',type:'image',name:'FLUX.1 Schnell',configured:!!process.env.FLUX_FREE_ENDPOINT},{id:'sd',type:'image',name:'Stable Diffusion',configured:!!process.env.SD_FREE_ENDPOINT},{id:'ltx',type:'video',name:'LTX',configured:!!process.env.LTX_FREE_ENDPOINT},{id:'wan',type:'video',name:'Wan',configured:!!process.env.WAN_FREE_ENDPOINT}],note:'Configuration ne signifie pas disponibilité GPU.'});
if(req.method==='POST'&&u.pathname==='/free-generate'){
return json(res,503,{erreur:'Aucun fournisseur gratuit validé pour la génération automatique.'});
}
if(u.pathname==='/health')return json(res,200,{ok:true,paidEnabled:process.env.ENABLE_PAID_VIDEO==='true'&&!!process.env.CODE_ADMIN&&!!process.env.GEMINI_API_KEY});
if(!['/generer','/video'].includes(u.pathname))return json(res,404,{erreur:'Introuvable'});
if(process.env.ENABLE_PAID_VIDEO!=='true'||!process.env.CODE_ADMIN||!process.env.GEMINI_API_KEY)return json(res,503,{erreur:'Génération payante désactivée'});
if(req.headers['x-code']!==process.env.CODE_ADMIN)return json(res,401,{erreur:'Code refusé'});
const headers={'x-goog-api-key':process.env.GEMINI_API_KEY};
if(req.method==='POST'&&u.pathname==='/generer'){
let raw='';for await(const c of req){raw+=c;if(raw.length>20000)return json(res,413,{erreur:'Requête trop longue'})}
let b;try{b=JSON.parse(raw)}catch{return json(res,400,{erreur:'JSON invalide'})}
if(b.accept_paid_clip!==true)return json(res,400,{erreur:'Confirmation du coût obligatoire'});
const texte=String(b.texte||'').trim().slice(0,4000);if(!texte)return json(res,400,{erreur:'Texte requis'});
const r=await fetch(API+'/interactions',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({model:'gemini-omni-1.2-flash',input:texte,response_format:{type:'video',delivery:'uri',duration:'8s',resolution:'720p',aspect_ratio:b.format==='9:16'?'9:16':'16:9'}})});
const d=await r.json();const video=d.output_video||(d.steps||[]).flatMap(s=>s.content||[]).find(c=>c.type==='video');const id=video?.uri?.match(/files\/([a-z0-9-]+)/i)?.[1];return json(res,r.ok&&id?200:502,r.ok&&id?{id}:{erreur:'Aucune vidéo reçue de Google'});
}
if(req.method==='GET'&&u.pathname==='/video'){const id=u.searchParams.get('id')||'';if(!/^[a-z0-9-]+$/i.test(id))return json(res,400,{erreur:'Identifiant invalide'});const f=await fetch(API+'/files/'+id,{headers});if(!f.ok)return json(res,502,{erreur:'Fichier inaccessible'});const d=await f.json();if(d.state==='FAILED'||d.error)return json(res,502,{erreur:'Vidéo échouée'});if(d.state!=='ACTIVE')return json(res,202,{etat:'en cours'});const v=await fetch(API+'/files/'+id+':download?alt=media',{headers});if(!v.ok)return json(res,502,{erreur:'Téléchargement impossible'});res.writeHead(200,{'Content-Type':'video/mp4','Cache-Control':'no-store'});for await(const c of v.body)res.write(c);return res.end()}
return json(res,405,{erreur:'Méthode refusée'});
}catch{return json(res,500,{erreur:'Erreur serveur'})}}).listen(Number(process.env.PORT||10000),'0.0.0.0');
