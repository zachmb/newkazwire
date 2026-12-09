<script lang="ts">
	import { config } from '$lib/config';
	import { blogs } from '$lib/data/blogs';
	import { onMount } from 'svelte';
	import { fly, fade } from 'svelte/transition';

	export let data;
	const { blog } = data;

	// Related blogs: Filter out current, take 3 random or next
	const relatedBlogs = blogs.filter((b) => b.slug !== blog.slug).slice(0, 3);

	let progress = 0;
	onMount(() => {
		const handleScroll = () => {
			const h = document.documentElement,
				b = document.body,
				st = 'scrollTop',
				sh = 'scrollHeight';
			progress = ((h[st] || b[st]) / ((h[sh] || b[sh]) - h.clientHeight)) * 100;
		};
		window.addEventListener('scroll', handleScroll);
		return () => window.removeEventListener('scroll', handleScroll);
	});
</script>

<svelte:head>
	<meta name="description" content={blog.description} />
	<meta name="author" content={blog.author} />
</svelte:head>

<!-- Reading Progress Bar -->
<div class="fixed left-0 top-0 z-50 h-1 w-full bg-base-300">
	<div class="h-full bg-primary transition-all duration-150" style="width: {progress}%"></div>
</div>

<article class="pb-24">
	<!-- Hero Section -->
	<header class="relative flex h-[60vh] w-full items-center justify-center overflow-hidden">
		<img src={blog.image} alt={blog.title} class="absolute inset-0 h-full w-full object-cover brightness-50" />
		<div class="absolute inset-0 bg-neutral/60"></div>

		<div class="relative z-10 mx-auto max-w-4xl px-4 text-center text-neutral-content">
			<div
				in:fly={{ y: 20, duration: 800 }}
				class="mb-6 flex items-center justify-center gap-4 text-sm font-semibold uppercase tracking-widest opacity-80"
			>
				<span>{blog.date}</span>
				<span class="h-2 w-2 rounded-full bg-primary"></span>
				<span>{blog.author}</span>
			</div>
			<h1 in:fly={{ y: 20, duration: 800, delay: 200 }} class="mb-8 text-4xl font-bold md:text-6xl">
				{blog.title}
			</h1>
			<div in:fade={{ duration: 1000, delay: 400 }} class="flex flex-wrap justify-center gap-2">
				{#each blog.tags as tag}
					<span class="badge badge-primary badge-lg">{tag}</span>
				{/each}
			</div>
		</div>
	</header>

	<!-- Content -->
	<div class="relative z-20 mx-auto -mt-32 max-w-4xl px-6">
		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body p-8 md:p-16">
				<div class="prose max-w-none lg:prose-lg">
					{@html blog.content}
				</div>
			</div>
		</div>
	</div>

	<!-- Author & Footer Info -->
	<div class="mx-auto mt-16 max-w-4xl border-t border-base-300 px-6 pt-16">
		<div class="flex flex-col items-center gap-8 md:flex-row">
			<div class="flex-1 text-center md:text-left">
				<h3 class="mb-2 text-2xl font-bold">About {blog.author}</h3>
				<p class="mb-4 italic text-base-content/60">
					The Editorial Team is dedicated to exploring the intersection of browser performance, game
					mechanics, and the evolving landscape of web-based entertainment.
				</p>
				<div class="flex flex-wrap justify-center gap-4 md:justify-start">
					<a href="/blog" class="btn btn-ghost btn-sm">← Back to Blog</a>
					<button class="btn btn-primary btn-sm">Share Article</button>
				</div>
			</div>
		</div>
	</div>

	<!-- Related Articles -->
	<section class="mx-auto mt-24 max-w-7xl px-6">
		<h2 class="mb-12 text-center text-3xl font-bold md:text-left">Continue Reading</h2>
		<div class="grid grid-cols-1 gap-8 md:grid-cols-3">
			{#each relatedBlogs as related}
				<a
					href="/blog/{related.slug}"
					class="card border border-base-300 bg-base-100 shadow-sm transition-shadow hover:shadow-md"
				>
					<figure class="aspect-video">
						<img src={related.image} alt={related.title} class="h-full w-full object-cover" />
					</figure>
					<div class="card-body">
						<h3 class="card-title line-clamp-2 text-xl">{related.title}</h3>
					</div>
				</a>
			{/each}
		</div>
	</section>
</article>
