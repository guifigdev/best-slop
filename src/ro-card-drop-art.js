import * as T from 'three';
import {RO_CARDS} from '../shared/ragnarok-equipment.js';
import {roCardRarityVisual} from '../shared/ro-card-rarity.js';
export const RO_CARD_DROP_DURATION=18;
export const RO_CARD_GROUND_DURATION=180;
export const roCardPickupRequest=drop=>({button:0,point:{x:drop.x,z:drop.z},roCardDrop:drop.id});
// The card body and its name carry the rarity in one shared draw.
export function createRoCardDropArt({scene,container,onPickup=()=>{}}){
 const geometry=new T.BoxGeometry(1,1,1),material=new T.MeshBasicMaterial({toneMapped:false}),body=new T.InstancedMesh(geometry,material,512),dummy=new T.Object3D(),color=new T.Color(),point=new T.Vector3();
 body.name='ro-rarity-card-drops';body.frustumCulled=false;body.count=0;scene.add(body);
 let labels=null,disposed=false,keys=[];const labelPool=new Map(),locked=new Set();if(container?.ownerDocument){labels=container.ownerDocument.createElement('div');labels.className='ro-card-world-labels';container.append(labels);}
 function update(drops,state,time,heightAt=()=>0,camera,ownerId){
  if(disposed)return;body.count=0;keys=[];const shown=new Set(),rectangles=[];if(state?.options?.mode!=='bonk'){if(labels)labels.replaceChildren();labelPool.clear();locked.clear();return;}
  const owner=state.units?.find(u=>u.id===ownerId)||state.units?.find(u=>u.bonkHero&&!u.bonkEnemy);
  for(const drop of drops.slice(-32)){const card=RO_CARDS[drop.key],age=time-drop.at;if(!card||age<0||age>=(drop.pending?RO_CARD_GROUND_DURATION:RO_CARD_DROP_DURATION))continue;const rarity=roCardRarityVisual(card),fly=drop.pending?0:Math.max(0,(age-16)/2),x=drop.x+((owner?.x??drop.x)-drop.x)*fly,z=drop.z+((owner?.z??drop.z)-drop.z)*fly,floor=heightAt(x,z),y=floor+.72+Math.sin(time*3)*.1+fly*.8,yaw=time*.6;
   const add=(dx,dy,dz,w,h,d,tint)=>{dummy.position.set(x+dx*Math.cos(yaw)+dz*Math.sin(yaw),y+dy,z+dz*Math.cos(yaw)-dx*Math.sin(yaw));dummy.rotation.set(0,yaw,0);dummy.scale.set(w,h,d);dummy.updateMatrix();body.setMatrixAt(body.count,dummy.matrix);body.setColorAt(body.count++,color.set(tint));};
   add(0,0,0,.62,.86,.09,rarity.color);for(const side of [-1,1]){add(0,0,side*.052,.49,.72,.025,0xfff0cd);add(0,.06,side*.071,.18,.24,.02,rarity.color);add(0,-.22,side*.071,.31,.035,.02,rarity.color);add(0,.29,side*.071,.28,.03,.02,rarity.color);}
   keys.push(rarity.id);
   if(labels&&camera){point.set(x,floor+1.72,z).project(camera);if(point.z>=-1&&point.z<=1&&Math.abs(point.x)<1&&Math.abs(point.y)<1){const id=drop.id??drop.key+':'+drop.at;shown.add(id);let el=labelPool.get(id);if(!el){el=container.ownerDocument.createElement(drop.pending?'button':'div');el.className='ro-card-world-label';if(drop.pending){el.type='button';el.classList.add('ro-card-pickup');el.onpointerdown=event=>event.stopPropagation();el.onpointerenter=()=>locked.add(id);el.onpointerleave=()=>locked.delete(id);el.onfocus=()=>locked.add(id);el.onblur=()=>locked.delete(id);el.onclick=event=>{event.stopPropagation();onPickup(drop);};el.setAttribute('aria-label','Recolher '+card.name);}labelPool.set(id,el);labels.append(el);el.textContent=card.name;const sub=container.ownerDocument.createElement('small');sub.textContent=rarity.name+(drop.pending?' · Clique para recolher':' · Carta conquistada');el.append(sub);}if(drop.pending){const distance=owner?Math.hypot(owner.x-drop.x,owner.z-drop.z):Infinity,sub=el.querySelector('small');if(sub)sub.textContent=rarity.name+(distance<=4?' · Clique para recolher':' · Aproxime-se'+(Number.isFinite(distance)?' · '+Math.ceil(distance)+' m':''));}el.style.setProperty('--ro-card-rarity',rarity.color);const w=el.offsetWidth||190,h=el.offsetHeight||43,x=Math.max(w/2+8,Math.min(container.clientWidth-w/2-8,(point.x*.5+.5)*container.clientWidth));let y=(-point.y*.5+.5)*container.clientHeight;for(let pass=0;pass<32;pass++){const overlap=rectangles.find(r=>Math.abs(r.x-x)<(r.w+w)/2+6&&y-h<r.y+6&&y>r.y-r.h-6);if(!overlap)break;y=overlap.y-overlap.h-7;}y=Math.max(h+8,y);if(locked.has(id)&&el.style.left){rectangles.push({x:parseFloat(el.style.left),y:parseFloat(el.style.top),w,h});}else{rectangles.push({x,y,w,h});el.style.left=x+'px';el.style.top=y+'px';}}}
  }
  for(const [id,el]of labelPool)if(!shown.has(id)){el.remove();labelPool.delete(id);locked.delete(id);}
  if(body.count){body.instanceMatrix.needsUpdate=body.instanceColor.needsUpdate=true;}
 }
 return{update,stats:()=>({cards:keys.length,rarities:[...keys],drawCalls:body.count?1:0}),dispose(){if(disposed)return;disposed=true;locked.clear();labelPool.clear();labels?.remove();body.removeFromParent();body.dispose();geometry.dispose();material.dispose();}};
}
