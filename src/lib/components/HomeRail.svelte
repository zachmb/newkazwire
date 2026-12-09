<script lang="ts">
	import Cloak from '$lib/components/Cloak.svelte';

	// A single horizontal rail exactly as the original kazwire.com home: a bold
	// capitalized heading with a blue "View more" accent pill, followed by a
	// horizontally-scrolling row of landscape cards (image darkened, title +
	// optional subtitle bottom-left).
	export let title: string;
	export let viewMoreHref: string | null = null;
	export let items: { title: string; subtitle?: string; image: string; href: string }[] = [];
	/** Cloak the card/heading text (keyword-scanner resistant) like the rest of the app. */
	export let cloak = false;
</script>

{#if items.length}
	<div class="max-w-[calc(100vw-2rem)]">
		<h2 class="mb-1 flex items-center text-2xl font-bold capitalize">
			{#if cloak}<Cloak text={title} />{:else}{title}{/if}
			{#if viewMoreHref}
				<a href={viewMoreHref} class="btn btn-sm btn-accent ml-2">
					View more
				</a>
			{/if}
		</h2>
		<div class="relative">
			<!-- -mx-1 px-1 + py padding gives the hover ring clearance: overflow-x-auto
			     forces overflow-y to compute to auto (CSS spec), which would otherwise
			     clip the 2px ring at the top/bottom and the scroll edges. The negative
			     margin cancels the horizontal padding so cards still align with the heading. -->
			<div class="no-scrollbar -mx-1 flex flex-row justify-start gap-x-4 overflow-x-auto scroll-smooth px-1 pb-6 pt-2">
				{#each items as item (item.href)}
					<a
						class="card w-[18rem] flex-none overflow-hidden border border-base-300 bg-base-100 shadow-sm transition-shadow hover:shadow-lg"
						href={item.href}
						title={item.title}
					>
						<figure>
							<img
								class="h-40 w-full object-cover"
								loading="lazy"
								src={item.image}
								alt={item.title}
							/>
						</figure>
						<div class="card-body gap-0.5 p-3">
							<h3 class="card-title truncate text-base leading-tight">
								{#if cloak}<Cloak text={item.title} />{:else}{item.title}{/if}
							</h3>
							{#if item.subtitle}
								<p class="line-clamp-1 text-sm opacity-70">{item.subtitle}</p>
							{/if}
						</div>
					</a>
				{/each}
			</div>
		</div>
	</div>
{/if}
