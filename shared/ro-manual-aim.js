import {bonkSegmentClear} from './bonk-level.js';
import {roSkillTargetRange} from './ro-skill-range.js';
import {unitBodyGap,unitBodyStrikePoint,unitBodyRayContact} from './unit-body-shape.js';
export const RO_MANUAL_AIM_LEASE=.55;
const CURSOR_ATTACKS=new Set(['slash','projectile','chain','cone']);
export const roIsDirectionalAttack=weapon=>CURSOR_ATTACKS.has(weapon?.kind);
export const roSkillAim=(weapon,aim)=>aim?.tracking&&!roIsDirectionalAttack(weapon)?null:aim;
export function validateRoManualAim(game,unit,value){
 if(!value||!Number.isFinite(value.x)||!Number.isFinite(value.z)||Math.abs(value.x)>115||Math.abs(value.z)>115)return null;
 const {yaw}=value;
 if(yaw!==undefined&&(!Number.isFinite(yaw)||Math.abs(yaw)>Math.PI))return null;
 const tracking=value.type==='bkAim'&&value.tracking===true,target=tracking?undefined:value.target;
 if(target!==undefined&&(!Number.isSafeInteger(target)||!game.units.some(e=>e.id===target&&e.bonkEnemy&&e.alive)))return null;
 return{x:value.x,z:value.z,...(yaw!==undefined?{yaw}:{}),...(tracking?{tracking:true}:target!==undefined?{target}:{})};
}
export const activeRoManualAim=(game,unit)=>unit?.roManualAim?.until>(game?.bonk?.elapsed||0)?unit.roManualAim:null;
export function roManualAimPoint(unit,aim,range){
 if(Number.isFinite(aim.yaw))return{x:unit.x+Math.sin(aim.yaw)*range,z:unit.z+Math.cos(aim.yaw)*range};
 const dx=aim.x-unit.x,dz=aim.z-unit.z,length=Math.hypot(dx,dz);if(length<.001)return{x:unit.x+Math.sin(unit.facing||0)*range,z:unit.z+Math.cos(unit.facing||0)*range};
 const distance=Math.min(range,length);return{x:unit.x+dx/length*distance,z:unit.z+dz/length*distance};
}
export function roAimTarget(unit,targets,aim,range){
 const selected=targets.find(e=>e.id===aim.target);if(selected)return selected;
 const point=roManualAimPoint(unit,aim,range),dx=point.x-unit.x,dz=point.z-unit.z,length=Math.hypot(dx,dz)||1;
 return targets.filter(e=>{const x=e.x-unit.x,z=e.z-unit.z,along=(x*dx+z*dz)/length,side=Math.abs(x*dz-z*dx)/length;return along>0&&along<=range+(e.collisionRadius||.4)&&side<=Math.max(.65,e.collisionRadius||.4);}).sort((a,b)=>Math.hypot(a.x-unit.x,a.z-unit.z)-Math.hypot(b.x-unit.x,b.z-unit.z))[0]||null;
}

export function roAimContactTarget(unit,targets,aim,range,eligible,clear){
 const selected=aim.target===undefined?null:targets.find(e=>e.id===aim.target);
 if(selected)return selected;
 const point=roManualAimPoint(unit,aim,range),dx=point.x-unit.x,dz=point.z-unit.z,length=Math.hypot(dx,dz);
 if(length<1e-5)return null;
 let target=null,nearest=Infinity;
 for(const enemy of targets){
  if(eligible&&!eligible(enemy))continue;
  const contact=unitBodyRayContact(enemy,unit,dx/length,dz/length,range);
  if(contact!==null&&contact<nearest&&(!clear||clear(enemy))){target=enemy;nearest=contact;}
 }
 return target;
}

export function roPhysicalAimTarget(unit,targets,aim,weapon,stats,map,visible){
 const melee=weapon?.kind==='slash',ranged=weapon?.kind==='projectile'&&weapon.element==='physical';
 if(!unit?.alive||!aim||weapon?.key!=='basic'||!melee&&!ranged)return null;
 const reach=roSkillTargetRange(weapon,stats);
 if(reach<=0||!Number.isFinite(aim.yaw)&&Math.hypot(aim.x-unit.x,aim.z-unit.z)<.10)return null;
 return roAimContactTarget(unit,targets,aim,reach,
  enemy=>enemy.bonkEnemy&&enemy.alive&&(!visible||visible(enemy)),
  enemy=>unitBodyGap(enemy,unit)<=reach&&bonkSegmentClear(map,unit,melee?unitBodyStrikePoint(enemy,unit):enemy));
}
