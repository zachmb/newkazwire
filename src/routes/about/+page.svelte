<script lang="ts">
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';
	import { page } from '$app/stores';
	import Cloak from '$lib/components/Cloak.svelte';

	// Brand identity everywhere is just the current domain (cloaked).
	$: host = $page.url.hostname;

	const stats = [
		{ value: '130+', label: 'Games' },
		{ value: '100%', label: 'Free' },
		{ value: '0', label: 'Downloads' }
	];
	const values = [
		{ icon: 'mdi:flash', title: 'Blazing fast', body: 'Games stream from a global bucket and load instantly: no installs, no waiting.' },
		{ icon: 'mdi:shield-lock', title: 'Playable anywhere', body: 'A built-in private browser keeps the whole library reachable on any network.' },
		{ icon: 'mdi:sparkles', title: 'Made by the community', body: 'Anyone can build a game with AI and publish it to the library in seconds.' }
	];
</script>

<svelte:head>
	<meta name="description" content="About {$page.url.hostname}, a comprehensive gaming platform offering a variety of free browser games for players of all ages." />
</svelte:head>

<div class="kz-page">
	<!-- Hero -->
	<div class="hero rounded-box bg-neutral text-neutral-content">
		<div class="hero-content py-14 text-center">
			<div class="max-w-xl">
				<img src="/logo.png" alt="" class="mx-auto mb-5 h-20 w-20 rounded-xl object-contain" />
				<h1 class="text-4xl font-bold sm:text-5xl">About <Cloak text={host} /></h1>
				<p class="py-4 text-lg opacity-80">
					{config.branding.slogan} A comprehensive gaming platform, free to play, right in your browser.
				</p>
				<div class="stats bg-base-100 text-base-content shadow">
					{#each stats as s}
						<div class="stat place-items-center">
							<div class="stat-value text-primary">{s.value}</div>
							<div class="stat-title">{s.label}</div>
						</div>
					{/each}
				</div>
			</div>
		</div>
	</div>

	<!-- Body -->
	<article class="prose mt-10 max-w-none">
		<h2><Cloak text={host} />, a comprehensive gaming platform</h2>
		<p>
			<Cloak text={host} /> is a comprehensive gaming platform that offers a wide variety of exciting
			games for players of all ages. The site aims to provide every visitor with a fun and
			entertaining experience, whether they are looking for simple, easy-to-play games or more
			challenging and complex titles.
		</p>
		<p>
			One of the strengths of the platform is that it caters to a broad range of interests and
			preferences. Whether you enjoy fast-paced action games, brain-teasing puzzles, classic arcade
			titles, or engaging simulations, you are sure to find something that will keep you entertained
			for hours. The library is regularly updated with new games (including games created by the
			community itself with our built-in AI game creator) so there is always something fresh and
			exciting to try.
		</p>
		<p>
			The site features a clean, user-friendly interface that makes it easy to browse and navigate
			the full selection of games, and every game is free to play. There are no downloads, no
			installs, and no accounts required. Every title runs directly in your browser and loads in
			seconds. This makes the platform an accessible and convenient option for anyone who wants to
			enjoy their favorite games without any hassle.
		</p>
		<p>
			Beyond the game library, the platform includes a community feed, multiplayer rooms, public
			player profiles, and a play-money economy: everything you need to play together, not just
			alone. Overall, it is a fantastic destination for anyone looking for an entertaining and
			engaging gaming experience.
		</p>
	</article>

	<!-- About / founded -->
	<div class="card mt-10 border border-base-300 bg-base-200">
		<div class="card-body">
			<h2 class="card-title">About <Cloak text={host} /></h2>
			<p class="text-base-content/70">
				<Cloak text={host} />, founded in 2026, is a comprehensive gaming platform whose goal is to
				bring more interesting gaming experiences to more players. For more information about
				<Cloak text={host} />, you can
				<a href="/contact" class="link link-primary">contact us</a>, or read our
				<a href="/legal/privacy-policy" class="link link-primary">Privacy Policy</a>
				and
				<a href="/legal/terms-of-service" class="link link-primary">Terms of Use</a>.
			</p>
		</div>
	</div>

	<!-- Values -->
	<div class="mt-10 grid gap-5 sm:grid-cols-3">
		{#each values as v}
			<div class="card border border-base-300 bg-base-200">
				<div class="card-body">
					<div class="mb-1 grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
						<Icon icon={v.icon} class="text-2xl" />
					</div>
					<h3 class="card-title text-lg">{v.title}</h3>
					<p class="text-sm text-base-content/70">{v.body}</p>
				</div>
			</div>
		{/each}
	</div>

	<!-- CTA -->
	<div class="mt-10 flex flex-wrap justify-center gap-3">
		<a href="/" class="btn btn-primary">
			<Icon icon="mdi:play" class="text-xl" /> Start playing
		</a>
		<a href="/ai" class="btn btn-outline">
			<Icon icon="mdi:sparkles" class="text-xl text-primary" /> Make a game
		</a>
	</div>
</div>
