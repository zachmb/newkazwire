<script lang="ts">
	import { page } from '$app/stores';
	import type { PageData } from './$types';

	export let data: PageData;

	import { getCDNImageUrl } from '$lib/utils/cdn';
	import DefaultBox from '$lib/components/Box/DefaultBox.svelte';
</script>

<svelte:head>
	<meta name="description" content="Browse for free now on {$page.url.hostname}!" />
	<meta property="og:description" content="Browse for free now on {$page.url.hostname}!" />
</svelte:head>

<div class="kz-wide py-8">
	<h1 class="mb-6 text-3xl font-bold">
		Apps
		<span class="text-lg font-semibold opacity-50">({data.apps.length})</span>
	</h1>

	{#if data.apps.length === 0}
		<div class="flex flex-col items-center justify-center gap-1 py-20 text-center">
			<h2 class="text-2xl font-bold">No apps found</h2>
			<p class="opacity-60">Check back soon — we add more all the time.</p>
		</div>
	{:else}
		<!-- fill the row with apps without excess space using flex wrap -->
		<grid class="flex flex-wrap justify-center gap-4">
			{#each data.apps as app}
				<DefaultBox
					name={app.title}
					developer={app.description || ''}
					id={'appPage-' + app.id}
					image={app.image.startsWith('http') || app.image.startsWith('/') ? app.image : getCDNImageUrl(app.image, 'app')}
					link={app.internal ? app.href : '/apps/' + app.id}
				/>
			{/each}
		</grid>
	{/if}
</div>
