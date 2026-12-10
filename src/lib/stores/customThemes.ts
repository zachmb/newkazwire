import { writable, get } from 'svelte/store';
import { browser } from '$app/environment';

export interface CustomTheme {
	id: string;
	name: string;
	/** A CSS value for the `background` property (gradient or solid color). */
	background: string;
	prompt?: string;
	createdAt: number;
}

const THEMES_KEY = 'kz-custom-themes';
const ACTIVE_KEY = 'kz-active-theme';

function load<T>(key: string, fallback: T): T {
	if (!browser) return fallback;
	try {
		const v = localStorage.getItem(key);
		return v ? (JSON.parse(v) as T) : fallback;
	} catch {
		return fallback;
	}
}

export const customThemes = writable<CustomTheme[]>(load<CustomTheme[]>(THEMES_KEY, []));
export const activeThemeId = writable<string | null>(browser ? localStorage.getItem(ACTIVE_KEY) : null);

// A custom background is user/AI-authored, so strip anything that could break out of
// the CSS rule or smuggle in script/remote fetches. Allow gradients, colors, and
// https url() images only.
export function sanitizeBackground(bg: string): string {
	if (!bg) return '';
	let s = String(bg).trim().replace(/;+\s*$/, '').slice(0, 600);
	s = s.replace(/[<>{}]/g, '');
	if (/@import|expression\s*\(|javascript:/i.test(s)) return '';
	// Drop any url() that isn't an https image.
	s = s.replace(/url\(([^)]*)\)/gi, (m) => (/url\(\s*["']?https:\/\//i.test(m) ? m : ''));
	return s.trim();
}

function ensureStyleEl(): HTMLStyleElement {
	let style = document.getElementById('kz-theme-style') as HTMLStyleElement | null;
	if (!style) {
		style = document.createElement('style');
		style.id = 'kz-theme-style';
		document.head.appendChild(style);
	}
	return style;
}

/** Inject (or clear) the active theme's background and toggle the themed root class. */
export function applyBackground(bg: string | null) {
	if (!browser) return;
	const html = document.documentElement;
	const style = ensureStyleEl();
	const safe = bg ? sanitizeBackground(bg) : '';
	if (safe) {
		style.textContent = `html.kz-themed{background:${safe} !important;background-attachment:fixed;background-size:cover;background-position:center;}`;
		html.classList.add('kz-themed');
	} else {
		style.textContent = '';
		html.classList.remove('kz-themed');
	}
}

function applyActive() {
	if (!browser) return;
	const id = get(activeThemeId);
	const theme = get(customThemes).find((t) => t.id === id);
	applyBackground(theme ? theme.background : null);
}

if (browser) {
	customThemes.subscribe((v) => {
		try {
			localStorage.setItem(THEMES_KEY, JSON.stringify(v));
		} catch {
			/* ignore */
		}
		applyActive();
	});
	activeThemeId.subscribe((id) => {
		try {
			if (id) localStorage.setItem(ACTIVE_KEY, id);
			else localStorage.removeItem(ACTIVE_KEY);
		} catch {
			/* ignore */
		}
		applyActive();
	});
}

export function addTheme(t: Pick<CustomTheme, 'name' | 'background' | 'prompt'>): CustomTheme {
	const theme: CustomTheme = {
		name: t.name,
		background: t.background,
		prompt: t.prompt,
		id: 'th_' + Math.random().toString(36).slice(2, 10),
		createdAt: Date.now()
	};
	customThemes.update((list) => [theme, ...list]);
	return theme;
}

export function removeTheme(id: string) {
	customThemes.update((list) => list.filter((t) => t.id !== id));
	if (get(activeThemeId) === id) activeThemeId.set(null);
}

/** Apply a theme by id, or pass null to go back to the default (no custom background). */
export function applyTheme(id: string | null) {
	activeThemeId.set(id);
}
