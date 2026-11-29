import {roAttackProfile} from '../shared/ro-attack-catalog.js';

// Keep the hero below the horizon without making ground attacks leave the view.
export const RO_CAMERA_DEFAULT_ELEVATION=.28;
export function roCameraAimHeight(distance=22){
 return Math.max(2.8,Math.min(4.8,(Number.isFinite(distance)?distance:22)*.12+1.5));
}

export const RO_CAMERA_PLAY_DISTANCE=18;
export function roCameraDistance(distance,{debug=false,freeZoom=false}={}){return debug&&freeZoom?Math.max(6,Math.min(120,Number.isFinite(distance)?distance:RO_CAMERA_PLAY_DISTANCE)):RO_CAMERA_PLAY_DISTANCE;}

export function roLeftDragCamera(weapons=[],manualSkill=false){const active=weapons.filter(w=>w&&!w.mount&&w.kind!=='passive');return !manualSkill&&active.length>0&&active.every(w=>w.auto!==false);}
export function roCameraDamp(current,wanted,dt,rate=18){return current+(wanted-current)*(1-Math.exp(-rate*Math.max(0,Math.min(.1,Number.isFinite(dt)?dt:0))));}
export function roFirstPersonEyeHeight(modelEye=1.65,scale=1,seat=0){return Math.max(2.15,(Number.isFinite(modelEye)?modelEye:1.65)*(Number.isFinite(scale)?scale:1)+.55)+Math.max(0,Number.isFinite(seat)?seat:0);}
export function roFirstPersonPose({x=0,z=0,ground=0,eyeHeight=2.15,yaw=0,pitch=0}={}){const y=ground+Math.max(.7,eyeHeight);return{position:{x,y,z},look:{x:x-Math.sin(yaw)*Math.cos(pitch)*18,y:y+Math.sin(pitch)*18,z:z-Math.cos(yaw)*Math.cos(pitch)*18}};}
export function roFirstPersonShotOffset(shot,owner,eyeHeight=2.15){if(shot.source!==owner||shot.roMageBolt||!Number.isFinite(shot.dx)||!Number.isFinite(shot.dz))return{x:0,y:0,z:0};const fade=Math.max(0,1-(shot.travelled||0)/3);if(!fade)return{x:0,y:0,z:0};return{x:((-shot.dz||0)*.32+(shot.dx||0)*.45)*fade,y:Math.max(0,eyeHeight-.3-1.25)*fade,z:((shot.dx||0)*.32+(shot.dz||0)*.45)*fade};}

export function roMouseAimYaw(unit,cursor,cameraYaw,previous){
 if(Number.isFinite(cameraYaw))return cameraYaw+Math.PI;
 if(cursor){
  const dx=cursor.x-unit.x,dz=cursor.z-unit.z;
  if(Math.hypot(dx,dz)>.10)return Math.atan2(dx,dz);
 }
 return previous;
}

// The captured reticle follows camera yaw from the hero, even while the
// third-person camera is still catching up to the hero's movement.
export function roForwardAimPoint(unit,cameraYaw){
 return {x:unit.x-Math.sin(cameraYaw)*18,z:unit.z-Math.cos(cameraYaw)*18};
}

export function roHeroVisualFacing(unit,{attack,time,elapsed,mouseYaw}={}){
 const facing=unit.facing||0;
 if(!unit.alive)return facing;
 if(Number.isFinite(mouseYaw))return mouseYaw;
 if(unit.roMining||unit.bonkDashUntil>elapsed)return facing;
 const cast=unit.roCasting,casting=cast&&elapsed<cast.finishAt;
 const age=attack?time-attack.time:Infinity;
 if(!casting&&Number.isFinite(attack?.direction)&&age>=0&&age<roAttackProfile(attack,unit).duration)return attack.direction;
 return roMouseAimYaw(unit,casting?cast.aim:null,undefined,facing);
}
