// Contact sheet of ?demo clips (SHOT_EVAL of scripts/shot.mjs, with SHOT_GPU=1). Globals: __labels (required), __az (rad), __cols, __cell, __dist, __from/__to (0..1 of the clip), __follow (0 = camera fixed in the world).
(async()=>{const g=__game,D=__demo,p=g.player,W=g.game.weapon,A=g.animator||W.an,cols=window.__cols||10,w=window.__cell||240,L=window.__labels,dt=1/60;
const c=document.createElement('canvas');c.width=cols*w;c.height=L.length*w;const x=c.getContext('2d'),R=g.renderer,cv=R.domElement,cam=g.camera;
document.querySelectorAll('body>div').forEach(e=>{if(e.style.zIndex==='50')e.remove()});
if(window.__nofire&&W.fire)W.updateFire=()=>{};
for(let r=0;r<L.length;r++){const n=L[r],m=n.startsWith('espada: ')&&W.cfg.moves[n.slice(8)],len=m?m.duration:A.seconds(n.replace('espada: ',''))||1;
 D.select('idle');for(let i=0;i<40;i++)g.step(D(dt));D.select(n);const y0=p.yaw,h=p.pos.clone();let t=0;
 for(let k=0;k<cols;k++){const a=window.__from||0,b=window.__to||1,goal=len*(a+(b-a)*(k+(a||b<1?0:1))/(cols-(a||b<1?1:0)));while(t<goal-1e-4){const d=Math.min(dt,goal-t);g.step(D(d));t+=d}
 const y=y0+(window.__az??.8),d=window.__dist||4.4,f=window.__follow===0?h:p.pos,q=window.__y||.85;cam.aspect=cv.width/cv.height;cam.fov=window.__fov||36;cam.updateProjectionMatrix();cam.position.set(f.x+Math.sin(y)*d,f.y+1.5,f.z+Math.cos(y)*d);cam.lookAt(f.x,f.y+q,f.z);cam.updateMatrixWorld();g.composer.render();
 const s=cv.height;x.drawImage(cv,(cv.width-s)/2,0,s,s,k*w,r*w,w,w);x.fillStyle='#000';x.fillRect(k*w,r*w,98,14);x.fillStyle='#fff';x.font='11px sans-serif';x.fillText(n.replace('espada: ','e:')+' '+t.toFixed(2),k*w+2,r*w+11)}}
return c.toDataURL('image/png')})()
