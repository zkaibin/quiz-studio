import assert from 'node:assert/strict';
import {practice,drills} from '../js/realm-drills.js';
for(const [rank,steps] of drills.entries()){
  const drill=practice(rank);
  const coach={input:{},x:1};
  drill.contact({victim:'p1'},false);
  assert.equal(drill.complete,false);
  for(const id of steps) {
    drill.drive(coach,{x:0},.3);
    drill.contact({id,victim:id==='guard'?'p1':'p2'},id==='guard');
  }
  assert.ok(drill.complete);
}
const late=practice(0);
late.contact({id:'punch',victim:'p2'});
late.drive({input:{},x:0},{x:1},3);
late.contact({id:'kick',victim:'p2'});
assert.ok(!late.complete);

import {updateCombatCpu} from '../js/realm-combat.js';
for (const [boss,expected] of Object.entries({
  city_echo:'punch kick dash', forest_echo:'kick punch special', peak_echo:'dash kick special punch',
  gale_captain:'special dash kick punch', storm:'dash punch special dash kick',
  tide_warden:'special kick dash punch', lowTide:'dash kick special kick'
})) {
  for (const fps of [20,60]) {
    const cpu={hp:boss==='storm'?35:boss==='lowTide'?45:100,maxHp:100,input:{},x:1,alive:true,stamina:100,cooldown:{}};
    const moves=[];
    let warned=false;
    for (let i=0;i<fps*12;i++) {
      const cue=updateCombatCpu(cpu,{x:0},boss==='storm'?'gale_captain':boss==='lowTide'?'tide_warden':boss,1/fps);
      if (cue.includes('Guard!')) warned=true;
      const attack=['punch','kick','dash','special'].find(k=>cpu.input[k]);
      if (attack) {
        assert.ok(warned);
        warned=false;
        moves.push(attack);
        if(moves.length===expected.split(' ').length) break;
      }
    }
    assert.equal(moves.join(' '),expected);
  }
}

import {unlock,learned,points,powerTick,damageFactor} from '../js/realm-growth.js';
const save={xp:50,flags:{}};
assert.ok(!unlock(save,'sun'));
assert.ok(unlock(save,'strike') && unlock(save,'sun'));
assert.equal(points(save),0);
assert.ok(!unlock(save,'shield'));
const fighter={skills:learned(save),input:{dawn:true}};
powerTick(fighter,.01);
assert.ok(damageFactor(fighter,'kick')>1.49);
powerTick(fighter,7);
assert.equal(damageFactor(fighter,'kick'),1.15);

import {trade,equipped,applyGear,coins} from '../js/realm-shop.js';
const shopper={xp:75,flags:{},inventory:[]};
assert.ok(trade(shopper,'sash'));
assert.ok(!trade(shopper,'seal'));
assert.ok(trade(shopper,'cord'));
assert.deepEqual(equipped(shopper),['cord']);
assert.ok(trade(shopper,'sash'));
assert.equal(coins(shopper),1);
const hero={maxHp:100};
applyGear(hero,equipped(shopper));
assert.equal(hero.hp,112);
assert.equal(shopper.inventory.length,2);

const dawn={skills:[],input:{dawn:true}};
powerTick(dawn,.01);
assert.equal(dawn.sunTime,4);
assert.equal(damageFactor(dawn,'special'),1.15);
powerTick(dawn,19);
assert.equal(dawn.sunTime,0,'Holding Dawn cannot keep renewing it');

import {resolveRealmCombat} from '../js/realm-combat.js';
for(const fps of [20,60]) {
  for(const [y,guarding,loss] of [[0,false,22],[0,true,6.16],[3,false,0]]) {
    const a={x:-4,y:0,facing:1,alive:true,attackId:'special'};
    const b={x:4,y,vx:0,vy:0,guarding,alive:true,hp:100,model:{setAnim(){}}};
    for(let i=1;i<.55*fps;i++) {
      a.attackTimer=.55-i/fps;
      resolveRealmCombat(a,b,null,1/fps);
    }
    assert.ok(Math.abs(100-b.hp-loss)<.001);
  }
}

import {salvage,craft} from '../js/realm-craft.js';
const tailor={flags:{},inventory:[]};
assert.equal(craft(tailor,'sunset'),false);
salvage(tailor,false);
salvage(tailor,true);
assert.ok(craft(tailor,'sunset'));
assert.deepEqual(equipped(tailor),['sunset']);
assert.ok(craft(tailor,'sunset'));
assert.deepEqual(tailor.flags.supplies,{cloth:0,brass:1});
assert.deepEqual(equipped(tailor),[]);

import {claim,collected} from '../js/realm-awards.js';
const veteran={completedMissions:['plaza_briefing'],inventory:[],flags:{},xp:25};
assert.equal(claim(veteran,'fleet'),false);
assert.ok(claim(veteran,'guide'));
assert.equal(claim(veteran,'guide'),false);
assert.equal(collected(veteran),1);
assert.equal(coins(veteran),8);

const paths={xp:300,flags:{skills:['strike','sun','shield','counter']}};
assert.equal(points(paths),8);
assert.ok(!unlock(paths,'flare') && !unlock(paths,'wind'));
for(const id of ['focus','pulse','flare','glide','talon','wind','anchor','solstice']) assert.ok(unlock(paths,id));
assert.equal(points(paths),0);
const master={skills:learned(paths),input:{dawn:true},airborne:true};
assert.equal(damageFactor(master,'kick'),1.15*1.2);
assert.equal(damageFactor(master,'special'),1.15);
powerTick(master,.01);
assert.equal(master.sunCooldown,14);
assert.deepEqual(learned({flags:{skills:['pulse','flare']}}),[]);
