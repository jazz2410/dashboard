import test from 'node:test';
import assert from 'node:assert/strict';
import { outfit } from '../src/lib/weather.js';
test('cold weather calls for insulated layers', () => {
 const advice = outfit({feels: -3, low: -6, rain: 10, wind: 12, uv: 1});
 assert.match(advice.items.join(' '), /insulated coat/i);
 assert.match(advice.items.join(' '), /gloves/i);
});
test('wet mild weather includes waterproof clothing', () => {
 const advice = outfit({feels: 15, low: 10, rain: 75, wind: 18, uv: 2});
 assert.match(advice.items.join(' '), /waterproof/i);
 assert.match(advice.items.join(' '), /light jacket/i);
});
test('hot sunny weather recommends breathable clothing and sun protection', () => {
 const advice = outfit({feels: 30, low: 25, rain: 0, wind: 5, uv: 7});
 assert.match(advice.items.join(' '), /breathable/i);
 assert.match(advice.items.join(' '), /hat/i);
});
test('cool windy weather recommends a warm windproof jacket', () => {
 const advice = outfit({feels: 8, low: 2, rain: 5, wind: 35, uv: 1});
 assert.match(advice.items.join(' '), /warm jacket/i);
 assert.match(advice.items.join(' '), /windproof/i);
});
