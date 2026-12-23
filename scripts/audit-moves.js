// Audit of the ?demo clips (SHOT_EVAL of scripts/shot.mjs): blade against ground, head, torso and legs; planted feet that slide; left hand on the hilt or the blade.
// Globals: __labels (default: every sword move and reaction). Distances in cm. Prints one line per clip.
(async()=>{const g=__game,D=__demo,p=g.player,W=g.game.weapon,A=W.an,T=W.T,dt=1/60,out=[];
const V=p.pos.constructor,pos=n=>n.getWorldPosition(new V()),L=window.__labels||D.list.filter(x=>/^espada|^stop|^turn|^hurt|^knock|^getup|^death|^idle:/.test(x));
const seg=(a,b,c,d)=>{const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c),A=u.dot(u),B=u.dot(v),C=v.dot(v),E=u.dot(w),F=v.dot(w),k=A*C-B*B;let s=k>1e-9?Math.min(1,Math.max(0,(B*F-C*E)/k)):0,t=(B*s+F)/C;t=Math.min(1,Math.max(0,t));s=Math.min(1,Math.max(0,(B*t-E)/A));return [u.multiplyScalar(s).add(a).distanceTo(v.multiplyScalar(t).add(c)),s]};
const F=['Index','Middle','Ring','Little'];
for(const n of L){const m=n.startsWith('espada: ')&&W.cfg.moves[n.slice(8)],len=m?m.duration:A.seconds(n.replace('espada: ',''))||1;
 D.select('idle');for(let i=0;i<30;i++)g.step(D(dt));D.select(n);
 const r={low:[99,0],head:[99,0],torso:[99,0],leg:[99,0]},feet={left:null,right:null},slip={left:[0,0,0],right:[0,0,0]};let hilt=[0,0],face=null,t=0,seated=0;
 const min=(k,d,at)=>{if(d<r[k][0])r[k]=[d,at]};
 const blade=n.startsWith('espada');
 while(t<len-1e-6){const d=Math.min(dt,len-t);g.step(D(d));t+=d;
  W.sword.updateWorldMatrix(true,false);const gy=p.pos.y,q=W.sword.getWorldQuaternion(W.sword.quaternion.clone()),X=new V(1,0,0).applyQuaternion(q),o=pos(W.sword),a=o.clone().addScaledVector(X,W.P.bladeBase),b=o.clone().addScaledVector(X,W.P.tip);
  const inHand=blade&&!(n.endsWith('draw')&&t<.5||n.endsWith('iai')&&t<.4||n.endsWith('sheathe')&&t>.85);
  if(inHand){min('low',Math.min(a.y,b.y)-gy,t);const H=pos(T.head),U=new V(0,1,0).applyQuaternion(T.head.getWorldQuaternion(q.clone()));
   min('head',seg(a,b,H.clone().addScaledVector(U,.05),H.clone().addScaledVector(U,.17))[0]-.11,t);
   min('torso',seg(a,b,pos(T.hips),pos(T.neck))[0]-.12,t);
   for(const s of ['left','right']){min('leg',seg(a,b,pos(T[s+'UpperLeg']),pos(T[s+'LowerLeg']))[0]-.075,t);min('leg',seg(a,b,pos(T[s+'LowerLeg']),pos(T[s+'Foot']))[0]-.055,t)}}
  for(const s of ['left','right']){const f=pos(T[s+'Foot']),o=pos(T[s+'Toes']),c=feet[s],low=Math.min(f.y-gy-.144,o.y-gy-.06);
   if(c&&low<.012&&c.low<.012&&t>.12){const v=Math.min(Math.hypot(f.x-c.f.x,f.z-c.f.z),Math.hypot(o.x-c.o.x,o.z-c.o.z));slip[s][0]+=v;if(v>slip[s][1]){slip[s][1]=v;slip[s][2]=t}}feet[s]={f,o,low}}
  const inv=q.clone().invert(),loc=x=>x.sub(o).applyQuaternion(inv);
  if(W.leftHold>.99&&inHand){const ds=F.map(f=>loc(pos(W.holder.parent&&T['left'+f+'Intermediate']||W.fingers.L.find(([b])=>b.name.includes('L')&&b.name.includes(f)&&b.name.includes('2'))?.[0]||T.leftHand))).map(v=>Math.hypot(v.y,v.z));const k=Math.max(...ds);if(k>hilt[0])hilt=[k,t]}
  if(m&&m.brace&&t>.35&&!face){face={wrist:loc(pos(T.leftHand)).toArray().map(v=>+v.toFixed(3)),fingers:W.fingers.L.map(([b])=>loc(pos(b)).toArray().map(v=>+v.toFixed(3)).join('/'))}}
 }
 const cm=([v,at])=>(v*100).toFixed(1)+'@'+at.toFixed(2);
 out.push(n.padEnd(20)+(blade?` chao ${cm(r.low)} cabeca ${cm(r.head)} tronco ${cm(r.torso)} perna ${cm(r.leg)}`:'')+` | pe E ${(slip.left[0]*100).toFixed(1)} max ${cm([slip.left[1],slip.left[2]])} D ${(slip.right[0]*100).toFixed(1)} max ${cm([slip.right[1],slip.right[2]])}`+(hilt[0]?` | dedos ${cm(hilt)}`:'')+(face?` | face ${JSON.stringify(face)}`:''))}
return '\n'+out.join('\n')})()
