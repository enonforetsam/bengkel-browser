'use strict';

// Bake a fixed pixel grid for offline use. This is the same 8×8 Bayer order and
// eight inks used by the moving panorama in site/landing.js.
const {deflateSync} = require('node:zlib');
const inks = ['ffffff','e5efff','acd3ff','68dbcd','5a98fb','345fff','2346bb','142d73'];
const order = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,
  12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,
  3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,
  15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
const clamp = t => Math.max(0,Math.min(t,1));
const smooth = t => {const v=clamp(t);return v*v*(3-2*v);};
const quantize = (x,y,tone) => Math.max(0, Math.min(7,Math.floor(tone + (order[(y&7)*8+(x&7)]+.5)/64)));

// A tiny indexed PNG writer keeps the gallery self-contained and needs no
// runtime drawing, remote requests, font rasterisation or native dependencies.
function png(w,h,bitmap,palette) {
  const uint = n => {const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b;};
  function chunk(type,bytes){
    const body=Buffer.concat([Buffer.from(type),bytes]);
    let crc=-1;
    for(const b of body){
      crc^=b;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    return Buffer.concat([uint(bytes.length),body,uint(~crc)]);
  }
  const scanlines=Buffer.alloc((w+1)*h);
  for(let y=0;y<h;y++)scanlines.set(bitmap.subarray(y*w,(y+1)*w),y*(w+1)+1);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(w),uint(h),Buffer.from([8,3,0,0,0])])),
    chunk('PLTE',Buffer.from(palette.join(''),'hex')),
    chunk('IDAT',deflateSync(scanlines,{level:9})),
    chunk('IEND',Buffer.alloc(0))
  ]);
}
function noise(x){
  const hash=i=>{
    let v=Math.imul(i^515,0x45d9f3b);
    v=Math.imul(v^v>>>16,0x45d9f3b);
    return ((v^v>>>16)>>>0)/4294967296;
  };
  const i=Math.floor(x);
  return hash(i)+(hash(i+1)-hash(i))*smooth(x-i);
}
function scene(w,h,seed,layout='card'){
  const panorama=layout==='rail'||layout==='banner';
  const compact=layout==='compact';
  const pixels=new Uint8Array(w*h);
  const set=(x,y,t)=>{
    if(x>=0&&y>=0&&x<w&&y<h)pixels[y*w+x]=quantize(x,y,t);
  };
  const stamp=(x,y,lines)=>lines.forEach((row,j)=>{
    for(let i=0;i<row.length;i++)if(row[i]!=='.')set(x+i,y+j,+row[i]);
  });
  const sunX=w/2+(panorama?-27:seed%2?49:-49),sunY=panorama?18:13+seed%4;
  const radius=panorama?11:6;
  for(let x=0;x<w;x++){
    const dx=x-w/2;
    // Leave a pale clearing around the foreground subject. The same bitmap
    // crops from the centre as the surrounding grid changes column count.
    const bank=compact?smooth((Math.abs(dx)-18)/32):smooth((Math.abs(dx)-18)/47);
    const heights=[0,1,2,3].map(k=>{
      const u=x+seed*427+k*1431;
      const ridge=17*(noise(u/31)-.5)+7*(noise(u/12)-.5)+3*(noise(u/4)-.5)+1.7*noise(u);
      return panorama? h*(.39+k*.135)+ridge : h*(.49+k*.162)+ridge+(1-bank)*21;
    });
    for(let y=0;y<h;y++){
      const v=y/h;
      const mist=noise(seed*67+y*.18+x*.015)-.5;
      let tone=smooth((v+.04)/.78)*(1.75+mist*.76);
      const dist=Math.hypot(x-sunX,y-sunY);
      const sun=panorama||(!compact&&seed%4!==2);
      if(sun&&dist<=radius)tone=3.35-.95*(y-sunY)/radius;
      if(sun&&((y===sunY+2&&x>sunX-radius-7&&x<sunX+2)||
         (y===sunY-3&&x>sunX+1&&x<sunX+radius+6)))tone=.35;
      if(!panorama&&!compact&&seed%4===2){
        // A low cloud bank instead of a sun on the more open horizons.
        const span=Math.abs(dx)+Math.sin(y*.5)*1.5;
        if((y===17&&span>39&&span<61)||(y===15&&span>46&&span<58))tone=1.5;
      }
      heights.forEach((peak,k)=>{
        if(y<peak)return;
        const fade=smooth((y-peak)/13);
        tone=2.9+k*1.05-fade*1.65+mist*.75+.3*noise(x/7);
        if(!panorama)tone*=.68+.29*bank;
      });
      if(!panorama){
        // The lower bank fades into a pale pool of light under the illustration.
        tone*=.46+.54*smooth((Math.abs(dx)-19)/24);
        const shore=48+4*noise((x+seed*102)/25);
        if(y>=shore)tone=1.15+.8*noise(y*1.7+x*.041)+.55*bank;
      }
      set(x,y,tone);
    }
  }
  const flockX=sunX>w/2?w/2-53:w/2+42;
  if(!compact&&(panorama||seed%3!==1)){
    stamp(flockX,13,['5...5','.5.5.','..5..']);
    stamp(flockX+7,9,['5.5','.5.']);
  }
  if(panorama){
    const ground=x=>45+Math.round(2*noise(x*.13)-Math.abs(x-w/2)*.14+2*Math.sin(x*.12));
    for(let x=0;x<w;x++){
      const edge=ground(x);
      for(let y=edge;y<h;y++){
        const path=Math.abs(x-w/2+5-9*Math.sin((y-46)*.27));
        const tone=path<1+(y-44)*.16 ? 1.5+.05*(y-44) : 4.8+noise(.13*x+y*.06)+.06*(y-edge);
        set(x,y,tone);
      }
    }
    // Workshop with a striped awning and the Four panes window.
    stamp(w/2-14,27,[
      '........766667.............',
      '.....7776000067777777777...',
      '....760000000000006655557..',
      '...76666666666666665555557.',
      '....700701100110075555557..',
      '....707707407470076444447..',
      '....707707407470076474747..',
      '....707707407470076474747..',
      '....766666666666676444447..',
      '...7550055005500557555557..',
      '...7550055005500557555557..',
      '..75500055005500055755557..',
      '..76677766776677766766667..',
      '....705557033303375444447..',
      '....705557033303375444447..',
      '....705557000000075447747..',
      '....705357033303375447747..',
      '....705557033303375447747..',
      '....705557000000075444447..',
      '....766667666666676666667..'
    ]);
    for(const [offset,height,lean] of [[22,22,3],[-22,13,-2],[-42,25,4],[49,12,-2]]){
      const base=w/2+offset, y0=ground(base);
      for(let i=0;i<height;i++){
        const x=base+Math.round(lean*Math.sin(1.57*i/height));
        set(x,y0-i,7);set(x+1,y0-i,6);
      }
      const top=y0-height;
      for(const [length,drop,bow] of [[-9,3,3],[9,3,3],[6,-3,1],[-5,-5,1],[4,7,2],[-6,6,2]]){
        for(let i=0;i<=14;i++){
          const t=i/14, x=base+lean+Math.round(length*t), y=top+Math.round(drop*t-4*bow*t*(1-t));
          set(x,y,6);if(i<13)set(x,y+1,7);
        }
      }
    }
  }
  if(layout==='banner'){
    // Fade to the paper in the same grid, so the horizon can sit by the wordmark.
    for(let x=0;x<w;x++){
      const ink=smooth(Math.min(x,w-x-1)/(w*.34));
      for(let y=0;y<h;y++)set(x,y,pixels[y*w+x]*ink);
    }
  }
  return pixels;
}

function styles(){
  const token=(name,w,h,seed,layout)=>{
    const bytes=png(w,h,scene(w,h,seed,layout),inks);
    return '  --bk-dither-'+name+':url("data:image/png;base64,'+bytes.toString('base64')+'");';
  };
  const roles=['student','teacher','tutor','builder','shop','small','entrepreneur','freelance'];
  return [':root{', token('workshop',144,68,4,'rail'),
    token('banner',220,68,4,'banner'),token('compact',112,58,9,'compact'),
    ...roles.map((key,i)=>token(key,272,58,17+i)), '}',
    ...roles.map(key=>'.pk-'+key+'{--bk-scene:var(--bk-dither-'+key+')}')].join('\n');
}
if(require.main===module)process.stdout.write(styles()+'\n');
module.exports={order,inks,scene,styles,quantize};
