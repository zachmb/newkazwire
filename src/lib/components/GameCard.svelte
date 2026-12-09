<script lang="ts">
	import { userProfile } from '$lib/stores/userProfile';
	import Icon from '@iconify/svelte';

	export let title: string;
	export let image: string;
	export let href: string;
	/** Always-visible title bar for readability (default on). */
	export let showTitle = true;

	$: gameId = href.split('/').pop() || '';
	$: isFavorite = $userProfile.favoriteGames.includes(gameId);

	function toggleFavorite(e: MouseEvent) {
		e.preventDefault();
		if (gameId) userProfile.toggleFavorite(gameId);
	}
</script>

<!-- Normal daisyUI card: full-brightness image with the title in a compact bar below. -->
<a
	{href}
	class="card h-full w-full overflow-hidden border border-base-300 bg-base-100 shadow-sm transition-shadow hover:shadow-lg"
	aria-label={title}
>
	<figure class="relative aspect-video flex-1 overflow-hidden">
		<img src={image} alt={title} loading="lazy" decoding="async" class="absolute inset-0 h-full w-full object-cover" />

		<!-- Favorite -->
		<div class="card-actions absolute right-2 top-2 justify-end">
			<button
				class="btn btn-circle btn-sm {isFavorite ? '' : 'btn-ghost'}"
				on:click={toggleFavorite}
				title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
				aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
			>
				<Icon icon={isFavorite ? 'mdi:heart' : 'mdi:heart-outline'} class="text-lg {isFavorite ? 'text-error' : ''}" />
			</button>
		</div>
	</figure>

	{#if showTitle}
		<div class="card-body min-w-0 flex-none p-2.5">
			<h2 class="card-title block min-w-0 truncate text-[13px] font-semibold leading-tight">{title}</h2>
		</div>
	{/if}
</a>
