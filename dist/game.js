'use strict';
const canvas=document.querySelector('#world'),ctx=canvas.getContext('2d'),portrait=document.querySelector('#portrait'),pc=portrait.getContext('2d');
const $=s=>document.querySelector(s),clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),lerp=(a,b,t)=>a+(b-a)*t;
let dirty=true,previousMode='',playTime=0,nextLook=7.5,lookTime=0,runPhase=0,lean=0,bonusPoints=0,lastZone=-1,acc=0;
const ZONE_LENGTH=230, LOOK_DURATION=1.75, zones=[{name:'Pinhal',trees:[0,1,3,4],road:'#b39a69',grass:'#647e42'},{name:'Marginal atlântica',trees:[2,4,0,5],road:'#b99e72',grass:'#a4a268'},{name:'Aldeia',trees:[1,3,4,5],road:'#a6a6a0',grass:'#78905a'},{name:'Montanha',trees:[0,3,1,4],road:'#906747',grass:'#586e42'}];
const zoneIndex=d=>Math.floor(Math.max(0,d)/ZONE_LENGTH)%zones.length;
const biomeAt=()=>{let x=distance/ZONE_LENGTH,i=Math.floor(x)%zones.length,b=clamp((x%1-.82)/.18,0,1);return {i,j:(i+1)%zones.length,b:b*b*(3-2*b)}};
let W=0,H=0,dpr=1,horizon=0,focal=0,mode='menu',last=0,distance=0,score=0,treats=0,speed=12,lane=0,px=0,jump=0,jv=0,slide=0,objects=[],spawnAt=0,toastUntil=0,best=0;
try{best=Number(localStorage.getItem('skydash-best'))||0}catch(e){}$('#best').textContent=best;
function resize(){dpr=Math.min(devicePixelRatio||1,1.5);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);horizon=H*.25;focal=Math.min(W*.84,H*.69);terrainCache.clear();dirty=true}
const terrainCache=new Map();window.addEventListener('resize',resize);resize();
function project(x,z,y=0){const s=focal/(z+5);return [W/2+x*s,horizon+(H*.62*5-y*focal)/(z+5),s]}
function poly(c,pts,fill,stroke){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.stroke()}}
function ellipse(c,x,y,rx,ry,col,rotation=0){if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,rotation,0,Math.PI*2);c.fillStyle=col;c.fill()}
function gradient(c,x,y,r,light,dark){let g=c.createRadialGradient(x-r*.35,y-r*.35,0,x,y,r*1.25);g.addColorStop(0,light);g.addColorStop(1,dark);return g}
function oval(c,x,y,rx,ry,light,dark,rot=0){ellipse(c,x,y,rx,ry,gradient(c,x,y,Math.max(rx,ry),light,dark),rot)}
function line(c,a,b,width,color){c.beginPath();c.moveTo(...a);c.lineTo(...b);c.lineWidth=width;c.lineCap='round';c.strokeStyle=color;c.stroke()}
function plane(x1,x2,z1,z2,color){poly(ctx,[project(x1,z1),project(x2,z1),project(x2,z2),project(x1,z2)],color)}
function box(x,z,w,d,h,front,top,side,y=0){if(z<-.8)return;const a=project(x-w/2,z,y),b=project(x+w/2,z,y),c=project(x+w/2,z+d,y),e=project(x-w/2,z+d,y),at=project(x-w/2,z,y+h),bt=project(x+w/2,z,y+h),ct=project(x+w/2,z+d,y+h),et=project(x-w/2,z+d,y+h);poly(ctx,[e,a,at,et],side);poly(ctx,[b,c,ct,bt],side);poly(ctx,[at,bt,ct,et],top);poly(ctx,[a,b,bt,at],front)}
const art={dog:[],run:[],glance:[],trees:[],obstacles:[],scenes:[],paths:[],tree:null,crate:null,road:null,grass:null,sky:null};
function sliceAtlas(img,index,trim=false,cols=2,rows=2){
 const halfW=Math.floor(img.naturalWidth/cols),halfH=Math.floor(img.naturalHeight/rows);
 let c=document.createElement('canvas');c.width=halfW;c.height=halfH;let a=c.getContext('2d',{willReadFrequently:trim});
 a.drawImage(img,(index%cols)*halfW,Math.floor(index/cols)*halfH,halfW,halfH,0,0,halfW,halfH);
 if(!trim)return c;
 let pixels=a.getImageData(0,0,halfW,halfH),d=pixels.data,l=halfW,r=0,t=halfH,b=0;
 if(trim==='matte'){for(let i=0;i<d.length;i+=4){let mn=Math.min(d[i],d[i+1],d[i+2]),mx=Math.max(d[i],d[i+1],d[i+2]);if(mx-mn<32&&mn>193)d[i+3]*=1-Math.min(1,(mn-193)/43)}a.putImageData(pixels,0,0)}
 for(let y=0;y<halfH;y++)for(let x=0;x<halfW;x++)if(d[(y*halfW+x)*4+3]>35){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 if(r<=l||b<=t)return c;
 let out=document.createElement('canvas');out.width=r-l+1;out.height=b-t+1;out.getContext('2d').drawImage(c,l,t,out.width,out.height,0,0,out.width,out.height);out.cellW=halfW;out.cellH=halfH;out.originX=l;out.originY=t;return out;
}
function repeatedTexture(tile,count){let c=document.createElement('canvas');c.width=tile.width*count;c.height=tile.height;let g=c.getContext('2d');for(let i=0;i<count;i++)g.drawImage(tile,i*tile.width,0);return c}
function loadAtlas(src,onload){let im=new Image();im.onload=()=>{try{onload(im);dirty=true}catch(e){console.warn('Asset:',e)}};im.src=src}
loadAtlas('sky-sprites.webp',im=>{
 art.dog=[0,1,2,3].map(i=>sliceAtlas(im,i,true));drawPortrait();
});
loadAtlas('park-assets.webp',im=>{
 art.road=repeatedTexture(sliceAtlas(im,0),3);art.grass=repeatedTexture(sliceAtlas(im,1),5);art.tree=sliceAtlas(im,2,'matte');art.crate=sliceAtlas(im,3,'matte');terrainCache.clear();
});
loadAtlas('park-horizon.webp',im=>{art.sky=im});
loadAtlas('sky-run-v3.webp',im=>{art.run=Array.from({length:6},(_,i)=>sliceAtlas(im,i,true,3,2))});
loadAtlas('sky-glance-v3.webp',im=>{art.glance=Array.from({length:4},(_,i)=>sliceAtlas(im,i,true))});
loadAtlas('trees-v3.webp',im=>{art.trees=Array.from({length:6},(_,i)=>sliceAtlas(im,i,true,3,2))});
loadAtlas('obstacles-v3.webp',im=>{art.obstacles=Array.from({length:6},(_,i)=>sliceAtlas(im,i,true,3,2))});
loadAtlas('scenes-v3.webp',im=>{art.scenes=Array.from({length:4},(_,i)=>sliceAtlas(im,i,false))});
loadAtlas('paths-v3.webp',im=>{art.paths=Array.from({length:4},(_,i)=>repeatedTexture(sliceAtlas(im,i,false),3));terrainCache.clear()});
function drawPortrait(){pc.clearRect(0,0,portrait.width,portrait.height);if(art.dog[3]){const a=art.dog[3],h=portrait.height-7,w=h*a.width/a.height;pc.drawImage(a,(portrait.width-w)/2,4,w,h)}else dog(pc,110,76,1.02,0,true)}
function sprite(c,img,x,y,h,maxWidth=Infinity){if(!img)return;let w=h*img.width/img.height;if(w>maxWidth){h*=maxWidth/w;w=maxWidth}c.drawImage(img,x-w/2,y-h,w,h)}
function backgroundImage(img,alpha=1){if(!img)return;let iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,targetH=horizon+24,view=W/targetH,sw=iw,sh=ih;if(view>iw/ih)sh=iw/view;else sw=ih*view;ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(img,(iw-sw)/2,ih-sh,sw,sh,0,0,W,targetH);ctx.restore()}
function sky(){let g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#83b1c8');g.addColorStop(.26,'#d4d8c0');g.addColorStop(1,'#6e8053');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);let z=biomeAt();backgroundImage(art.scenes[z.i]||art.sky);if(z.b>0)backgroundImage(art.scenes[z.j]||art.sky,z.b)}
const FAR=125,road=3.45,TEX_PERIOD=3.6,TERRAIN_FRAMES=24;
function paintTexture(c,tex,x,y,w,h,z,z2,period,phase){if(w<=0)return;let amount=Math.max(1,Math.min(tex.height-1,(z-z2)*tex.height/period));let sy=(((period-(z+phase)%period)%period+period)%period)*tex.height/period;let first=Math.max(.001,Math.min(amount,tex.height-sy));c.drawImage(tex,0,sy,tex.width,first,x,y,w,h*first/amount+.5);if(first<amount)c.drawImage(tex,0,0,tex.width,amount-first,x,y+h*first/amount,w,h*(amount-first)/amount+.5)}
function terrainFrame(index,frame){
 let key=index+':'+frame;if(terrainCache.has(key))return terrainCache.get(key);
 const scale=Math.min(.68,720/Math.max(W,H)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(W*scale));c.height=Math.max(1,Math.round(H*scale));let g=c.getContext('2d');g.scale(c.width/W,c.height/H);g.imageSmoothingEnabled=true;
 let startY=Math.floor(project(0,FAR)[1]),step=Math.max(5,Math.floor(H/95)),phase=frame/TERRAIN_FRAMES*TEX_PERIOD,tex=art.paths[index]||art.road,zData=zones[index];
 for(let y=startY;y<H;y+=step){
  let z=clamp(H*.62*5/Math.max(1,y-horizon)-5,-2,FAR),sc=focal/(z+5),z2=clamp(H*.62*5/Math.max(1,y+step-horizon)-5,-2,FAR),left=W/2-road*sc,right=W/2+road*sc,outerL=left-.48*sc,outerR=right+.48*sc;
  g.fillStyle=zData.grass;g.fillRect(0,y,W,step+1);
  if(art.grass&&z<65){if(outerL>0)paintTexture(g,art.grass,0,y,outerL,step+1,z,z2,TEX_PERIOD,phase);if(outerR<W)paintTexture(g,art.grass,outerR,y,W-outerR,step+1,z,z2,TEX_PERIOD,phase)}
  g.fillStyle=index===1?'#c4b38b':'#b0a38b';g.fillRect(outerL,y,outerR-outerL,step+1);
  g.fillStyle=zData.road;g.fillRect(left,y,right-left,step+1);if(tex&&z<75)paintTexture(g,tex,left,y,right-left,step+1,z,z2,TEX_PERIOD,phase);
  g.fillStyle='rgba(185,196,171,'+Math.min(.6,z/155)+')';g.fillRect(0,y,W,step+1);
 }
 for(let x of [-road,road])line(g,project(x,FAR),project(x,-1.2),1.6,'#665b4b90');
 // subtle lane guides remain useful in every landscape
 for(let x of [-1.12,1.12])line(g,project(x,FAR),project(x,-1.2),.9,'#f1e8c34d');
 if(terrainCache.size>=48)terrainCache.delete(terrainCache.keys().next().value);terrainCache.set(key,c);return c
}
function terrain(){let b=biomeAt(),frame=Math.floor((distance%TEX_PERIOD)/TEX_PERIOD*TERRAIN_FRAMES)%TERRAIN_FRAMES;ctx.drawImage(terrainFrame(b.i,frame),0,0,W,H);if(b.b>0){ctx.save();ctx.globalAlpha=b.b;ctx.drawImage(terrainFrame(b.j,frame),0,0,W,H);ctx.restore()}}
function randomFor(n){let r=Math.sin(n*127.1+311.7)*43758.5453;return r-Math.floor(r)}
function track(){
 terrain();
 for(let z=FAR-(distance%8);z>-.5;z-=8){for(let side of [-1,1]){
 let n=Math.round((z+distance)/8)*2+(side>0?1:0),zone=zoneIndex(distance+z),types=zones[zone].trees,k=types[Math.floor(randomFor(n+61)*types.length)],r=randomFor(n+4),x=side*(4.9+r*2.7),pp=project(x,z),sc=pp[2];
 if(pp[0]<-sc*4||pp[0]>W+sc*4)continue;
 let height=[4.2,3.8,4.7,4.2,.9,1.45][k]*(.86+r*.3);
 ellipse(ctx,pp[0]+sc*.45,pp[1],sc*(height*.43),sc*.28,'#243b2838');
 let tr=art.trees[k]||art.tree;
 if(tr){ctx.save();ctx.globalAlpha=1-Math.min(.42,z/245);sprite(ctx,tr,pp[0],pp[1],sc*height,sc*4.6);ctx.restore()}
 else{box(x,z,.23,.22,1.6,'#917352','#c6a37a','#77563c');let t=project(x,z,2);oval(ctx,t[0],t[1],sc,sc*1.3,'#9cc473','#326445')}
 }}
 for(let z=FAR-(distance%6);z>0;z-=6){let zi=zoneIndex(distance+z);if(zi===0||zi===3)continue;for(let side of [-1,1]){let x=side*3.93;box(x,z,.12,.17,.56,'#bdb39b','#e2dac7','#8d887c');line(ctx,project(x,z,.46),project(x,z+6,.46),Math.max(1,project(x,z)[2]*.045),'#ded2ba')}}
}
function biscuit(x,z){let p=project(x,z,.48);let s=p[2],r=s*.27;ellipse(ctx,p[0],p[1]+s*.4,r*.9,r*.25,'#754a2038');ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(Math.sin(distance*.16+z)*.4);let gold=gradient(ctx,0,0,r,'#fff4ad','#e7a036');ellipse(ctx,0,0,r*.86,r*.37,gold,-.3);for(let xx of [-.65,.65]){ellipse(ctx,xx*r,-r*.23,r*.32,r*.32,gold);ellipse(ctx,xx*r,r*.23,r*.32,r*.32,gold)}ctx.restore()}
const obstacleTypes=['log','gate','bin','crate','planter','bench'];
const obstacleSpec={log:{h:.56,w:1.75,jump:.38},gate:{h:1.5,w:1.72,duck:true},bin:{h:1.7,w:1.5},crate:{h:1.02,w:1.5,jump:.65},planter:{h:1.14,w:1.5},bench:{h:1.03,w:1.9,jump:.78}};
function tennis(x,z){let p=project(x,z,.5),r=p[2]*.22;ellipse(ctx,p[0],p[1]+r*1.8,r,r*.25,'#25362444');oval(ctx,p[0],p[1],r,r,'#e1f281','#7b9b21');ctx.beginPath();ctx.ellipse(p[0],p[1],r*.72,r*.64,-.6,-1.1,1.65);ctx.strokeStyle='#fcffcf';ctx.lineWidth=Math.max(.6,r*.12);ctx.stroke()}
function renderObject(o){let x=o.lane*2.2,z=o.z;if(z<-.65)return;if(o.kind==='treat'){biscuit(x,z);return}if(o.kind==='ball'){tennis(x,z);return}
 let p=project(x,z),sc=p[2],spec=obstacleSpec[o.kind],img=art.obstacles[obstacleTypes.indexOf(o.kind)];if(!spec)return;
 ellipse(ctx,p[0]+sc*.12,p[1],sc*spec.w*.55,sc*.22,'#36342966');
 if(img){sprite(ctx,img,p[0],p[1]+sc*.04,sc*spec.h,sc*spec.w);return}
 if(o.kind==='gate'){box(x-.75,z,.17,.4,1.52,'#d94c3e','#ff8b67','#a83835');box(x+.75,z,.17,.4,1.52,'#d94c3e','#ff8b67','#a83835');box(x,z,1.65,.45,.34,'#e7614d','#ffae74','#aa3b33',1.18);return}
 if(o.kind==='crate'&&art.crate){sprite(ctx,art.crate,p[0],p[1],sc*spec.h,sc*spec.w);return}
 box(x,z,spec.w,.6,spec.h,o.kind==='bin'?'#557d83':'#927252','#d4b68b','#705a45')
}
function dog(c,x,y,size,phase,front=false,duck=false){c.save();c.translate(x,y);c.scale(size,size*(duck?.58:1));const cream='#f9f4e6',shade='#c6bdb0',black='#302d2d',brown='#b47748';let swing=Math.sin(phase),other=Math.sin(phase+Math.PI);
if(front){oval(c,0,23,42,45,cream,shade);for(let u of [-1,1]){oval(c,u*23,53,13,22,cream,shade,u*.1);oval(c,u*23,66,15,8,cream,shade)}oval(c,0,-12,47,38,cream,shade);for(let u of [-1,1]){poly(c,[[u*30,-27],[u*45,-69],[u*56,-63],[u*58,-26],[u*44,-13]],black);poly(c,[[u*38,-30],[u*48,-60],[u*51,-53],[u*50,-28]],'#9e7564');oval(c,u*24,-8,24,32,'#d6a071','#895c45',u*.1);oval(c,u*22,-14,9,10,'#4b443d','#15191a');ellipse(c,u*22-2,-17,2.5,2.5,'white')}poly(c,[[-6,-49],[5,-49],[11,-8],[0,9],[-11,-8]],cream);oval(c,0,18,29,24,'#fffdf4','#c9beb0');oval(c,0,11,15,11,'#555455','#0a1012');ellipse(c,-4,7,5,2,'#9b9b9b');line(c,[-8,33],[8,33],2,'#6e5143');}
else{for(let u of [-1,1]){let a=u===1?swing:other;line(c,[u*18,-9],[u*23,17+a*9],12,shade);oval(c,u*24,20+a*9,8,9,cream,shade);line(c,[u*23,19],[u*27,45-a*10],13,shade);oval(c,u*27,47-a*10,10,8,cream,shade)}oval(c,0,7,36,46,'#fffdf2','#bfb6a7');oval(c,5,0,22,31,'#69554a','#352e2b',-.25);oval(c,-16,16,12,23,'#ac825b','#654d3b',.25);oval(c,0,-36,37,29,'#bc895c','#694b38');for(let u of [-1,1]){poly(c,[[u*21,-38],[u*38,-72],[u*43,-66],[u*41,-34],[u*31,-25]],black);poly(c,[[u*29,-41],[u*38,-64],[u*38,-40]],'#886f63')}oval(c,0,-45,15,21,cream,shade);let tx=swing*10;line(c,[0,35],[tx,70],11,'#42352d');line(c,[tx*.55,53],[tx,73],10,cream);}
c.restore()}
function showToast(t){$('#toast').textContent=t;$('#toast').style.opacity=1;toastUntil=performance.now()+700}
const sceneObstacles=[['log','bench','crate','gate','planter'],['gate','bin','crate','bench','planter'],['bin','planter','bench','gate','crate'],['log','log','crate','gate','bench']];
function row(z,initial=false){let safe=initial?0:Math.floor(Math.random()*3)-1,available=sceneObstacles[zoneIndex(distance+z)];for(let i=-1;i<=1;i++){if(i===safe){for(let k=0;k<4;k++)objects.push({kind:k===3&&Math.random()<.30?'ball':'treat',lane:i,z:z+k*1.3});continue}if(Math.random()<.8)objects.push({kind:available[Math.floor(Math.random()*available.length)],lane:i,z:z})}}
function reset(){playTime=0;nextLook=6.5;lookTime=0;runPhase=0;lean=0;bonusPoints=0;lastZone=-1;distance=0;score=0;treats=0;speed=12;lane=0;px=0;jump=0;jv=0;slide=0;objects=[];for(let i=19;i<112;i+=13)row(i,i<32);spawnAt=distance+13;mode='play';acc=0;$('#overlay').classList.add('hidden');$('#pause').textContent='Ⅱ';updateHud();musicPlay()}
function updateHud(){$('#score').textContent=score.toLocaleString('pt-PT');$('#treats').textContent=treats;$('#speed span').style.width=clamp((speed-12)/17*100,4,100)+'%'}
function end(){mode='over';score=Math.floor(distance*2)+treats*20+bonusPoints;updateHud();musicPause();best=Math.max(best,score);try{localStorage.setItem('skydash-best',best)}catch(e){}$('#best').textContent=best.toLocaleString('pt-PT');$('.eyebrow').textContent='Fim da corrida';$('#subtitle').innerHTML='Percorreste <b>'+Math.floor(distance)+' m</b> e apanhaste <b>'+treats+' biscoitos</b>.<br>Pontuação: <b>'+score+'</b>';$('#start').textContent='TENTAR DE NOVO';$('#overlay').classList.remove('hidden')}
function act(a){if(mode!=='play')return;if(a==='left')lane=Math.max(-1,lane-1);if(a==='right')lane=Math.min(1,lane+1);if(a==='jump'&&jump===0){jv=6.9;slide=0}if(a==='slide'){slide=.82;if(jump>0)jv=-11}}
function update(dt){
 playTime+=dt;runPhase+=dt*(2.5+(speed-12)*.075);if(playTime>=nextLook&&jump===0&&slide===0){lookTime=LOOK_DURATION;nextLook=playTime+10+Math.random()*5}lookTime=Math.max(0,lookTime-dt);
 distance+=speed*dt;speed=Math.min(29,12+distance/85);score=Math.floor(distance*2)+treats*20+bonusPoints;let target=lane*2.2,delta=target-px;lean=lerp(lean,clamp(delta*.065,-.14,.14),1-Math.exp(-11*dt));px=lerp(px,target,1-Math.exp(-14*dt));
 if(jv||jump){jump+=jv*dt;jv-=15*dt;if(jump<=0){jump=0;jv=0}}slide=Math.max(0,slide-dt);
 if(distance>=spawnAt){row(110);spawnAt+=Math.max(11,15-speed*.13)}
 for(let o of objects){o.z-=speed*dt;if(!o.hit&&o.z<.75&&o.z>-.85&&Math.abs(px-o.lane*2.2)<.83){
  if(o.kind==='treat'||o.kind==='ball'){o.hit=true;if(o.kind==='treat'){treats++;showToast('+20')}else{bonusPoints+=50;showToast('Bola +50')}}
  else {let spec=obstacleSpec[o.kind];if(!spec||!((spec.jump&&jump>spec.jump)||(spec.duck&&slide>0&&jump<.2))){end();break}}
 }}
 objects=objects.filter(o=>o.z>-2&&!o.hit);let zone=zoneIndex(distance);if(zone!==lastZone){$('#zone').textContent=zones[zone].name;lastZone=zone;$('#zone').classList.add('visible');clearTimeout(zoneTimer);zoneTimer=setTimeout(()=>$('#zone').classList.remove('visible'),2200)}
}
const poseCanvas=document.createElement('canvas');poseCanvas.width=320;poseCanvas.height=320;const poseCtx=poseCanvas.getContext('2d');
function drawDogPose(img,alpha=1){
 if(!img||alpha<=0)return;
 // Every run frame has the same source cell scale and vertical anchor.
 // A tucked leg therefore gets shorter instead of enlarging the torso.
 let cellH=img.cellH||img.height,sc=300/cellH,w=img.width*sc,h=img.height*sc;
 let y=5+(img.originY||0)*sc;
 poseCtx.globalAlpha=alpha;poseCtx.drawImage(img,160-w/2,y,w,h)
}
function runSprite(s,phase,look){
 let poses=art.run.length===6?art.run:art.dog.slice(0,2);if(!poses.length)return false;
 let h=(slide>0?100:170)*s,cycle=phase*poses.length,i=Math.floor(cycle)%poses.length,f=cycle-Math.floor(cycle);
 // Keep the torso scale fixed across the run cycle. Blend only the brief
 // transition so the silhouette does not flicker or jump between frames.
 let a=poses[i],b=poses[(i+1)%poses.length],mix=clamp((f-.65)/.35,0,1);
 let glance=art.glance.length===4?art.glance:null,lookMix=0,poseA=null,poseB=null,poseBlend=0;
 if(look&&glance){let t=1-lookTime/LOOK_DURATION;let turn=t<.30?t/.30:t>.70?(1-t)/.30:1;let p=clamp(turn,0,1)*3;let n=Math.floor(p);poseA=glance[n];poseB=glance[Math.min(3,n+1)];poseBlend=p-n;lookMix=clamp(turn*4,0,1)}
 if(look&&!glance&&art.dog[2]){lookMix=clamp((LOOK_DURATION-lookTime)*5,0,1)*clamp(lookTime*5,0,1);poseA=art.dog[2]}
 poseCtx.clearRect(0,0,320,320);poseCtx.globalCompositeOperation='lighter';
 drawDogPose(a,(1-lookMix)*(1-mix));drawDogPose(b,(1-lookMix)*mix);
 if(poseA){drawDogPose(poseA,lookMix*(1-poseBlend));if(poseB)drawDogPose(poseB,lookMix*poseBlend)}
 poseCtx.globalAlpha=1;poseCtx.globalCompositeOperation='source-over';ctx.drawImage(poseCanvas,-h*.5,-h,h,h);
 return true
}
function render(t){
 sky();track();objects.slice().sort((a,b)=>b.z-a.z).forEach(renderObject);
 let p=project(px,0,jump),base=project(px,0),s=clamp(focal/300,.9,1.8),phase=runPhase;
 ellipse(ctx,base[0],base[1]+3*s,32*s*(1-jump*.13),9*s*(1-jump*.13),'#26332c60');
 let bob=mode==='play'&&jump===0&&slide===0?Math.sin(phase*Math.PI*2)*2.5*s:0;
 ctx.save();ctx.translate(p[0],p[1]-bob);ctx.rotate(lean+Math.sin(phase*Math.PI*2)*.012);ctx.scale(1+Math.sin(phase*Math.PI*2)*.018,1-Math.sin(phase*Math.PI*2)*.018);
 let shown=runSprite(s,phase,lookTime>0&&jump===0&&slide===0);ctx.restore();
 if(!shown)dog(ctx,p[0],p[1]-34*s,s,phase*5,false,slide>0);
 if(t>toastUntil)$('#toast').style.opacity=0
}
let lastHudAt=0,zoneTimer;
function frame(t){let dt=Math.min(.08,(t-last)/1000||0);last=t;if(mode==='play'){acc+=dt;while(acc>=1/120&&mode==='play'){update(1/120);acc-=1/120}if(t-lastHudAt>85){updateHud();lastHudAt=t}}else acc=0;if(mode==='play'||dirty||mode!==previousMode){render(t);dirty=false;previousMode=mode}requestAnimationFrame(frame)}
drawPortrait();for(let i=0;i<3;i++)objects.push({kind:'treat',lane:0,z:13+i*3});row(26);row(48);requestAnimationFrame(frame);
$('#start').onclick=()=>{if(mode==='pause'){mode='play';$('#overlay').classList.add('hidden');$('#pause').textContent='Ⅱ';musicPlay()}else reset()};
function pause(){if(mode==='play'){mode='pause';musicPause();$('.eyebrow').textContent='Corrida em pausa';$('#subtitle').textContent='Sky está pronto para continuar.';$('#start').textContent='CONTINUAR';$('#overlay').classList.remove('hidden');$('#pause').textContent='▶'}else if(mode==='pause')$('#start').click()}
$('#pause').onclick=pause;document.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();act(b.dataset.act)}));let touch=null;canvas.addEventListener('pointerdown',e=>{touch=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(!touch)return;let dx=e.clientX-touch[0],dy=e.clientY-touch[1];if(Math.max(Math.abs(dx),Math.abs(dy))>26){act(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'jump':'slide');touch=null}});canvas.addEventListener('pointerup',()=>touch=null);canvas.addEventListener('pointercancel',()=>touch=null);
window.addEventListener('keydown',e=>{let k={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump',ArrowDown:'slide',s:'slide'}[e.key];if(k){e.preventDefault();if(!e.repeat)act(k)}if(e.key==='Escape'||e.key==='p')pause();if(e.key==='Enter'&&mode!=='play')$('#start').click()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()});

const music=document.querySelector('#music'),soundButton=$('#sound');let muted=false;try{muted=localStorage.getItem('skydash-muted')==='1'}catch(e){}music.volume=.38;function refreshSound(){music.muted=muted;soundButton.textContent=muted?'🔇':'♫';soundButton.setAttribute('aria-label',muted?'Ligar música':'Desligar música')}function musicPlay(){if(!muted)music.play().catch(()=>{})}function musicPause(){music.pause()}soundButton.onclick=()=>{muted=!muted;try{localStorage.setItem('skydash-muted',muted?'1':'0')}catch(e){}refreshSound();if(muted)musicPause();else if(mode==='play')musicPlay()};refreshSound();
