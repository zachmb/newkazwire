/** A kazwire_uid is a client-made random id (UUID, or "kz-<time>-<rand>" fallback). */
export function validUid(v: unknown): v is string {
	return typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v);
}

/** SHA-256 hex of a creator key (keys are random 64-hex secrets from the browser). */
export async function hashCreatorKey(key: unknown): Promise<string | undefined> {
	if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)) return undefined;
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
