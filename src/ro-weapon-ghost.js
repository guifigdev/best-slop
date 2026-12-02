import * as T from 'three';
import {roAttackProfile} from '../shared/ro-attack-catalog.js';
import {roHeldWeaponKey} from './ro-voxel-weapons.js';

export const RO_WEAPON_GHOST_LIMIT=18;
export const roWeaponGhostTail=duration=>Math.min(.17,Math.max(.10,duration*.44));
export const roWeaponGhostAlpha=(elapsed,tail)=>.27*Math.max(0,1-elapsed/tail)**1.25;
const SLICES=6;
const validAction=action=>!['mount','passive','dash'].includes(action.attackKind);

export function roWeaponGhostRelease(unit,time){
 const release=unit?.roSkillRelease;
 if(!release||!Number.isFinite(release.time)||release.time>time)return null;
 const action={time:release.time,skillKey:release.key,element:release.element,attackKind:release.kind};
 return validAction(action)?action:null;
}
export const isRoWeaponGhostAttack=event=>event?.type==='roAttack'&&Number.isFinite(event.time)&&validAction(event);
export function collectRoWeaponAttacks(effects,time,attacks){
 attacks.clear();
 for(const event of effects||[])if(isRoWeaponGhostAttack(event)&&event.time<=time&&time-event.time<1.8){
  const older=attacks.get(event.source);
  if(!older||event.time>=older.time)attacks.set(event.source,event);
 }
 return attacks;
}

// Cache a few slices along the actual sculpture's longest axis. Bounds are
// clipped to each slice so curved bows and offset axe heads retain their shape.
export function roWeaponGhostSections(parts){
 if(!parts.length)return [];
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const p of parts)for(let d=0;d<3;d++){
  min[d]=Math.min(min[d],p[d]-p[d+3]*.5);
  max[d]=Math.max(max[d],p[d]+p[d+3]*.5);
 }
 const length=max.map((v,d)=>v-min[d]),axis=length.indexOf(Math.max(...length));
 const count=Math.min(SLICES,Math.max(1,Math.ceil(length[axis]/.11))),step=length[axis]/count;
 const boxes=[];
 for(let i=0;i<count;i++){
  const lo=min[axis]+i*step,hi=lo+step;
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(const p of parts){
   if(p[axis]+p[axis+3]*.5<=lo||p[axis]-p[axis+3]*.5>=hi)continue;
   for(let d=0;d<3;d++){
    low[d]=Math.min(low[d],p[d]-p[d+3]*.5);
    high[d]=Math.max(high[d],p[d]+p[d+3]*.5);
   }
  }
  if(!Number.isFinite(low[axis]))continue;
  low[axis]=Math.max(low[axis],lo);
  high[axis]=Math.min(high[axis],hi);
  boxes.push([...high.map((v,d)=>(v+low[d])*.5),...high.map((v,d)=>v-low[d]),i===count-1?0xf1fbff:i%2?0xd3eaff:0x82b6ec]);
 }
 return boxes;
}

const attachmentProfiles=new WeakMap();
function attachmentProfile(spec){
 if(attachmentProfiles.has(spec))return attachmentProfiles.get(spec);
 const {weaponRig:rig}=spec,spaces=new Map(),partsByNode=new Map();
 for(const arm of rig?.arms||[])for(const id of arm.indices)spaces.set(id,[arm.key,arm.pivot]);
 if(rig&&!rig.arms)for(const id of rig.indices)spaces.set(id,['arm',rig.pivot]);
 for(const id of rig?.weapon?.indices||[])spaces.set(id,['wrist',rig.weapon.pivot]);
 for(const id of spec.heldWeaponParts){
  const part=spec.parts[id],space=spaces.get(id);
  const group=space?.[0]||'body',pivot=space?.[1];
  if(!partsByNode.has(group))partsByNode.set(group,[]);
  partsByNode.get(group).push(pivot?part.map((v,i)=>i<3?v-pivot[i]:v):part);
 }
 const result=[...partsByNode].map(([mount,parts])=>({mount,sections:roWeaponGhostSections(parts)}));
 attachmentProfiles.set(spec,result);
 return result;
}

export function roWeaponGhostAttachments(spec,body,rig){
 if(!spec?.heldWeaponParts?.length)return [];
 const nodes={body,wrist:rig?.wrist,arm:rig?.group};
 for(const arm of rig?.arms||[])nodes[arm.key]=arm.group;
 return attachmentProfile(spec).map(({mount,sections})=>({node:nodes[mount],sections})).filter(v=>v.node&&v.sections.length);
}

const moved=(old,current)=>current.some((matrix,i)=>{
 const last=old[i].elements;
 return matrix.elements.some((v,j)=>Math.abs(v-last[j])>.012);
});
const SAMPLE=.055;

// This path samples the visible weapon nodes after the actor's pose, allowing
// thrusts, bows, staves and paired items to follow their own animation.
export function createRoWorldWeaponGhosts(maxActors){
 const records=new Map(),actions=new Map(),sources=new Set(),position=new T.Vector3(),size=new T.Vector3(),
  side=new T.Vector3(),axis=new T.Vector3(),rotation=new T.Quaternion();
 let last=-Infinity,world=null;
 function reset(){records.clear();actions.clear();sources.clear();last=-Infinity;world=null;}
 return {sources,reset,update(state,time,{actors,firstPersonOwner,attackEvents},emit){
  const key=[state?.options?.mode,state?.worldSeed,state?.matchId,state?.bonk?.map?.seed,state?.bonk?.map?.stageKey,state?.bonk?.floor].join(':');
  if(key!==world||time<last)reset();
  world=key;last=time;sources.clear();
  if(!actors||state?.options?.mode!=='bonk'){records.clear();return;}
  const recent=attackEvents||collectRoWeaponAttacks(state.effects,time,actions);
  const units=state.units||[];
  for(let i=units.length-1;i>=0&&sources.size<maxActors;i--){
   const unit=units[i];
   if(!unit.bonkHero||!unit.alive||unit.roMining||unit.id===firstPersonOwner)continue;
   const actor=actors.get(unit.id),held=actor?.weaponGhosts;
   if(!actor?.root.visible||!held?.length)continue;
   const event=recent.get(unit.id),release=roWeaponGhostRelease(unit,time);
   const action=release&&(!event||release.time>event.time)?release:event;
   if(!action||action.weaponKey&&action.weaponKey!==roHeldWeaponKey(unit))continue;
   const profile=roAttackProfile(action,unit);
   const age=time-action.time;
   const tail=roWeaponGhostTail(profile.duration);
   if(age>profile.duration+tail)continue;
   sources.add(unit.id);
   let row=records.get(unit.id);
   if(!row||row.held!==held){
    const sections=held.reduce((n,h)=>n+h.sections.length,0);
    row={held,frames:[],limit:Math.max(1,Math.floor(RO_WEAPON_GHOST_LIMIT/sections))};
    records.set(unit.id,row);
   }
   while(row.frames.length&&time-row.frames[0].time>=tail)row.frames.shift();
   const previous=row.frames.at(-1);
   const current=held.map(({node})=>{node.updateWorldMatrix(true,false);return node.matrixWorld;});
   if(age<=profile.duration&&(!previous||time-previous.time>=SAMPLE)){
    if(!previous||moved(previous.matrices,current)){
     row.frames.push({time,matrices:current.map(matrix=>matrix.clone())});
     if(row.frames.length>row.limit)row.frames.shift();
    }
   }
   // A lone sample is shown only after the actual weapon has moved away.
   for(const frame of row.frames){
    const elapsed=time-frame.time;
    if(elapsed<.015||!moved(frame.matrices,current))continue;
    const alpha=roWeaponGhostAlpha(elapsed,tail);
    for(const [j,{sections}] of held.entries()){
     const matrix=frame.matrices[j];
     matrix.decompose(position,rotation,size);
     const up=axis.set(0,1,0).applyQuaternion(rotation).toArray(),right=side.set(1,0,0).applyQuaternion(rotation).toArray();
     for(const [x,y,z,w,h,d,color] of sections){
      position.set(x,y,z).applyMatrix4(matrix);
      emit([position.x,position.y,position.z,w*size.x,h*size.y,d*size.z,color,alpha,up,right]);
     }
    }
   }
  }
  for(const id of records.keys())if(!sources.has(id))records.delete(id);
 }};
}
