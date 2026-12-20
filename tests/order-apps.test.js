import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderAppsFor, listText } from '../src/lib/order-apps.js';

test('only apps with a store link are listed, DoorDash first', () => {
  const links = { doordash: 'https://dd.example', ubereats: '', grubhub: 'https://gh.example' };
  assert.deepEqual(orderAppsFor(links).map((a) => a.name), ['DoorDash', 'Grubhub']);
});

test('app names read as a sentence', () => {
  assert.equal(listText(['DoorDash']), 'DoorDash');
  assert.equal(listText(['DoorDash', 'Uber Eats']), 'DoorDash and Uber Eats');
  assert.equal(listText(['DoorDash', 'Uber Eats', 'Grubhub'], 'or'), 'DoorDash, Uber Eats or Grubhub');
});
