'use strict';
const canvas=document.querySelector('#world'),ctx=canvas.getContext('2d'),portrait=document.querySelector('#portrait'),pc=portrait.getContext('2d');
const $=s=>document.querySelector(s),clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),lerp=(a,b,t)=>a+(b-a)*t;
let playTime=0,nextLook=7.5,lookTime=0;
let W=0,H=0,dpr=1,horizon=0,focal=0,mode='menu',last=0,distance=0,score=0,treats=0,speed=12,lane=0,px=0,jump=0,jv=0,slide=0,objects=[],spawnAt=0,toastUntil=0,best=0;
try{best=Number(localStorage.getItem('skydash-best'))||0}catch(e){}$('#best').textContent=best;
function resize(){dpr=Math.min(devicePixelRatio||1,2);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);horizon=H*.25;focal=Math.min(W*.84,H*.69)}
window.addEventListener('resize',resize);resize();
function project(x,z,y=0){const s=focal/(z+5);return [W/2+x*s,horizon+(H*.62*5-y*focal)/(z+5),s]}
function poly(c,pts,fill,stroke){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.stroke()}}
function ellipse(c,x,y,rx,ry,col,rotation=0){if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,rotation,0,Math.PI*2);c.fillStyle=col;c.fill()}
function gradient(c,x,y,r,light,dark){let g=c.createRadialGradient(x-r*.35,y-r*.35,0,x,y,r*1.25);g.addColorStop(0,light);g.addColorStop(1,dark);return g}
function oval(c,x,y,rx,ry,light,dark,rot=0){ellipse(c,x,y,rx,ry,gradient(c,x,y,Math.max(rx,ry),light,dark),rot)}
function line(c,a,b,width,color){c.beginPath();c.moveTo(...a);c.lineTo(...b);c.lineWidth=width;c.lineCap='round';c.strokeStyle=color;c.stroke()}
function plane(x1,x2,z1,z2,color){poly(ctx,[project(x1,z1),project(x2,z1),project(x2,z2),project(x1,z2)],color)}
function box(x,z,w,d,h,front,top,side,y=0){if(z<-.8)return;const a=project(x-w/2,z,y),b=project(x+w/2,z,y),c=project(x+w/2,z+d,y),e=project(x-w/2,z+d,y),at=project(x-w/2,z,y+h),bt=project(x+w/2,z,y+h),ct=project(x+w/2,z+d,y+h),et=project(x-w/2,z+d,y+h);poly(ctx,[e,a,at,et],side);poly(ctx,[b,c,ct,bt],side);poly(ctx,[at,bt,ct,et],top);poly(ctx,[a,b,bt,at],front)}
const art={dog:[],tree:null,crate:null,road:null,grass:null,sky:null};
function sliceAtlas(img,index,trim=false){
 const halfW=Math.floor(img.naturalWidth/2),halfH=Math.floor(img.naturalHeight/2);
 let c=document.createElement('canvas');c.width=halfW;c.height=halfH;let a=c.getContext('2d',{willReadFrequently:trim});
 a.drawImage(img,(index%2)*halfW,Math.floor(index/2)*halfH,halfW,halfH,0,0,halfW,halfH);
 if(!trim)return c;
 let pixels=a.getImageData(0,0,halfW,halfH),d=pixels.data,l=halfW,r=0,t=halfH,b=0;
 if(trim==='matte'){for(let i=0;i<d.length;i+=4){let mn=Math.min(d[i],d[i+1],d[i+2]),mx=Math.max(d[i],d[i+1],d[i+2]);if(mx-mn<32&&mn>193)d[i+3]*=1-Math.min(1,(mn-193)/43)}a.putImageData(pixels,0,0)}
 for(let y=0;y<halfH;y++)for(let x=0;x<halfW;x++)if(d[(y*halfW+x)*4+3]>35){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 if(r<=l||b<=t)return c;
 let out=document.createElement('canvas');out.width=r-l+1;out.height=b-t+1;out.getContext('2d').drawImage(c,l,t,out.width,out.height,0,0,out.width,out.height);return out;
}
function repeatedTexture(tile,count){let c=document.createElement('canvas');c.width=tile.width*count;c.height=tile.height;let g=c.getContext('2d');for(let i=0;i<count;i++)g.drawImage(tile,i*tile.width,0);return c}
function loadAtlas(src,onload){let im=new Image();im.onload=()=>{try{onload(im)}catch(e){console.warn('Asset:',e)}};im.src=src}
loadAtlas('sky-sprites.webp',im=>{
 art.dog=[0,1,2,3].map(i=>sliceAtlas(im,i,true));drawPortrait();
});
loadAtlas('park-assets.webp',im=>{
 art.road=repeatedTexture(sliceAtlas(im,0),3);art.grass=repeatedTexture(sliceAtlas(im,1),8);art.tree=sliceAtlas(im,2,'matte');art.crate=sliceAtlas(im,3,'matte');
});
loadAtlas('park-horizon.webp',im=>{art.sky=im});
function drawPortrait(){pc.clearRect(0,0,portrait.width,portrait.height);if(art.dog[3]){const a=art.dog[3],h=portrait.height-7,w=h*a.width/a.height;pc.drawImage(a,(portrait.width-w)/2,4,w,h)}else dog(pc,110,76,1.02,0,true)}
function sprite(c,img,x,y,h,maxWidth=Infinity){if(!img)return;let w=h*img.width/img.height;if(w>maxWidth){h*=maxWidth/w;w=maxWidth}c.drawImage(img,x-w/2,y-h,w,h)}
function sky(){
 let g=ctx.createLinearGradient(0,0,0,horizon*1.6);g.addColorStop(0,'#427fa5');g.addColorStop(.58,'#87b8d0');g.addColorStop(1,'#e1e3cc');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 let sun=ctx.createRadialGradient(W*.8,H*.12,5,W*.8,H*.12,Math.max(100,W*.35));sun.addColorStop(0,'#fff7cecf');sun.addColorStop(.3,'#fff2bf50');sun.addColorStop(1,'#fff0bb00');ctx.fillStyle=sun;ctx.fillRect(0,0,W,horizon);
 for(let i=0;i<7;i++){let x=(i*.164+.08)*W+Math.sin(distance/250+i)*6,y=H*(.07+i%3*.034);let cloud=ctx.createRadialGradient(x,y,0,x,y,55);cloud.addColorStop(0,'#fffef1b0');cloud.addColorStop(1,'#ffffff00');ellipse(ctx,x,y,55,14,cloud);ellipse(ctx,x-14,y-7,35,10,cloud)}
 for(let j=0;j<3;j++){let pts=[[0,horizon+32]];for(let i=0;i<=30;i++)pts.push([W*i/30,horizon-12-j*6-Math.abs(Math.sin(i*.65+j)*Math.cos(i*.18+j))*25]);pts.push([W,horizon+32]);poly(ctx,pts,['#a0b7ad','#8eaaa1','#739888'][j]);}
 let land=ctx.createLinearGradient(0,horizon,0,H);land.addColorStop(0,'#a1aa87');land.addColorStop(1,'#557640');ctx.fillStyle=land;ctx.fillRect(0,horizon,W,H-horizon);
 if(art.sky){let im=art.sky, targetH=horizon+18, imgAspect=im.naturalWidth/im.naturalHeight, viewAspect=W/targetH;let sw=im.naturalWidth,sh=im.naturalHeight;if(viewAspect>imgAspect){sh=sw/viewAspect}else{sw=sh*viewAspect}ctx.drawImage(im,(im.naturalWidth-sw)/2,im.naturalHeight-sh,sw,sh,0,0,W,targetH)}
}
const FAR=125,road=3.45;
function paintTexture(tex,x,y,w,h,z,z2,period){if(w<=0)return;let amount=Math.max(1,Math.min(tex.height-1,(z-z2)*tex.height/period));let sy=(((period-(z+distance)%period)%period+period)%period)*tex.height/period;let first=Math.min(amount,tex.height-sy);ctx.drawImage(tex,0,sy,tex.width,first,x,y,w,h*first/amount+.5);if(first<amount)ctx.drawImage(tex,0,0,tex.width,amount-first,x,y+h*first/amount,w,h*(amount-first)/amount+.5)}
function terrain(){
 const startY=Math.floor(project(0,FAR)[1]),endY=H,step=Math.max(3,Math.floor(H/160));
 for(let y=startY;y<endY;y+=step){
  let z=clamp(H*.62*5/Math.max(1,y-horizon)-5,-2,FAR),p=project(0,z),sc=p[2],z2=clamp(H*.62*5/Math.max(1,y+step-horizon)-5,-2,FAR),left=W/2-road*sc,right=W/2+road*sc,outerL=left-.5*sc,outerR=right+.5*sc;
  ctx.fillStyle='#aa9272';ctx.fillRect(left,y,right-left,step+1);
  if(art.road&&z<85)paintTexture(art.road,left,y,right-left,step+1,z,z2,2.4)
  ctx.fillStyle='#c9b99a';ctx.fillRect(outerL,y,left-outerL,step+1);ctx.fillRect(right,y,outerR-right,step+1);
  if(art.grass&&z<85){if(outerL>0)paintTexture(art.grass,0,y,outerL,step+1,z,z2,2);if(outerR<W)paintTexture(art.grass,outerR,y,W-outerR,step+1,z,z2,2)}
  else{ctx.fillStyle='#78965f';if(outerL>0)ctx.fillRect(0,y,outerL,step+1);if(outerR<W)ctx.fillRect(outerR,y,W-outerR,step+1)}
  let fog=Math.min(.62,z/150);ctx.fillStyle='rgba(190,201,170,'+fog+')';ctx.fillRect(0,y,W,step+1)
 }
 // Texture continues below the player to the screen edge.
 if(endY<H){let tex=art.road;if(tex)ctx.drawImage(tex,0,0,tex.width,Math.min(tex.height,Math.ceil(tex.height*(H-endY)/H)),0,endY,W,H-endY);else{ctx.fillStyle='#aa9272';ctx.fillRect(0,endY,W,H-endY)}}
 // Subtle lane seams and stone edges.
 for(let x of [-1.12,1.12]){let a=project(x,FAR),b=project(x,0);line(ctx,a,project(x,-1.2),1.4,'#e9dfc381')}
 for(let x of [-road,road]){let a=project(x,FAR),b=project(x,0);line(ctx,a,project(x,-1.2),2,'#766a54a0')}
}
function track(){
 terrain();
 for(let z=FAR-(distance%10);z>0;z-=10){for(let side of [-1,1]){
 let x=side*5.5,pp=project(x,z),sc=pp[2],shadow=ctx.createRadialGradient(pp[0]+sc*.6,pp[1],0,pp[0]+sc*.6,pp[1],sc*2);shadow.addColorStop(0,'#203c2575');shadow.addColorStop(1,'#203c2500');ellipse(ctx,pp[0]+sc*.6,pp[1],sc*2,sc*.42,shadow);
 if(art.tree){ctx.save();ctx.globalAlpha=1-Math.min(.45,z/250);sprite(ctx,art.tree,pp[0],pp[1],sc*3.1,sc*3.6);ctx.restore()}
 else {box(x,z,.23,.22,1.6,'#a16a49','#c59169','#80503d');let top=project(x,z,2);oval(ctx,top[0],top[1],sc*1.1,sc*1.23,'#a1cb75','#2c6548');oval(ctx,top[0]+sc*.43,top[1]+sc*.24,sc*.56,sc*.65,'#82b65e','#28644a')}
 }}
 for(let z=FAR-(distance%6);z>0;z-=6){for(let side of [-1,1]){let x=side*3.93;box(x,z,.12,.17,.56,'#bdb39b','#e2dac7','#8d887c');let a=project(x,z,.46),b=project(x,z+6,.46);line(ctx,a,b,Math.max(1,a[2]*.045),'#ded2ba')}}
}
function biscuit(x,z){let p=project(x,z,.48);let s=p[2],r=s*.27;ellipse(ctx,p[0],p[1]+s*.4,r*.9,r*.25,'#754a2038');ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(Math.sin(distance*.16+z)*.4);let gold=gradient(ctx,0,0,r,'#fff4ad','#e7a036');ellipse(ctx,0,0,r*.86,r*.37,gold,-.3);for(let xx of [-.65,.65]){ellipse(ctx,xx*r,-r*.23,r*.32,r*.32,gold);ellipse(ctx,xx*r,r*.23,r*.32,r*.32,gold)}ctx.restore()}
function renderObject(o){let x=o.lane*2.2,z=o.z;if(z<-.6)return;if(o.kind==='treat'){biscuit(x,z);return}let p=project(x,z),s=p[2];ellipse(ctx,p[0],p[1],s*.95,s*.23,'#4d432e55');if(o.kind==='crate'){if(art.crate){sprite(ctx,art.crate,p[0],p[1]+s*.08,s*1.15,s*1.72);return}box(x,z,1.55,.72,.95,'#ad633c','#e4a975','#824e35');let a=project(x-.7,z,0.12),b=project(x+.7,z,.82),c=project(x+.7,z,.12),d=project(x-.7,z,.82);line(ctx,a,b,s*.075,'#e1aa78');line(ctx,c,d,s*.075,'#e1aa78');}else if(o.kind==='gate'){box(x-.75,z,.17,.4,1.52,'#d94c3e','#ff8b67','#a83835');box(x+.75,z,.17,.4,1.52,'#d94c3e','#ff8b67','#a83835');box(x,z,1.65,.45,.34,'#e7614d','#ffae74','#aa3b33',1.18);for(let k=-.65;k<.6;k+=.37){let a=project(x+k,z,1.18),b=project(x+k+.21,z,1.52);line(ctx,a,b,s*.12,'#fff4cd')}}else{box(x,z,1.65,.95,1.65,'#4194a0','#8cdbd6','#286a79');box(x,z-.03,1.38,.05,.22,'#f2cd72','#ffecab','#d6a64c',.66);}}
function dog(c,x,y,size,phase,front=false,duck=false){c.save();c.translate(x,y);c.scale(size,size*(duck?.58:1));const cream='#f9f4e6',shade='#c6bdb0',black='#302d2d',brown='#b47748';let swing=Math.sin(phase),other=Math.sin(phase+Math.PI);
if(front){oval(c,0,23,42,45,cream,shade);for(let u of [-1,1]){oval(c,u*23,53,13,22,cream,shade,u*.1);oval(c,u*23,66,15,8,cream,shade)}oval(c,0,-12,47,38,cream,shade);for(let u of [-1,1]){poly(c,[[u*30,-27],[u*45,-69],[u*56,-63],[u*58,-26],[u*44,-13]],black);poly(c,[[u*38,-30],[u*48,-60],[u*51,-53],[u*50,-28]],'#9e7564');oval(c,u*24,-8,24,32,'#d6a071','#895c45',u*.1);oval(c,u*22,-14,9,10,'#4b443d','#15191a');ellipse(c,u*22-2,-17,2.5,2.5,'white')}poly(c,[[-6,-49],[5,-49],[11,-8],[0,9],[-11,-8]],cream);oval(c,0,18,29,24,'#fffdf4','#c9beb0');oval(c,0,11,15,11,'#555455','#0a1012');ellipse(c,-4,7,5,2,'#9b9b9b');line(c,[-8,33],[8,33],2,'#6e5143');}
else{for(let u of [-1,1]){let a=u===1?swing:other;line(c,[u*18,-9],[u*23,17+a*9],12,shade);oval(c,u*24,20+a*9,8,9,cream,shade);line(c,[u*23,19],[u*27,45-a*10],13,shade);oval(c,u*27,47-a*10,10,8,cream,shade)}oval(c,0,7,36,46,'#fffdf2','#bfb6a7');oval(c,5,0,22,31,'#69554a','#352e2b',-.25);oval(c,-16,16,12,23,'#ac825b','#654d3b',.25);oval(c,0,-36,37,29,'#bc895c','#694b38');for(let u of [-1,1]){poly(c,[[u*21,-38],[u*38,-72],[u*43,-66],[u*41,-34],[u*31,-25]],black);poly(c,[[u*29,-41],[u*38,-64],[u*38,-40]],'#886f63')}oval(c,0,-45,15,21,cream,shade);let tx=swing*10;line(c,[0,35],[tx,70],11,'#42352d');line(c,[tx*.55,53],[tx,73],10,cream);}
c.restore()}
function showToast(t){$('#toast').textContent=t;$('#toast').style.opacity=1;toastUntil=performance.now()+700}
function row(z){let safe=Math.floor(Math.random()*3)-1;let r=Math.random();for(let i=-1;i<=1;i++){if(i===safe){for(let k=0;k<4;k++)objects.push({kind:'treat',lane:i,z:z+k*1.3});continue}if(Math.random()<.78)objects.push({kind:r<.37?'crate':r<.69?'gate':'bin',lane:i,z:z});}}
function reset(){playTime=0;nextLook=6.5;lookTime=0;distance=0;score=0;treats=0;speed=12;lane=0;px=0;jump=0;jv=0;slide=0;objects=[];for(let i=19;i<112;i+=13)row(i);spawnAt=distance+13;mode='play';$('#overlay').classList.add('hidden');$('#pause').textContent='Ⅱ';updateHud()}
function updateHud(){$('#score').textContent=score.toLocaleString('pt-PT');$('#treats').textContent=treats;$('#speed span').style.width=clamp((speed-12)/17*100,4,100)+'%'}
function end(){mode='over';best=Math.max(best,score);try{localStorage.setItem('skydash-best',best)}catch(e){}$('#best').textContent=best.toLocaleString('pt-PT');$('.eyebrow').textContent='Fim da corrida';$('#subtitle').innerHTML='Percorreste <b>'+Math.floor(distance)+' m</b> e apanhaste <b>'+treats+' biscoitos</b>.<br>Pontuação: <b>'+score+'</b>';$('#start').textContent='TENTAR DE NOVO';$('#overlay').classList.remove('hidden')}
function act(a){if(mode!=='play')return;if(a==='left')lane=Math.max(-1,lane-1);if(a==='right')lane=Math.min(1,lane+1);if(a==='jump'&&jump===0){jv=6.9;slide=0}if(a==='slide'){slide=.82;if(jump>0)jv=-11}}
function update(dt){playTime+=dt;if(playTime>=nextLook&&jump===0&&slide===0){lookTime=1.15;nextLook=playTime+9+Math.random()*5}lookTime=Math.max(0,lookTime-dt);distance+=speed*dt;speed=Math.min(29,12+distance/85);score=Math.floor(distance*2)+treats*20;px=lerp(px,lane*2.2,1-Math.exp(-14*dt));if(jv||jump){jump+=jv*dt;jv-=15*dt;if(jump<=0){jump=0;jv=0}}slide=Math.max(0,slide-dt);if(distance>=spawnAt){row(110);spawnAt+=Math.max(10,15-speed*.13)}for(let o of objects){o.z-=speed*dt;if(!o.hit&&o.z<.75&&o.z>-.85&&Math.abs(px-o.lane*2.2)<.83){if(o.kind==='treat'){o.hit=true;treats++;showToast('+20')}else if(!((o.kind==='crate'&&jump>.62)||(o.kind==='gate'&&slide>0&&jump<.2))){end();break}}}objects=objects.filter(o=>o.z>-2&&!o.hit);updateHud()}
function render(t){
 sky();track();objects.slice().sort((a,b)=>b.z-a.z).forEach(renderObject);
 let p=project(px,0,jump),base=project(px,0),s=clamp(focal/300,.9,1.8),phase=playTime*speed*.76;
 let shadow=ctx.createRadialGradient(base[0],base[1]+3*s,0,base[0],base[1]+3*s,45*s);shadow.addColorStop(0,'#192a275e');shadow.addColorStop(1,'#192a2700');ellipse(ctx,base[0],base[1]+3*s,45*s*(1-jump*.13),13*s*(1-jump*.13),shadow);
 if(art.dog.length){
  let look=lookTime>0&&jump===0&&slide===0,frame=Math.floor(phase*1.1)%2,img=art.dog[look?2:frame],h=(slide>0?88:148)*s*(img.height/art.dog[0].height),bob=mode==='play'&&jump===0&&slide===0?Math.abs(Math.sin(phase*Math.PI)) * 4*s:0;
  let w=h*img.width/img.height;const maxW=140*s;if(w>maxW){h*=maxW/w;w=maxW}
  ctx.save();ctx.translate(p[0],p[1]-bob);ctx.rotate(mode==='play'?Math.sin(phase*.5)*.018:0);ctx.drawImage(img,-w/2,-h,w,h);ctx.restore()
 }else if(lookTime>0){dog(ctx,p[0],p[1]-50*s,s,phase,true,slide>0)}else dog(ctx,p[0],p[1]-34*s,s,phase,false,slide>0);
 if(t>toastUntil)$('#toast').style.opacity=0
}
function frame(t){let dt=Math.min(.04,(t-last)/1000||0);last=t;if(mode==='play')update(dt);render(t);requestAnimationFrame(frame)}
drawPortrait();for(let i=0;i<3;i++)objects.push({kind:'treat',lane:0,z:13+i*3});row(26);row(48);requestAnimationFrame(frame);
$('#start').onclick=()=>{if(mode==='pause'){mode='play';$('#overlay').classList.add('hidden');$('#pause').textContent='Ⅱ'}else reset()};
function pause(){if(mode==='play'){mode='pause';$('.eyebrow').textContent='Corrida em pausa';$('#subtitle').textContent='Sky está pronto para continuar.';$('#start').textContent='CONTINUAR';$('#overlay').classList.remove('hidden');$('#pause').textContent='▶'}else if(mode==='pause')$('#start').click()}
$('#pause').onclick=pause;document.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();act(b.dataset.act)}));let touch=null;canvas.addEventListener('pointerdown',e=>{touch=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(!touch)return;let dx=e.clientX-touch[0],dy=e.clientY-touch[1];if(Math.max(Math.abs(dx),Math.abs(dy))>26){act(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'jump':'slide');touch=null}});canvas.addEventListener('pointerup',()=>touch=null);canvas.addEventListener('pointercancel',()=>touch=null);
window.addEventListener('keydown',e=>{let k={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump',ArrowDown:'slide',s:'slide'}[e.key];if(k){e.preventDefault();if(!e.repeat)act(k)}if(e.key==='Escape'||e.key==='p')pause();if(e.key==='Enter'&&mode!=='play')$('#start').click()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()});
