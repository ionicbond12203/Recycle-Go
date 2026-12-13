import assert from 'node:assert/strict';
import { latestQueue, mergeMessages } from '../src/domain/collector/realtime.ts';

const first = { id: 1, sender_id: 'a', receiver_id: 'b', content: 'First', created_at: '2026-12-12T01:00:00Z' };
const second = { ...first, id: 2, content: 'Second', created_at: '2026-12-12T01:01:00Z' };
const received = mergeMessages([second], [first, second, first]);
assert.deepEqual(received, [first, second]);
assert.equal(mergeMessages(received, [{ ...second, id: '2' }]), received);

const calls: number[] = [];
let finish = () => {};
const queue = latestQueue<number>(async value => {
  calls.push(value);
  if (value === 1 || value === 4) await new Promise<void>(resolve => { finish = resolve; });
});
const pending = queue.push(1);
queue.push(2);
assert.equal(queue.push(3), pending);
assert.deepEqual(calls, [1]);
finish();
await pending;
assert.deepEqual(calls, [1, 3]);
const next = queue.push(4);
queue.push(5);
queue.clear();
finish();
await next;
assert.deepEqual(calls, [1, 3, 4]);
console.log('Chat reconciliation and serialized update tests passed');
