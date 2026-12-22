import { MIN_SHARE } from './control.constants.js';

// Turns shares like [2, 1] into weights that add up to 1, or null when they don't fit the group
export function weightsFrom(shares: readonly number[], count: number): number[] | null {
    const usable = shares.every(share => Number.isFinite(share) && share > 0);

    if (shares.length !== count || !usable) {
        return null;
    }

    const total = shares.reduce((sum, share) => sum + share, 0);
    const weights = shares.map(share => share / total);

    return weights.every(weight => weight >= MIN_SHARE) ? weights : null;
}

export function hasDuplicates(ids: readonly number[]): boolean {
    return new Set(ids).size !== ids.length;
}
