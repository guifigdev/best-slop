import {roMvpPressure} from './ro-mvp-pressure.js';
import {roDifficulty} from './ro-difficulty.js';
import {DUNGEON_SPECIES} from './dungeon-catalog.js';
import {MONSTER_HABITATS} from './ragnarok-habitats.js';
import {RO_MONSTER_PROPERTIES} from './ro-monster-properties-data.js';
import {roBeginnerMonster} from './ro-beginner-field.js';
import {roMonsterMoveSpeed} from './ro-movement-scale.js';
// Ordinary monsters keep regional requirements. Introductory MVPs use the party level at spawn.
const STARTER_MVP_TIERS=new Map([['prontera',0],['payon-forest',1],['alberta',1]]);
export function roSurvivorEnemyBudget({key,level=1,progress=0,elapsed=0,activity='adventure',difficulty='normal',boss=false,guardian=false,elite=false,regionKey=null,sourceId=null}={}){
 const species=DUNGEON_SPECIES[key]||{},record=MONSTER_HABITATS[key],preset=roDifficulty(difficulty),speed=roMonsterMoveSpeed(sourceId||record?.sourceId,{stationary:species.speed===0,fallback:species.speed??3.5,difficultySpeed:preset.speed});
 const beginner=roBeginnerMonster(key,{regionKey,activity,boss,guardian,elite});if(beginner){return{hp:Math.round(beginner.hp*preset.hp/roDifficulty('normal').hp),armor:0,level:beginner.level,damage:beginner.damage,speedScale:preset.speed,speed,beginner:true};}
 const mvp=boss?roMvpPressure(key):{hp:1,damage:1,speed:1},clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),tower=activity==='tower',region=clamp(Number(progress)||0,0,tower?100:21),source=RO_MONSTER_PROPERTIES[record?.sourceId],threat=Math.max(tower?12+region*1.45:5+region*7,(source?.level||1)*(boss?.7:.45)),role=record?.role,roleScale=role==='heavy'?1.4:role==='swarm'?.8:role==='caster'?.95:1,body=clamp(Math.sqrt(Math.max(.25,species.hp||1))*.55+roleScale*.45,.75,1.7),regionScale=1+region*(tower?.065:.2),base=boss?(tower?4600:4300):guardian?700:elite?350:110;
 const ordinary=!boss&&!guardian;
 const budget={speed,hp:Math.round(base*(1+threat*(boss?.10:.075))*regionScale*(boss||guardian?1:body)*preset.hp*(boss?1.8:1.25)*mvp.hp*(ordinary?1.4:1)),armor:boss?12+region:guardian?6+region*.5:clamp((species.armor||0)*.5,0,8),level:Math.min(150,Math.round(threat)),damage:(boss?100:guardian?65:elite?50:34)*(1+threat*.035)*(1+region*(tower?.035:.10))*(boss?1.25:1.35)*mvp.damage*(ordinary?1.25:1)*1.15,speedScale:(1+Math.min(region,10)*.02)*preset.speed*mvp.speed*(ordinary?1.1:1)};
 const tier=boss&&activity==='adventure'?STARTER_MVP_TIERS.get(regionKey):undefined;
 if(tier===undefined)return budget;
 const playerLevel=clamp(Number(level)||1,1,150),progression=clamp((playerLevel-40)/30,0,1);
 const blend=progression*progression*(3-2*progression);
 const introductoryHp=(8000+(playerLevel-1)*220+tier*2200)*preset.hp;
 const pursuitCap=(3.85+tier*.20)*preset.speed/roDifficulty('normal').speed;
 const introductorySpeed=Math.min(speed*.90,pursuitCap);
 budget.hp=Math.min(budget.hp,Math.round(introductoryHp+(budget.hp-introductoryHp)*blend));
 budget.speed=introductorySpeed+(speed-introductorySpeed)*blend;
 budget.roMvpSight=Math.round(22+tier*2+18*blend);
 budget.roMvpSpeedLimit=(pursuitCap+.55)*(1-blend)+speed*1.55*1.15*blend;
 return budget;
}
