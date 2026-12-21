// Contact sheet of sword moves in the real game (SHOT_EVAL of scripts/shot.mjs, with SHOT_GPU=1). Globals: __moves (required), __az (camera angle, rad), __chain (1 = cut each move at its cancel time), __nofire.
(async()=>{const g=__game,G=g.game,p=g.player,W=G.weapon,S=G.sword,names=window.__moves,cols=8,w=240;
const c=document.createElement('canvas');c.width=cols*w;c.height=names.length*w;const x=c.getContext('2d'),R=g.renderer,cv=R.domElement,cam=g.camera;
if(window.__nofire)W.updateFire=()=>{};for(let i=0;i<10;i++)g.step(1/60);S.start('draw');for(let i=0;i<110;i++)g.step(1/60);
for(let r=0;r<names.length;r++){const n=names[r],m=S.cfg.moves[n];
 if(window.__chain&&r>0){S.start(n);}else{for(let i=0;i<40;i++)g.step(1/60);S.start(n);}
 const end=window.__chain&&r<names.length-1?m.cancel:m.duration;let t=0;
 for(let k=0;k<cols;k++){const goal=end*(k+1)/cols;while(t<goal-1e-4){const d=Math.min(1/60,goal-t);g.step(d);t+=d}
 const y=p.yaw+(window.__az??.8),d=4.6;cam.aspect=cv.width/cv.height;cam.fov=40;cam.updateProjectionMatrix();cam.position.set(p.pos.x+Math.sin(y)*d,p.pos.y+1.7,p.pos.z+Math.cos(y)*d);cam.lookAt(p.pos.x,p.pos.y+1,p.pos.z);cam.updateMatrixWorld();g.composer.render();
 const s=cv.height;x.drawImage(cv,(cv.width-s)/2,0,s,s,k*w,r*w,w,w);x.fillStyle='#000';x.fillRect(k*w,r*w,80,14);x.fillStyle='#fff';x.font='11px sans-serif';x.fillText(n+' '+t.toFixed(2),k*w+2,r*w+11)}}
return c.toDataURL('image/png')})()
