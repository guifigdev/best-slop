import {createRoWorldWeaponGhosts} from './ro-weapon-ghost.js';
import * as T from 'three';
import {roAttackProfile} from '../shared/ro-attack-catalog.js';
import {unitBodyStrikePoint} from '../shared/unit-body-shape.js';

export const RO_SOLID_HIT_BUDGET=Object.freeze({hits:24,strokes:16,instances:1024,drawCalls:2,planes:0});
export function roSolidWeaponHandles(event,unit){
 if(event?.type!=='roAttack'||!unit?.bonkHero||event.attackKind!=='slash'||['gc_crossimpact','gc_counterslash'].includes(event.skillKey))return false;
 const p=roAttackProfile(event,unit);return (['blade','dagger','fist'].includes(p.family)||p.family==='impact'&&['overhead','axeSlam'].includes(p.motion))&&!((!event.skillKey||event.skillKey==='basic')&&['daggerStreaks','katarCross'].includes(p.motion));
}
export function roHitSparkParts(event,time,target,source,heightAt=()=>0){
 const age=time-event.time;if(!target?.bonkEnemy||event.type!=='damage'||!(event.amount>0)||event.periodic||event.miss||age<0||age>=.24)return[];
 const p=age/.24,fade=Math.pow(1-p,1.4),contact=source?unitBodyStrikePoint(target,source):target,scale=event.critical?1.2:1,y=heightAt(target.x,target.z)+Math.min(2.6,Math.max(.55,(target.size||1)*.75))+(target.flying?target.altitude||1.5:0),yaw=source?Math.atan2(target.x-source.x,target.z-source.z):0,c=Math.cos(yaw),s=Math.sin(yaw),parts=[];
 // Sparse metal glints leave the contact point; no fixed X or screen decal.
 for(let i=0;i<16;i++){const a=i*2.39996+(Number(event.id)||1),r=(.035+age*1.7)*scale,sz=(i%3===0?.026:.016)*scale,dx=Math.sin(a),dy=Math.cos(a*1.7),dz=Math.cos(a);parts.push([contact.x+dx*r,y+dy*r,contact.z+dz*r*.55,sz,sz*(i%3===0?2.2:1),sz,i%4===0?0xffd59b:0xffefcb,fade*(i%3===0?.65:.42)]);}
 return parts;
}
export function createRoSolidHitArt({scene}){
 const B=RO_SOLID_HIT_BUDGET,dummy=new T.Object3D(),color=new T.Color(),axis=new T.Vector3(0,1,0),direction=new T.Vector3(),normal=new T.Vector3(),radial=new T.Vector3(),basis=new T.Matrix4(),meshes=[],geometries=[],materials=[];let disposed=false;
 for(let i=0;i<2;i++){const g=new T.BoxGeometry(1,1,1);g.setAttribute('hitAlpha',new T.InstancedBufferAttribute(new Float32Array(B.instances),1));const m=new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:i?T.OneFactor:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});m.onBeforeCompile=shader=>{shader.vertexShader='attribute float hitAlpha;varying float vHitAlpha;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHitAlpha=hitAlpha;');shader.fragmentShader='varying float vHitAlpha;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vHitAlpha;');};m.customProgramCacheKey=()=> 'physical-weapon-afterimages';const mesh=new T.InstancedMesh(g,m,B.instances);mesh.name=i?'ro-hit-particle-glow':'ro-solid-weapon-and-hit-particles';mesh.frustumCulled=false;mesh.count=0;mesh.visible=false;mesh.renderOrder=6;scene.add(mesh);meshes.push(mesh);geometries.push(g);materials.push(m);}
 const put=(parts,glow=false)=>{for(const [index,part] of parts.entries())for(let layer=0;layer<(glow&&index<6?2:1);layer++){const [x,y,z,w,h,d,tint,alpha,rotation,side]=part,mesh=meshes[layer],i=mesh.count;if(i>=B.instances)break;dummy.position.set(x,y,z);if(side){direction.fromArray(rotation).normalize();normal.fromArray(side).normalize();normal.addScaledVector(direction,-normal.dot(direction)).normalize();if(normal.lengthSq()<.01)normal.set(0,1,0).addScaledVector(direction,-direction.y).normalize();radial.crossVectors(normal,direction).normalize();basis.makeBasis(normal,direction,radial);dummy.quaternion.setFromRotationMatrix(basis);}else if(rotation)dummy.quaternion.setFromUnitVectors(axis,direction.fromArray(rotation).normalize());else dummy.quaternion.identity();dummy.scale.set(w*(layer?2.4:1),h*(layer?1.25:1),d*(layer?2.4:1));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,color.setHex(tint));geometries[layer].attributes.hitAlpha.setX(i,alpha*(layer?.20:1));mesh.count++;}};
 const ghosts=createRoWorldWeaponGhosts(B.strokes),afterimages=[];
 return {
  update(state,time,heightAt=()=>0,{firstPersonOwner=null,actors,attackEvents,ghostState=state}={}){
   if(disposed)return;
   for(const m of meshes)m.count=0;
   afterimages.length=0;
   ghosts.update(ghostState,time,{actors,firstPersonOwner,attackEvents},part=>afterimages.push(part));
   if(state?.options?.mode==='bonk'){
    const units=new Map((state.units||[]).map(u=>[u.id,u]));
    for(const e of (state.effects||[]).filter(e=>e.type==='damage'&&time>=e.time&&time-e.time<.24).slice(-B.hits))
     put(roHitSparkParts(e,time,units.get(e.target),units.get(e.source),heightAt),true);
    put(afterimages);
   }
   for(let i=0;i<2;i++){
    const mesh=meshes[i];mesh.visible=mesh.count>0;
    if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;geometries[i].attributes.hitAlpha.needsUpdate=true;}
   }
  },
  reset(){ghosts.reset();afterimages.length=0;for(const m of meshes){m.count=0;m.visible=false;}},
  stats:()=>({particles:meshes[0].count,glows:meshes[1].count,ghosts:afterimages.length,drawCalls:meshes.filter(m=>m.count).length,planes:0}),
  dispose(){if(disposed)return;disposed=true;ghosts.reset();for(const m of meshes){m.removeFromParent();m.dispose();}geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}
 };
}
