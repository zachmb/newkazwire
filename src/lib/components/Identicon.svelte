<script lang="ts">
	// GitHub-style identicon: a deterministic, symmetric 5×5 block pattern in one of
	// 20 avatar colors, derived from a seed (the user's id or name). Every user gets a
	// stable, unique-looking pfp with no uploads — replacing the old initials/silhouette.
	export let seed: string = '';
	let className = '';
	export { className as class };

	// djb2 hash → 32-bit unsigned.
	function hash(s: string): number {
		let h = 5381;
		for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
		return h >>> 0;
	}

	// The 20-color avatar palette (bright but not neon).
	const COLORS = [
		'#ef6f6c', '#f08a4b', '#f3b63f', '#8cc152', '#37bc9b',
		'#3bafda', '#4a89dc', '#5d6ad4', '#967adc', '#d770ad',
		'#e9573f', '#da8c3e', '#c3a53c', '#5fa83e', '#2fae95',
		'#2f8fae', '#2f6aae', '#6a5fc0', '#a05fc0', '#c05f93'
	];

	$: h = hash(seed || 'anonymous');
	$: fg = COLORS[h % COLORS.length];
	// Build a 5×5 grid: compute the left 3 columns from the hash bits, mirror to the right.
	$: cells = (() => {
		const out: { x: number; y: number }[] = [];
		for (let y = 0; y < 5; y++) {
			for (let x = 0; x < 3; x++) {
				if ((h >> (y * 3 + x)) & 1) {
					out.push({ x, y });
					if (x < 2) out.push({ x: 4 - x, y });
				}
			}
		}
		return out;
	})();
</script>

<div
	class="aspect-square overflow-hidden rounded-full {className}"
	style="background-color: {fg}1f;"
	aria-hidden="true"
>
	<svg viewBox="-0.5 -0.5 6 6" class="h-full w-full">
		{#each cells as c}
			<rect x={c.x} y={c.y} width="1" height="1" fill={fg} />
		{/each}
	</svg>
</div>
