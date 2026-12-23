'use strict';
// Used by the benchmark and a classic same-origin worker. No project content leaves the browser.
if(typeof importScripts==='function')importScripts('map.js');
function solve(graph,kernel){
  const seed=BengkelMap.layout(graph,true),n=seed.nodes.length, m=seed.edges.length;
  const positions=new Float64Array(n*2);
  if(kernel&&n<=768&&m<=8192){
    const points=new Float64Array(kernel.memory.buffer,kernel.nodes(),5*n);
    const links=new Uint32Array(kernel.memory.buffer,kernel.links(),3*m);
    const index=new Map();
    seed.nodes.forEach(({id,x,y,kind},i)=>{
      index.set(id,i);points.set([x,y,0,0,Number(kind==='project')],i*5);
    });
    seed.edges.forEach((e,i)=>links.set([index.get(e.from),index.get(e.to),Number(e.kind==='has')],i*3));
    if(!kernel.settle(n,m,n>400?160:320))throw Error('Invalid graph');
    for(let i=0;i<n;i++){
      positions[2*i]=points[5*i];positions[2*i+1]=points[5*i+1];
    }
    if(!positions.every(Number.isFinite))throw Error('Invalid position');
    return {positions,engine:'wasm'};
  }
  BengkelMap.layout(graph).nodes.forEach(({x,y},i)=>{positions[2*i]=x;positions[2*i+1]=y});
  return {positions,engine:'js'};
}
if(typeof module==='object')module.exports=solve;
else {
  const kernel=fetch('layout.wasm').then(r=>r.arrayBuffer()).then(bytes=>WebAssembly.instantiate(bytes))
    .then(r=>r.instance.exports).catch(()=>null);
  self.onmessage=async({data})=>{
    let out;
    try { out=solve(data,await kernel); }
    catch { out=solve(data,null); }
    self.postMessage(out,[out.positions.buffer]);
  };
}
