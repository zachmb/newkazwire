import { browser } from '$app/environment';

const KEY = 'kazwire_creator_key';

/**
 * A private per-browser secret that proves "I published this game". Unlike the
 * kazwire_uid (public: it's in profile links), this never leaves the browser except
 * when publishing or updating; the server stores only its SHA-256 hash.
 */
export function getCreatorKey(): string {
	if (!browser) return '';
	try {
		let k = localStorage.getItem(KEY);
		if (!k) {
			const bytes = new Uint8Array(32);
			crypto.getRandomValues(bytes);
			k = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
			localStorage.setItem(KEY, k);
		}
		return k;
	} catch {
		return '';
	}
}
