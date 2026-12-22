import { describe, expect, it } from 'vitest';

import { hasDuplicates, weightsFrom } from './control.helpers.js';

describe('weightsFrom', () => {
    it('scales shares so they add up to one', () => {
        expect(weightsFrom([3, 1], 2)).toEqual([0.75, 0.25]);
    });

    it('refuses a share for a window that is not there', () => {
        expect(weightsFrom([1, 1, 1], 2)).toBeNull();
    });

    it('refuses shares that would leave a window unusable', () => {
        expect(weightsFrom([99, 1], 2)).toBeNull();
        expect(weightsFrom([1, 0], 2)).toBeNull();
        expect(weightsFrom([1, Number.NaN], 2)).toBeNull();
    });
});

describe('hasDuplicates', () => {
    it('notices the same window twice', () => {
        expect(hasDuplicates([4, 7, 4])).toBe(true);
        expect(hasDuplicates([4, 7])).toBe(false);
    });
});
