import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createRoSolidHitArt,roHitSparkParts,RO_SOLID_HIT_BUDGET as B} from '../src/ro-solid-hit-art.js';
import {createRoAttackArt} from '../src/ro-attack-art.js';
import {createRoEquipment} from '../shared/ragnarok-equipment.js';

const source={id:1,bonkHero:true,alive:true,x:0,z:0,facing:0,roLineage:'dragonknight'},target={id:2,bonkEnemy:true,alive:true,x:0,z:1.8,size:1.3,collisionRadius:.6},damage={id:7,time:1,type:'damage',target:2,source:1,amount:20},stroke={id:8,time:1,type:'roAttack',bonk:true,source:1,target:2,skillKey:'bash',attackKind:'slash',x:0,z:0,tx:0,tz:1.8,hitX:0,hitZ:1.2,direction:0,range:2.1};
test('hit particles form sparse contact glints on the real body contact, spread and fade without a floor ring or periodic spam',()=>{
 const parts=roHitSparkParts(damage,1.04,target,source,()=>3),late=roHitSparkParts(damage,1.18,target,source,()=>3);assert.equal(parts.length,16);assert.ok(parts.every(p=>p[1]>3.5));assert.ok(parts.every(p=>Math.abs(p[0])<.4));assert.ok(parts.every((p,i)=>p[7]>late[i][7]));for(const patch of [{periodic:true},{amount:0},{miss:true}])assert.deepEqual(roHitSparkParts({...damage,...patch},1.1,target,source),[]);assert.deepEqual(roHitSparkParts(damage,1.3,target,source),[]);assert.deepEqual(roHitSparkParts(damage,1.1,{...target,bonkEnemy:false},source),[]);
});
test('a weapon swing without a sampled model emits contact sparks and no independent trail batch',()=>{
 const scene=new T.Scene(),art=createRoAttackArt({scene,solidHits:true}),state={options:{mode:'bonk'},bonk:{map:{seed:1}},units:[source,target],effects:[stroke,{...damage,time:1.28}]};
 try{
  art.update(state,1.32,()=>0);
  assert.equal(art.stats().atlasBytes,0);
  assert.equal(art.stats().solid.particles,16);
  assert.ok(art.stats().solid.glows>0);
  assert.equal(art.stats().solid.ghosts,0);
  assert.equal(art.stats().katar.instances,0);
 }finally{art.dispose();}
 assert.equal(scene.children.length,0);
});

test('weapon ghosts use the sampled transform and share the existing hit batch',()=>{
 const scene=new T.Scene(),art=createRoSolidHitArt({scene}),root=new T.Group(),blade=new T.Group();
 root.add(blade);blade.position.set(2,1,3);
 const sections=[[0,.4,0,.1,.8,.06,0xf1fbff]],actors=new Map([[source.id,{root,weaponGhosts:[{node:blade,sections}]}]]);
 const state={options:{mode:'bonk'},bonk:{map:{seed:1}},units:[source,target],effects:[stroke]};
 try{
  art.update(state,1.08,()=>0,{actors});
  assert.equal(art.stats().ghosts,0);
  blade.position.set(4,1,3);blade.rotation.z=.5;
  art.update(state,1.16,()=>0,{actors});
  assert.equal(art.stats().ghosts,1);
  assert.equal(art.stats().drawCalls,1);
  const matrix=new T.Matrix4();scene.children[0].getMatrixAt(0,matrix);
  assert.deepEqual(matrix.elements.slice(12,15).map(v=>+v.toFixed(4)),[2,1.4,3]);
  art.update(state,1.17,()=>0,{actors,firstPersonOwner:source.id});
  assert.equal(art.stats().ghosts,0);
  art.reset();
  assert.equal(art.stats().particles,0);
  assert.ok(art.stats().particles<=B.instances);
 }finally{art.dispose();}
});
