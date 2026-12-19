import assert from 'node:assert/strict';
import {
  WIDTH,LIMIT,index,blank,addPath,starterWorld,challengeWorld,raceWorld,templateWorld,
  plan,pack,unpack,shareCode,readShare
} from '../js/domino/world-model.js';

for(let level=1;level<=100;level++){
  const world=challengeWorld(level);
  assert.equal(world.budget,world.hints.size,'Level '+level+' has a consistent budget');
  for(const [id,tile] of world.hints)world.tiles.set(id,tile);
  assert(world.goals.every(id=>plan(world,world.starts).times.has(id)),'Level '+level+' is solvable');
}

for(const world of [starterWorld(),...['wave','spiral','big'].map(templateWorld)]){
  assert.equal(plan(world,world.starts).times.size,world.tiles.size,world.name+' can topple every tile');
  const copy=await readShare(await shareCode(world));
  assert.deepEqual(pack(copy),pack(world),'Share round trips '+world.name);
}
assert.equal(templateWorld('big').tiles.size,LIMIT);

const branch=blank();
addPath(branch,[[4,6],[4,5],[4,4]]);
addPath(branch,[[3,4],[2,4]]);
addPath(branch,[[5,4],[6,4]]);
branch.tiles.get(index(4,4)).type='split';
branch.tiles.get(index(4,4)).dir=0;
assert.equal(plan(branch,[index(4,6)]).times.size,7,'A split tile triggers both branches');

const chain=blank();
for(const [x,gear] of [[3,'ball'],[6,'spring'],[11,null]]){
  chain.tiles.set(index(x,3),{dir:2,type:'normal',color:0,gear});
}
const run=plan(chain,[index(3,3)]);
assert.equal(run.times.size,3);
assert.equal(run.links.length,2,'Mechanisms can trigger another mechanism across a gap');
chain.tiles.get(index(3,3)).gear='hammer';
assert.equal(plan(chain,[index(3,3)]).times.size,1,'An oversized gap stops a short-range mechanism');
chain.tiles.get(index(3,3)).gear='portal';
assert.equal(plan(chain,[index(3,3)]).times.size,3,'The portal reaches a distant tile');

const race=raceWorld();
let result=plan(race,race.starts);
assert(!result.times.has(race.goals[0]),'The player must repair the red route');
assert(result.times.has(race.goals[1]));
for(const [id,tile] of race.hints)race.tiles.set(id,tile);
result=plan(race,race.starts);
assert(result.times.get(race.goals[0])<result.times.get(race.goals[1]),'The repaired red route can win');

const bad=unpack({v:1,tiles:[[-1,0,0,0,-1],[WIDTH*WIDTH,0,0,0,-1],[0,0,0,0,-1]],land:[]});
assert.equal(bad.tiles.size,1,'Invalid shared coordinates are ignored');
console.log('Domino World: 100 solvable levels, 1000 dominoes, branching, mechanisms, race, share and validation passed.');
