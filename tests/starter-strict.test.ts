import { expect, test } from 'vitest';
import { selfCheck } from './helpers';

test('every starter character passes its own check (strict)', () => expect(selfCheck('strict')).toEqual([]), 60000);
