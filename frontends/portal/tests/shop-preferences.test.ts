import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFavorites,shopFavoritesKey} from '../src/platform/shop-preferences';

test('cosmetic favorites are bounded and isolated by account and server',()=>{
  assert.notEqual(shopFavoritesKey('https://one.test','alice'),shopFavoritesKey('https://one.test','bob'));
  assert.notEqual(shopFavoritesKey('https://one.test','alice'),shopFavoritesKey('https://two.test','alice'));
  assert.deepEqual(parseFavorites('["frame-gold","frame-gold",null,12]'),['frame-gold']);
  assert.deepEqual(parseFavorites('{broken'),[]);
  assert.deepEqual(parseFavorites('{}'),[]);
  assert.equal(parseFavorites(JSON.stringify(Array.from({length:900},(_,i)=>`item-${i}`))).length,500);
});

test('saved looks validate contents, cap storage and isolate accounts',async()=>{
  const {parseLooks,shopLooksKey}=await import('../src/platform/shop-preferences');
  assert.notEqual(shopLooksKey('https://one.test','alice'),shopLooksKey('https://one.test','bob'));
  assert.notEqual(shopLooksKey('https://one.test','alice'),shopLooksKey('https://two.test','alice'));
  const look={id:'ocean',name:'Ocean',cosmeticIds:['background-ocean','frame-tide']};
  assert.deepEqual(parseLooks(JSON.stringify([look,look,null,{id:'bad',name:'',cosmeticIds:[]} ])),[look]);
  assert.deepEqual(parseLooks('{oops'),[]);
  assert.equal(parseLooks(JSON.stringify(Array.from({length:30},(_,i)=>({...look,id:String(i)})))).length,10);
  assert.deepEqual(parseLooks(JSON.stringify([{...look,cosmeticIds:[42]}])),[]);
});
