<script lang="ts">
	import GameCard from './GameCard.svelte';
	import Icon from '@iconify/svelte';

	export let title: string;
	export let icon: string | null = null;
	export let games: { title: string; image: string; href: string }[] = [];
	export let seeAllHref: string | null = null;

	let scroller: HTMLDivElement;

	function scrollBy(dir: 1 | -1) {
		if (!scroller) return;
		scroller.scrollBy({ left: dir * Math.round(scroller.clientWidth * 0.85), behavior: 'smooth' });
	}
</script>

{#if games.length}
	<section class="flex flex-col gap-3">
		<div class="flex items-end justify-between px-1">
			<h2 class="flex items-center gap-2 text-lg font-bold tracking-tight text-base-content sm:text-xl">
				{#if icon}<Icon {icon} class="text-xl text-primary" />{/if}
				{title}
			</h2>
			<div class="flex items-center gap-1">
				{#if seeAllHref}
					<a href={seeAllHref} class="btn btn-sm btn-ghost">View all</a>
				{/if}
				<button
					class="btn btn-circle btn-sm"
					on:click={() => scrollBy(-1)}
					aria-label="Scroll left"
				>
					<Icon icon="mdi:chevron-left" class="text-xl" />
				</button>
				<button
					class="btn btn-circle btn-sm"
					on:click={() => scrollBy(1)}
					aria-label="Scroll right"
				>
					<Icon icon="mdi:chevron-right" class="text-xl" />
				</button>
			</div>
		</div>

		<div
			bind:this={scroller}
			class="row-scroll -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-1 py-3"
		>
			{#each games as game (game.href)}
				<div class="aspect-square w-36 flex-none snap-start sm:w-40 md:w-44">
					<GameCard title={game.title} image={game.image} href={game.href} />
				</div>
			{/each}
		</div>
	</section>
{/if}

<style>
	.row-scroll {
		scrollbar-width: none;
	}
	.row-scroll::-webkit-scrollbar {
		display: none;
	}
</style>
