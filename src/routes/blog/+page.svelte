<script lang="ts">
	import { blogs } from '$lib/data/blogs';
	import { config } from '$lib/config';
	import { onMount } from 'svelte';
	import { fade, fly } from 'svelte/transition';

	let searchQuery = '';
	let selectedTag = 'All';

	$: filteredBlogs = blogs.filter((blog) => {
		const matchesSearch =
			blog.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
			blog.description.toLowerCase().includes(searchQuery.toLowerCase());
		const matchesTag = selectedTag === 'All' || blog.tags.includes(selectedTag);
		return matchesSearch && matchesTag;
	});

	const allTags = ['All', ...new Set(blogs.flatMap((b) => b.tags))];

	let mounted = false;
	onMount(() => {
		mounted = true;
	});
</script>

<svelte:head>
	<meta
		name="description"
		content="Explore the latest in gaming, technology, and AI with the blog. Deep dives, industry trends, and more."
	/>
</svelte:head>

<div class="kz-page">
	<!-- Header -->
	<div class="mx-auto mb-12 max-w-2xl text-center">
		{#if mounted}
			<h1 in:fly={{ y: -20, duration: 800 }} class="text-4xl font-bold md:text-5xl">
				Insights &amp; Innovation
			</h1>
			<p in:fly={{ y: 20, duration: 800, delay: 200 }} class="mt-4 text-lg text-base-content/60">
				Deep dives into the future of gaming, the evolution of the web, and how the web is
				redefining the entertainment landscape.
			</p>
		{/if}
	</div>

	<!-- Controls -->
	<div class="mb-10 flex flex-col items-center justify-between gap-4 md:flex-row">
		<div class="flex flex-wrap justify-center gap-2">
			{#each allTags as tag}
				<button
					on:click={() => (selectedTag = tag)}
					class="btn btn-sm {selectedTag === tag ? 'btn-primary' : 'btn-ghost'}"
				>
					{tag}
				</button>
			{/each}
		</div>
		<div class="join w-full md:w-80">
			<input
				type="text"
				bind:value={searchQuery}
				placeholder="Search articles..."
				class="input input-bordered join-item w-full"
			/>
			<button class="btn btn-primary join-item">Search</button>
		</div>
	</div>

	<!-- Grid -->
	<div class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
		{#each filteredBlogs as blog, i}
			<a
				href="/blog/{blog.slug}"
				class="card border border-base-300 bg-base-100 shadow-sm transition-shadow hover:shadow-md"
				in:fade={{ duration: 400, delay: i * 100 }}
			>
				<figure class="h-48">
					<img src={blog.image} alt={blog.title} class="h-full w-full object-cover" />
				</figure>
				<div class="card-body">
					<div class="text-xs font-semibold uppercase tracking-widest text-primary">
						{blog.date} • {blog.author}
					</div>
					<h2 class="card-title">{blog.title}</h2>
					<p class="line-clamp-3 text-base-content/70">{blog.description}</p>
					<div class="card-actions mt-2">
						{#each blog.tags as tag}
							<span class="badge badge-outline badge-sm">{tag}</span>
						{/each}
					</div>
				</div>
			</a>
		{/each}
	</div>

	{#if filteredBlogs.length === 0}
		<div class="py-24 text-center opacity-50">No articles found matching your search...</div>
	{/if}
</div>
