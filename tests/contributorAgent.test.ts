import { detectContributorAgentAction } from '../src/domain/agent/contributorAgent.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

assert(detectContributorAgentAction('Open my scanner') === 'scan', 'English scan intent');
assert(detectContributorAgentAction('打开我的购物车') === 'cart', 'Chinese cart intent');
assert(detectContributorAgentAction('Buka profil saya') === 'profile', 'Malay profile intent');
assert(detectContributorAgentAction('追踪我的回收员') === 'track', 'Chinese tracking intent');
assert(detectContributorAgentAction('Please schedule a pickup') === 'requestPickup', 'English pickup intent');
assert(detectContributorAgentAction('帮我预约上门回收') === 'requestPickup', 'Chinese pickup intent');
assert(detectContributorAgentAction('Saya mahu minta kutipan') === 'requestPickup', 'Malay pickup intent');
assert(detectContributorAgentAction('Can a plastic bottle be recycled?') === undefined, 'recycling questions must not trigger pickup');
assert(detectContributorAgentAction('What is a collector?') === undefined, 'collector questions must not trigger tracking');

console.log('contributor agent offline tests passed');
