<script lang="ts">
	// @ts-nocheck
	import { page } from '$app/stores';
	import type { PageData } from './$types';

	export let data: PageData;

	import { getCDNImageUrl } from '$lib/utils/cdn';
	import DefaultBox from '$lib/components/Box/DefaultBox.svelte';

	// Clean category view: the nav search + home category tabs drive discovery now,
	// so this page just shows the chosen set (a tag, a search, or everything) with a
	// heading. No in-page search/filter chrome.
	const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
	$: heading = data.searchParam
		? `Results for “${data.searchParam}”`
		: data.tagParam
			? cap(data.tagParam)
			: 'All games';
</script>

<svelte:head>
	<meta name="description" content="Play for free now on {$page.url.hostname}!" />
	<meta property="og:description" content="Play for free now on {$page.url.hostname}!" />
</svelte:head>

<div class="kz-wide py-8">
	<h1 class="mb-6 text-3xl font-bold">
		{heading}
		<span class="text-lg font-semibold opacity-50">({data.games.length})</span>
	</h1>

	{#if data.games.length === 0}
		<div class="flex flex-col items-center justify-center gap-1 py-20 text-center">
			<h2 class="text-2xl font-bold">No games found</h2>
			<p class="opacity-60">Try a different category or search from the bar up top.</p>
		</div>
	{:else}
		<!-- fill the row with games without excess space using flex wrap -->
		<grid class="flex flex-wrap justify-center gap-4">
			{#each data.games as game}
				<DefaultBox
					name={game.title}
					id={'gamePage-' + game.href.split('/').pop()}
					developer={''}
					image={getCDNImageUrl(game.image, 'game')}
					link={game.href}
				/>
			{/each}
		</grid>
	{/if}
</div>
