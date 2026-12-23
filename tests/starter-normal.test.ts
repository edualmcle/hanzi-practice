import { expect, test } from 'vitest';
import { selfCheck } from './helpers';

test('every starter character passes its own check (normal)', () => expect(selfCheck('normal')).toEqual([]), 60000);
