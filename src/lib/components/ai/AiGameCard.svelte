<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import Icon from '@iconify/svelte';
	import type { LocalAiGame } from '$lib/stores/localAiGames';

	const dispatch = createEventDispatcher<{ open: LocalAiGame; remix: LocalAiGame }>();

	/**
	 * A saved AI game from the player's local library, rendered as a proper card:
	 * cover placeholder art, title, created date, and Open + Remix actions.
	 * The card is UI-only. Open/Remix are emitted for the page to handle so the
	 * existing generate/remix flow stays the single source of truth.
	 */
	export let game: LocalAiGame;

	$: dateLabel = (() => {
		try {
			return new Date(game.createdAt).toLocaleDateString(undefined, {
				month: 'short',
				day: 'numeric',
				year: 'numeric'
			});
		} catch {
			return '';
		}
	})();
</script>

<div class="card bg-base-100 border border-base-300">
	<figure class="aspect-video bg-base-200">
		<button
			type="button"
			class="flex h-full w-full items-center justify-center"
			on:click={() => dispatch('open', game)}
			aria-label={`Open ${game.title}`}
		>
			<Icon icon="mdi:gamepad-variant" class="text-5xl text-base-content/30" />
		</button>
	</figure>

	<div class="card-body">
		<h2 class="card-title line-clamp-1" title={game.title}>{game.title}</h2>
		<p class="text-sm text-base-content/60">{dateLabel}</p>

		<div class="card-actions mt-2">
			<button
				type="button"
				class="btn btn-primary btn-sm flex-1"
				on:click={() => dispatch('open', game)}
			>
				Open
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-sm flex-1"
				on:click={() => dispatch('remix', game)}
			>
				Remix
			</button>
		</div>
	</div>
</div>
