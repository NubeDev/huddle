// Long enough for a Wayland client to answer a resize before its new size counts as a user change
export const SETTLE_MICROSECONDS = 400_000;

export const SETTLE_MILLISECONDS = SETTLE_MICROSECONDS / 1000;

// How many settle periods to wait for a busy app before its size counts as its minimum
export const PLACEMENT_CHECKS = 5;

// Settings that change how existing groups look, the rest only matter when something new happens
export const LAYOUT_KEYS = ['tab-bar-height', 'split-gap', 'highlight-focused-group'];

// Long enough for the other extensions to come back after the lock screen
export const RECALL_MILLISECONDS = 300;
