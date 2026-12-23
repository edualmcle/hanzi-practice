import { expect, test } from 'vitest';
import { selfCheck } from './helpers';

test('every starter character passes its own check (relaxed)', () => expect(selfCheck('relaxed')).toEqual([]), 60000);
