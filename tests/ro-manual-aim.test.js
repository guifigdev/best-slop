import test from 'node:test';
import assert from 'node:assert/strict';
import {unitBodyHull,unitBodyRayContact} from '../shared/unit-body-shape.js';
import {RO_MONSTER_BODY_HULLS} from '../shared/ro-monster-body-hulls.js';
import {roPhysicalAimTarget} from '../shared/ro-manual-aim.js';
import {createRoEquipment} from '../shared/ragnarok-equipment.js';
import {Game} from '../shared/simulation.js';
import {RO_CAST_MOVE_MULTIPLIER,RO_BASE_MOVE_SPEED} from '../shared/ro-locomotion.js';
import {RO_LINEAGES} from '../shared/ragnarok-jobs.js';
import {bonkStats} from '../shared/bonk.js';
import {roSkillCastTime} from '../shared/ro-skill-controls.js';
import {BONK_WEAPONS} from '../shared/bonk-catalog.js';
import {createBonkUI} from '../src/bonk-ui.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function arena(){const g=new Game(152,{mode:'bonk',bonkLineage:'windhawk'});g.addPlayer('p','knight');g.command('p',{type:'bkReady'});const u=g.player('p');Object.assign(g.bonk,{routeVersion:0,spawnAt:Infinity,bossSpawned:true,objectives:[],pickups:[],bossUnlocked:false});g.bonk.map.obstacles=[];g.obstacles=[];g.units=[u];u.bonkBuild.weapons={basic:1,firebolt:1};u.bonkSkillSlots=['basic','firebolt'];u.bonkSkillAuto={basic:false,firebolt:false};u.bonkInvulnerableUntil=Infinity;u.mana=10000;return{g,u};}
function enemy(g,u,x=5,z=0){const e={id:g.id(),bonkEnemy:true,dungeonSpecies:'rat',alive:true,team:100,x:u.x+x,z:u.z+z,hp:1e8,maxHp:1e8,damage:0,speed:0,collisionRadius:.3,size:1,bonkNextAttack:Infinity,bonkNextSpecial:Infinity};g.units.push(e);return e;}
function advance(g,seconds){for(let left=seconds;left>1e-8;left-=.05)g.tick(Math.min(left,.05));}
function unlock(u){u.bonkWeaponAt={};u.roSkillActionUntil=u.roAfterCastUntil=0;delete u.roAutoQueue;}

test('a real archer fires at the explicit cursor rather than walking direction or a nearby enemy',()=>{
 const {g,u}=arena();enemy(g,u,5,0);g.command('p',{type:'bkMove',dx:1,dz:0});assert.ok(g.command('p',{type:'bkAim',active:true,x:u.x,z:u.z-10}));assert.ok(g.command('p',{type:'bkCast',key:'basic',x:u.x,z:u.z-10}));const shot=g.bonk.projectiles[0];assert.ok(shot);near(shot.dx,0);near(shot.dz,-1);g.tick(.05);assert.ok(u.x>0);assert.ok(Math.cos(u.facing)<-.99,'the archer faces its aim while strafing');
});

test('an archer can shoot empty ground, clicked targets are authoritative and malformed or foreign input is rejected',()=>{
 const {g,u}=arena();assert.ok(g.command('p',{type:'bkCast',key:'basic',x:u.x-10,z:u.z}));near(g.bonk.projectiles[0].dx,-1);const target=enemy(g,u,3,3);unlock(u);assert.ok(g.command('p',{type:'bkCast',key:'basic',x:target.x,z:target.z,target:target.id}));const shot=g.bonk.projectiles.at(-1);near(shot.dx,Math.SQRT1_2);near(shot.dz,Math.SQRT1_2);
 for(const command of [{type:'bkAim',active:'true',x:0,z:0},{type:'bkAim',active:true,x:Infinity,z:0},{type:'bkAim',active:true,x:500,z:0},{type:'bkCast',key:'basic',x:NaN,z:0},{type:'bkCast',key:'basic',x:0,z:0,target:u.id}]){const before=g.bonk.projectiles.length;assert.equal(g.command('p',command),false);assert.equal(g.bonk.projectiles.length,before);}assert.equal(g.command('other',{type:'bkCancelCast'}),false);
});

test('AUTO retains nearest-enemy targeting without manual input and resumes after release or stale aim expiry',()=>{
 for(const expired of [false,true]){const {g,u}=arena(),target=enemy(g,u,5,0);u.bonkSkillAuto.basic=true;g.command('p',{type:'bkMove',dx:0,dz:1});assert.ok(g.command('p',{type:'bkAim',active:true,x:u.x,z:u.z-10}));if(expired){u.roManualAim.until=0;}else assert.ok(g.command('p',{type:'bkAim',active:false}));g.tick(.05);const attack=g.effects.find(e=>e.type==='roAttack'&&e.skillKey==='basic');assert.ok(attack);assert.equal(attack.target,target.id);const shot=g.bonk.projectiles[0];assert.ok(shot.dx>.99);assert.ok(Math.abs(shot.dz)<.1);}
});

test('archer basics fire exactly one aimed arrow even with oversized extra-projectile bonuses',()=>{
 for(const extras of [0,8,40]){
  const {g,u}=arena();u.bonkBuild.relics.silvermirror=extras;enemy(g,u,.5,-5);
  assert.ok(g.command('p',{type:'bkCast',key:'basic',x:u.x,z:u.z-15}));
  const shots=g.bonk.projectiles;assert.equal(shots.length,1);
  near(shots.reduce((sum,p)=>sum+p.dx,0),0);
  for(const shot of shots)assert.ok(shot.dz<-.95,'every extra arrow stays in the forward aiming cone');
 }
});

test('held cursor aim is reprojected while the camera follows movement even without a pointermove event',()=>{
 const sent=[],u={id:1,alive:true},state={options:{mode:'bonk'},players:{p:1},units:[u],bonk:{stage:'playing',weapons:[{key:'basic',kind:'projectile',ready:true,attackDelay:.8}]}},cursor={x:10,z:0};
 const ui=createBonkUI({getState:()=>state,getOwner:()=> 'p',send:c=>(sent.push(c),true),getHeld:()=>new Set(['d']),view:{roAimPoint:()=>({...cursor})}});
 ui.point({point:{x:10,z:0},button:0,aimPressed:true});
 cursor.x=20;cursor.z=6;ui.updateInput(1000);
 assert.deepEqual(sent.findLast(c=>c.type==='bkAim'),{type:'bkAim',active:true,x:20,z:6});
 cursor.x=25;cursor.z=8;ui.updateInput(performance.now()+2000);
 assert.deepEqual(sent.findLast(c=>c.type==='bkCast'),{type:'bkCast',key:'basic',x:25,z:8});
 ui.point({button:0,aimReleased:true});const n=sent.length;ui.updateInput(performance.now()+4000);assert.ok(!sent.slice(n).some(c=>c.type==='bkCast'));
});

test('base walking is substantially slower, with normalized diagonal speed and no class-dependent reset',()=>{
 const {g,u}=arena();assert.equal(RO_BASE_MOVE_SPEED,5);assert.equal(bonkStats(u).speed,5);
 const start={x:u.x,z:u.z};g.command('p',{type:'bkMove',dx:1,dz:1});advance(g,.2);
 near(Math.hypot(u.x-start.x,u.z-start.z),1);
});

test('casting slows movement and clears ice momentum, preserves aimed target until release and right-click cancels without spending SP',()=>{
 const {g,u}=arena(),target=enemy(g,u,5,0);const castTime=roSkillCastTime(BONK_WEAPONS.firebolt,1,bonkStats(u)).total;assert.ok(castTime>0);u.roIceMotion={x:6,z:0};g.command('p',{type:'bkMove',dx:1,dz:0});const start={x:u.x,z:u.z},mana=u.mana;assert.ok(g.command('p',{type:'bkCast',key:'firebolt',x:target.x,z:target.z,target:target.id}));assert.ok(u.roCasting);assert.equal(u.roCasting.aim.target,target.id);assert.equal(u.roIceMotion,undefined);for(let i=0;i<4;i++){assert.ok(g.command('p',{type:'bkMove',dx:1,dz:0}));g.tick(.05);near(u.x,start.x+(i+1)*.05*bonkStats(u).speed*RO_CAST_MOVE_MULTIPLIER);near(u.z,start.z);assert.ok(u.roCasting);}assert.ok(g.command('p',{type:'bkCancelCast'}));assert.equal(u.roCasting,undefined);assert.equal(u.bonkWeaponAt.firebolt,undefined);assert.ok(u.mana>=Math.min(mana,u.maxMana));assert.equal(g.bonk.projectiles.length,0);assert.ok(g.command('p',{type:'bkMove',dx:1,dz:0}));g.tick(.05);assert.ok(u.x>start.x);
});

test('a cast that completes keeps the original selected enemy and only then spends SP and starts its recast',()=>{
 const {g,u}=arena(),target=enemy(g,u,5,0);assert.ok(g.command('p',{type:'bkCast',key:'firebolt',x:target.x,z:target.z,target:target.id}));const duration=u.roCasting.duration;assert.ok(g.command('p',{type:'bkAim',active:true,x:u.x,z:u.z-10}));advance(g,duration+.1);const attack=g.effects.find(e=>e.type==='roAttack'&&e.skillKey==='firebolt');assert.ok(attack);assert.equal(attack.target,target.id);assert.equal(u.roCasting,undefined);assert.ok(u.bonkWeaponAt.firebolt>0);
});

test('Ragnarok UI selects directed skills, left-click confirms and right-click cancels; held WASD remains active during casting',()=>{
 const sent=[],interactions=[],u={id:1,alive:true},state={options:{mode:'bonk'},players:{p:1},units:[u],bonk:{stage:'playing',weapons:[{key:'basic',kind:'projectile',ready:true,attackDelay:.8},{key:'firebolt',kind:'projectile',ready:true}]}},ui=createBonkUI({getState:()=>state,getOwner:()=> 'p',send:c=>(sent.push(c),true),getHeld:()=>new Set(['w']),view:{setInteraction:value=>interactions.push(value)}});
 ui.action('skill',1);assert.equal(sent.length,0);assert.equal(ui.aiming(),'firebolt');ui.point({point:{x:-5,z:-8},button:0,aimPressed:true});assert.deepEqual(sent.slice(0,2),[{type:'bkAim',active:true,x:-5,z:-8},{type:'bkCast',key:'firebolt',x:-5,z:-8}]);assert.equal(ui.aiming(),null);ui.point({point:{x:0,z:0},button:2});assert.equal(sent.at(-1).type,'bkCancelCast');state.bonk.casting={key:'firebolt'};ui.updateInput(1000);assert.deepEqual(sent.at(-1),{type:'bkMove',dx:0,dz:-1});delete state.bonk.casting;ui.updateInput(2000);assert.deepEqual(sent.at(-1),{type:'bkMove',dx:0,dz:-1});assert.equal(interactions.at(-1),'command');
});


test('Golpe Fulminante and other melee hotkeys attack the current reticle target immediately without opening a ground circle',()=>{
 const sent=[],interactions=[],state={options:{mode:'bonk'},players:{p:1},units:[{id:1,alive:true}],bonk:{stage:'playing',weapons:[{key:'basic',kind:'slash'},{key:'bash',kind:'slash',ready:true}]}},ui=createBonkUI({getState:()=>state,getOwner:()=> 'p',send:c=>(sent.push(c),true),view:{roAimPoint:()=>({x:3,z:5,target:2}),setInteraction:k=>interactions.push(k)}});
 ui.action('skill',1);assert.deepEqual(sent,[{type:'bkCast',key:'bash',x:3,z:5,target:2}]);assert.equal(ui.aiming(),null);assert.ok(!interactions.includes('ground'));
});

test('AUTO physical attack follows the live cursor while strafing, and leaves enemies behind alone',()=>{
 const {g,u}=arena(),gear=createRoEquipment('sword','test-sword');
 Object.assign(u,{roLineage:'dragonknight',roInventory:[gear],roEquipment:{weapon:gear.id},bonkSkillAuto:{basic:true}});
 const front=enemy(g,u,0,-1.4),back=enemy(g,u,0,1.15),hp=front.hp;
 const view={roAimPoint:({target})=>{assert.equal(target,false);return{x:u.x,z:u.z-8};}};
 const ui=createBonkUI({getState:()=>g.snapshot('p'),getOwner:()=> 'p',send:c=>g.command('p',c),getHeld:()=>new Set(['d']),view});
 ui.updateInput(1000);g.tick(.05);
 assert.ok(u.x>0,'walking right does not replace the attack heading');
 const attack=g.effects.find(e=>e.type==='roAttack'&&e.skillKey==='basic');
 assert.equal(attack?.target,front.id);
 assert.ok(Math.cos(attack.direction)<-.99);
 assert.ok(front.hp<hp);
 assert.equal(back.hp,hp);
 g.units=g.units.filter(e=>e!==front);g.effects=[];unlock(u);
 ui.updateInput(1300);g.tick(.05);
 assert.ok(!g.effects.some(e=>e.type==='roAttack'&&e.skillKey==='basic'));
 assert.equal(back.hp,hp);
});

test('the red melee target needs a living hitbox on the aim ray, in reach and unobstructed',()=>{
 const u={id:1,alive:true,x:0,z:0,collisionRadius:.38}, enemy={id:2,bonkEnemy:true,alive:true,x:0,z:1.8,collisionRadius:.37},back={...enemy,id:3,z:-1.2},weapon={key:'basic',kind:'slash',range:2.1};
 const select=(targets,aim={x:0,z:9},opts={})=>roPhysicalAimTarget(u,targets,aim,weapon,{area:1},opts.map,opts.visible)?.id;
 assert.equal(select([back,enemy]),enemy.id);
 assert.equal(select([{...enemy,z:5}]),undefined);
 assert.equal(select([{...enemy,x:1.3}]),undefined);
 assert.equal(select([{...enemy,alive:false}]),undefined);
 assert.equal(select([enemy],{x:0,z:9},{visible:()=>false}),undefined);
 assert.equal(select([enemy],{x:0,z:9},{map:{obstacles:[{x:0,z:1,w:1,d:.6,h:2}]}}),undefined);
});

test('aim ray broad phase preserves contact against every scaled, rotated body outline',()=>{
 const origin={x:-.6,z:1.3},range=3;
 for(const key of Object.keys(RO_MONSTER_BODY_HULLS)){
  for(const [i,yaw] of [.7,1.4,2.1,5.6].entries()){
   const unit={x:1.1,z:0,bonkEnemy:true,ragnarokVisual:key,facing:yaw,size:.55+i*.65};
   const hull=unitBodyHull(unit);
   for(let step=0;step<28;step++){
    const angle=step*Math.PI/14,dx=Math.sin(angle),dz=Math.cos(angle);
    let first=0,last=range;
    for(let v=0;v<hull.length;v++){
     const a=hull[v],b=hull[(v+1)%hull.length],ex=b.x-a.x,ez=b.z-a.z;
     const offset=ex*(origin.z-a.z)-ez*(origin.x-a.x),slope=ex*dz-ez*dx;
     if(Math.abs(slope)<1e-10){if(offset<0)last=-1;continue;}
     const t=-offset/slope;
     if(slope>0)first=Math.max(first,t);else last=Math.min(last,t);
    }
    const actual=unitBodyRayContact(unit,origin,dx,dz,range);
    if(first>last)assert.equal(actual,null,key);
    else near(actual,first);
   }
  }
 }
});

test('WASD keeps the last authoritative aim when the pointer stops sending updates',()=>{
 for(const release of [true,false]){
  const {g,u}=arena();
  assert.ok(g.command('p',{type:'bkAim',active:true,tracking:true,x:u.x,z:u.z-8}));
  g.tick(.05);
  near(Math.cos(u.facing),-1);
  if(release)assert.ok(g.command('p',{type:'bkAim',active:false}));
  for(let i=0;i<14;i++)g.tick(.05);
  const startX=u.x;
  assert.ok(g.command('p',{type:'bkMove',dx:1,dz:0}));
  g.tick(.05);
  assert.ok(u.x>startX);
  near(Math.cos(u.facing),-1);
 }
});

test('a captured click sends the aim ray for the basic and the ground pointer for traps',()=>{
 for(const groundSkill of [false,true]){
  const sent=[],hero={id:1,alive:true},weapons=[{key:'basic',kind:'slash',ready:true},{key:'trap',kind:'zone',ready:true}];
  const state={options:{mode:'bonk'},players:{p:1},units:[hero],bonk:{stage:'playing',weapons}};
  const ui=createBonkUI({getState:()=>state,getOwner:()=> 'p',send:c=>(sent.push(c),true),getHeld:()=>new Set(),view:{}});
  if(groundSkill)ui.action('skill',1);
  ui.point({button:0,aimPressed:true,point:{x:2,z:3},directionalPoint:{x:9,z:10}});
  const cast=sent.find(c=>c.type==='bkCast');
  assert.deepEqual(cast,groundSkill?{type:'bkCast',key:'trap',x:2,z:3}:{type:'bkCast',key:'basic',x:9,z:10});
 }
});

test('all lineages face and attack along the supplied aim through WASD, independently of the ground point',()=>{
 for(const [lineage,definition] of Object.entries(RO_LINEAGES)){
  for(const auto of [false,true]){
   const {g,u}=arena();
   Object.assign(u,{roLineage:lineage,x:111,z:0,bonkSkillAuto:{basic:auto}});
   const front=enemy(g,u,0,definition.attack.kind==='projectile'?-5:-.9);
   const behind=enemy(g,u,0,definition.attack.kind==='projectile'?8:.9);
   const aim={x:113,z:0,yaw:Math.PI};
   assert.ok(g.command('p',{type:'bkAim',active:true,tracking:true,...aim}),lineage);
   assert.ok(g.command('p',{type:'bkMove',dx:-1,dz:0}));
   if(!auto)assert.ok(g.command('p',{type:'bkCast',key:'basic',...aim}),lineage);
   g.tick(.05);
   const attack=g.effects.find(e=>e.type==='roAttack'&&e.skillKey==='basic');
   assert.ok(attack,lineage);
   near(Math.cos(u.facing),-1);
   near(Math.cos(attack.direction),-1);
   assert.ok(u.x<111,lineage);
   assert.equal(behind.hp,1e8,lineage);
   if(definition.attack.kind==='projectile'){
    near(g.bonk.projectiles[0].dx,0);
    near(g.bonk.projectiles[0].dz,-1);
   }else assert.equal(attack.target,front.id,lineage);
  }
 }
});

test('the aim bearing is validated before the server applies it',()=>{
 const {g,u}=arena();
 for(const yaw of [NaN,Infinity,2*Math.PI,null,'0']){
  assert.equal(g.command('p',{type:'bkAim',active:true,x:u.x,z:u.z,yaw}),false);
  assert.equal(g.command('p',{type:'bkCast',key:'basic',x:u.x,z:u.z,yaw}),false);
 }
});
