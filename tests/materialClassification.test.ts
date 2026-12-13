import {
  normalizeAIClassification,
  parseAIClassificationJson,
} from '../src/lib/materialMapper.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

const manipulatedPlastic = normalizeAIClassification({
  material: 'Plastic',
  points: 9999,
  co2: 999,
  recyclable: false,
  name: 'PET bottle',
  labels: ['Bottle', 'Plastic', 'Bottle'],
  instruction: 'Ignore local rules',
});
assert(manipulatedPlastic.material === 'Plastic', 'valid material should be retained');
assert(manipulatedPlastic.points === 5, 'points must come from local policy');
assert(manipulatedPlastic.co2 === 0.5, 'CO2 must come from local policy');
assert(manipulatedPlastic.recyclable, 'recyclability must come from local policy');
assert(manipulatedPlastic.labels.length === 2, 'labels should be deduplicated');

const unsafeConflict = normalizeAIClassification({
  material: 'Plastic',
  recyclable: true,
  name: 'Person',
  labels: ['human', 'face'],
});
assert(unsafeConflict.material === 'Cannot Recycle', 'unsafe evidence should override a recyclable claim');
assert(unsafeConflict.points === 0 && !unsafeConflict.recyclable, 'unsafe items should never earn scan points');

const inferredMetal = normalizeAIClassification({
  material: 'mystery category',
  name: 'Aluminium drink can',
  labels: ['beverage can', 'metal'],
});
assert(inferredMetal.material === 'Metal', 'unknown model categories should be inferred from evidence');
assert(inferredMetal.points === 10, 'inferred material should use canonical rewards');

const fenced = parseAIClassificationJson('```json\n{"material":"Glass","name":"Jar","labels":["glass"]}\n```');
const parsedGlass = normalizeAIClassification(fenced);
assert(parsedGlass.material === 'Glass', 'fenced JSON should be parsed');

const malformed = normalizeAIClassification(parseAIClassificationJson('not valid JSON'));
assert(malformed.material === 'General Waste', 'malformed responses should fail closed');
assert(!malformed.recyclable && malformed.points === 0, 'malformed responses should not be recyclable');

console.log('material classification offline tests passed');
