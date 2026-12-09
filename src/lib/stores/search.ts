import { writable } from 'svelte/store';

export const isSearchOpen = writable(false);
export const searchQuery = writable('');

// The on-screen rectangle of the nav search bar at the moment search opened, so the
// overlay can geometrically expand OUT of it (clip-path grows from this box to full).
export type Rect = { top: number; left: number; width: number; height: number };
export const searchOrigin = writable<Rect | null>(null);
