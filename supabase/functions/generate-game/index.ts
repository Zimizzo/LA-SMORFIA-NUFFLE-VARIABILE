import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-organizer-code","Access-Control-Allow-Methods":"POST, OPTIONS"};
function json(data: unknown, status=200){return new Response(JSON.stringify(data),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});}
function shuffle<T>(items:T[]):T[]{const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function eventsPerCard(players:number){return Math.min(12,Math.max(6,Math.ceil(72/players)));}
type Edge={to:number;rev:number;cap:number};
function makeCards(players:number){
  const perCard=eventsPerCard(players), total=players*perCard, base=Math.floor(total/30), extra=total%30;
  const targets=Array(30).fill(base);shuffle(Array.from({length:30},(_,i)=>i)).slice(0,extra).forEach(i=>targets[i]++);

  // Livello 1: flusso bipartito. Garantisce esattamente E eventi per cartella
  // e q oppure q+1 presenze per ciascun evento, senza doppioni nella cartella.
  const source=0, cardStart=1, eventStart=cardStart+players, sink=eventStart+30, graph:Edge[][]=Array.from({length:sink+1},()=>[]);
  const addEdge=(from:number,to:number,cap:number):Edge=>{const f:Edge={to,rev:graph[to].length,cap},r:Edge={to:from,rev:graph[from].length,cap:0};graph[from].push(f);graph[to].push(r);return f;};
  for(let c=0;c<players;c++)addEdge(source,cardStart+c,perCard);
  const refs:Edge[][]=Array.from({length:players},()=>Array(30));
  for(let c=0;c<players;c++)for(const e of shuffle(Array.from({length:30},(_,i)=>i)))refs[c][e]=addEdge(cardStart+c,eventStart+e,1);
  for(let e=0;e<30;e++)addEdge(eventStart+e,sink,targets[e]);
  let flow=0;
  while(true){
    const level=Array(graph.length).fill(-1),queue=[source];level[source]=0;
    for(let qi=0;qi<queue.length;qi++){const v=queue[qi];for(const edge of graph[v])if(edge.cap>0&&level[edge.to]<0){level[edge.to]=level[v]+1;queue.push(edge.to);}}
    if(level[sink]<0)break;
    const it=Array(graph.length).fill(0);
    const dfs=(v:number,f:number):number=>{if(v===sink)return f;for(;it[v]<graph[v].length;it[v]++){const edge=graph[v][it[v]];if(edge.cap>0&&level[edge.to]===level[v]+1){const pushed=dfs(edge.to,Math.min(f,edge.cap));if(pushed){edge.cap-=pushed;graph[edge.to][edge.rev].cap+=pushed;return pushed;}}}return 0;};
    let pushed:number;while((pushed=dfs(source,Number.MAX_SAFE_INTEGER))>0)flow+=pushed;
  }
  if(flow!==total)throw new Error("Non è stato possibile completare la distribuzione degli eventi.");
  const rows=refs.map((edges,i)=>({card_number:i+1,events:edges.map((edge,e)=>edge.cap===0?e+1:null).filter((v):v is number=>v!==null)}));

  // Indici delle coppie di eventi e sovrapposizione fra cartelle.
  const pairUse=Array.from({length:30},()=>Array(30).fill(0));
  const overlap=Array.from({length:players},()=>Array(players).fill(0));
  const has=(row:number[],value:number)=>row.includes(value);
  for(const row of rows)for(let a=0;a<row.events.length;a++)for(let b=a+1;b<row.events.length;b++){const x=row.events[a]-1,y=row.events[b]-1;pairUse[x][y]++;pairUse[y][x]++;}
  for(let i=0;i<players;i++)for(let j=i+1;j<players;j++){const n=rows[i].events.filter(x=>has(rows[j].events,x)).length;overlap[i][j]=overlap[j][i]=n;}

  // Livelli 2 e 3: scambi fra cartelle che preservano tutte le frequenze.
  // La funzione obiettivo penalizza coppie ripetute e sovrapposizioni di 3+ eventi.
  const choose2=(n:number)=>n*(n-1)/2;
  const choose3=(n:number)=>n*(n-1)*(n-2)/6;
  const iterations=Math.min(30000,Math.max(5000,players*players*3));
  for(let step=0;step<iterations;step++){
    if(players<2)break;
    const i=Math.floor(Math.random()*players),j=Math.floor(Math.random()*(players-1));const jj=j>=i?j+1:j;
    const ri=rows[i].events,rj=rows[jj].events;
    const x=ri[Math.floor(Math.random()*ri.length)],y=rj[Math.floor(Math.random()*rj.length)];
    if(ri.includes(y)||rj.includes(x))continue;
    const updates=new Map<number,number>();
    const changePair=(a:number,b:number,d:number)=>{if(a===b)return;const lo=Math.min(a,b),hi=Math.max(a,b),key=lo*30+hi;updates.set(key,(updates.get(key)||0)+d);};
    for(const z of ri)if(z!==x){changePair(x-1,z-1,-1);changePair(y-1,z-1,1);}
    for(const z of rj)if(z!==y){changePair(y-1,z-1,-1);changePair(x-1,z-1,1);}
    let pairDelta=0;
    for(const [key,d] of updates){if(!d)continue;const a=Math.floor(key/30),b=key%30,c=pairUse[a][b];pairDelta+=choose2(c+d)-choose2(c);}
    let tripleDelta=0;
    for(let k=0;k<players;k++)if(k!==i&&k!==jj){
      const hasX=has(rows[k].events,x)?1:0,hasY=has(rows[k].events,y)?1:0;
      const oi=overlap[i][k],oj=overlap[jj][k],ni=oi-hasX+hasY,nj=oj-hasY+hasX;
      tripleDelta+=choose3(ni)-choose3(oi)+choose3(nj)-choose3(oj);
    }
    const delta=pairDelta*10+tripleDelta*4;
    if(delta<=0){
      for(const [key,d] of updates){if(!d)continue;const a=Math.floor(key/30),b=key%30;pairUse[a][b]+=d;pairUse[b][a]+=d;}
      for(let k=0;k<players;k++)if(k!==i&&k!==jj){const hx=has(rows[k].events,x)?1:0,hy=has(rows[k].events,y)?1:0;overlap[i][k]=overlap[k][i]+=(-hx+hy);overlap[jj][k]=overlap[k][jj]+=(-hy+hx);}
      const ix=ri.indexOf(x),iy=rj.indexOf(y);ri[ix]=y;rj[iy]=x;
    }
  }
  let pairCollisions=0,maxPairFrequency=0,maxCardOverlap=0;
  for(let a=0;a<30;a++)for(let b=a+1;b<30;b++){pairCollisions+=choose2(pairUse[a][b]);maxPairFrequency=Math.max(maxPairFrequency,pairUse[a][b]);}
  for(let i=0;i<players;i++)for(let j=i+1;j<players;j++)maxCardOverlap=Math.max(maxCardOverlap,overlap[i][j]);
  return {rows:rows.map(r=>({...r,events:shuffle(r.events)})),perCard,total,base,extra,pairCollisions,maxPairFrequency,maxCardOverlap};
}
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST")return json({error:"Metodo non consentito"},405);
  const expected=Deno.env.get("ORGANIZER_CODE"), supplied=req.headers.get("x-organizer-code");
  if(!expected||!supplied)return json({error:"Codice organizzatore non valido"},401);
  const enc=new TextEncoder();const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(supplied)),crypto.subtle.digest("SHA-256",enc.encode(expected))]);
  const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=aa.length^bb.length;for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];if(diff!==0)return json({error:"Codice organizzatore non valido"},401);
  const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!serviceKey)return json({error:"Configurazione server incompleta"},500);
  const db=createClient(url,serviceKey,{auth:{persistSession:false}});let body:any;try{body=await req.json();}catch{return json({error:"Richiesta non valida"},400);}
  if(body.action==="check")return json({ok:true});
  if(body.action==="reset"){const {error}=await db.from("nuffle_event_marks").delete().gte("event_id",1);if(error)return json({error:error.message},500);return json({ok:true});}
  if(body.action==="cancel-reservation"){if(typeof body.card_id!=="string")return json({error:"Cartella non valida"},400);const {error}=await db.from("nuffle_reservations").delete().eq("card_id",body.card_id);if(error)return json({error:error.message},500);return json({ok:true});}
  if(body.action==="generate"){
    const players=Number(body.players??body.count);if(!Number.isInteger(players)||players<1||players>100)return json({error:"Il numero di giocatori deve essere compreso tra 1 e 100."},400);
    let generated;try{generated=makeCards(players);}catch(e){return json({error:e instanceof Error?e.message:"Errore di generazione"},500);}
    const {error:deleteCardsError}=await db.from("nuffle_cards").delete().gte("card_number",1);if(deleteCardsError)return json({error:deleteCardsError.message},500);
    const {error:deleteMarksError}=await db.from("nuffle_event_marks").delete().gte("event_id",1);if(deleteMarksError)return json({error:deleteMarksError.message},500);
    const {error:deleteReservationsError}=await db.from("nuffle_reservations").delete().gte("created_at","1970-01-01T00:00:00Z");if(deleteReservationsError)return json({error:deleteReservationsError.message},500);
    const {error:insertError}=await db.from("nuffle_cards").insert(generated.rows);if(insertError)return json({error:insertError.message},500);
    return json({ok:true,count:players,players,eventsPerCard:generated.perCard,totalCells:generated.total,baseFrequency:generated.base,extraEvents:generated.extra,pairCollisions:generated.pairCollisions,maxPairFrequency:generated.maxPairFrequency,maxCardOverlap:generated.maxCardOverlap});
  }
  return json({error:"Azione sconosciuta"},400);
});
