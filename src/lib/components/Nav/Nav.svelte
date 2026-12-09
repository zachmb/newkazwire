<script lang="ts">
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';
	import { page } from '$app/stores';
	import { isSearchOpen, searchQuery } from '$lib/stores/search';
	import { onMount } from 'svelte';
	import Cloak from '$lib/components/Cloak.svelte';
	import { brandTileMerged } from '$lib/stores/brandTile';

	// The brand wordmark + tab title are always just the domain we're served from.
	$: host = $page.url.hostname;

	let theme = 'light';
	onMount(() => {
		theme = document.documentElement.getAttribute('data-theme') || 'light';
	});
	function toggleTheme() {
		theme = theme === 'dark' ? 'light' : 'dark';
		document.documentElement.setAttribute('data-theme', theme);
		try {
			localStorage.setItem('kz-theme', theme);
		} catch (e) {
			/* ignore */
		}
	}

	function openSearch() {
		isSearchOpen.set(true);
	}
	function submitSearch(e: Event) {
		e.preventDefault();
		isSearchOpen.set(true);
	}

	// Create lives as its own prominent CTA button (below); Community is the AI gallery.
	const links = [
		{ href: '/', label: 'Games', icon: 'mdi:gamepad-variant' },
		{ href: '/feed', label: 'Feed', icon: 'mdi:cards-variant' },
		{ href: '/rooms', label: 'Rooms', icon: 'mdi:account-group' },
		{ href: '/apps', label: 'Apps', icon: 'ri:apps-2-fill' },
		{ href: '/ai/gallery', label: 'Community', icon: 'mdi:account-group' }
	];

	// Exact match for '/' and '/ai' (so /ai/gallery highlights Community, not Create);
	// prefix match (href + '/') for everything else. Takes pathname as an arg so the
	// template expression re-evaluates reactively on client-side navigation.
	const isActive = (href: string, pathname: string) => {
		if (href === '/' || href === '/ai') return pathname === href;
		return pathname === href || pathname.startsWith(href + '/');
	};
</script>

<header class="sticky top-0 z-50 border-b border-base-300 bg-base-200">
	<nav class="navbar mx-auto max-w-[1800px] gap-2 px-3 sm:px-5">
		<div class="navbar-start w-auto flex-none gap-1">
			<!-- Mobile dropdown menu -->
			<div class="dropdown lg:hidden">
				<div tabindex="0" role="button" class="btn btn-ghost btn-circle" aria-label="Menu">
					<Icon icon="mdi:menu" class="text-2xl" />
				</div>
				<ul class="menu dropdown-content menu-sm z-[60] mt-3 w-56 rounded-box bg-base-100 p-2 shadow">
					{#each links as l}
						<li>
							<a href={l.href} class={isActive(l.href, $page.url.pathname) ? 'active' : ''}>
								<Icon icon={l.icon} class="text-lg" />
								<Cloak text={l.label} />
							</a>
						</li>
					{/each}
				</ul>
			</div>

			{#if !$brandTileMerged}
				<a href="/" class="btn btn-ghost gap-2 px-2" aria-label="Home">
					<img src="/logo.png" alt="" class="h-8 w-8 rounded-lg object-contain" />
					<!-- Wordmark is ALWAYS the current domain (works on every mirror), cloaked
					     so the brand string isn't machine-readable/copyable. -->
					<span class="hidden text-xl font-black leading-none tracking-tight sm:block">
						<Cloak text={host} />
					</span>
				</a>
			{:else}
				<!-- A page's left-rail brand tile is the site title right now. Keep just the
				     logo as the home click target to avoid duplicating the wordmark. -->
				<a href="/" class="btn btn-ghost btn-square" aria-label="Home">
					<img src="/logo.png" alt="" class="h-8 w-8 rounded-lg object-contain" />
				</a>
			{/if}
		</div>

		<!-- Search -->
		{#if config.features.searchBar}
			<form on:submit={submitSearch} class="flex flex-1 justify-center px-2">
				<label class="input input-bordered mx-auto flex w-full max-w-xl items-center gap-2">
					<Icon icon="mdi:magnify" class="text-xl opacity-60" />
					<input
						type="text"
						placeholder="Search games…"
						bind:value={$searchQuery}
						on:focus={openSearch}
						on:input={openSearch}
						class="grow bg-transparent"
						aria-label="Search games"
					/>
					<span class="hidden min-w-fit gap-1 2xl:flex">
						<kbd class="kbd kbd-sm">ctrl</kbd><kbd class="kbd kbd-sm">k</kbd>
					</span>
				</label>
			</form>
		{/if}

		<div class="navbar-end w-auto flex-none gap-1">
			<!-- Desktop links -->
			<ul class="menu menu-horizontal hidden gap-1 lg:flex lg:flex-row lg:flex-nowrap lg:items-center">
				{#each links as l}
					<li>
						<a
							href={l.href}
							title={l.label}
							class={isActive(l.href, $page.url.pathname) ? 'active' : ''}
						>
							<Icon icon={l.icon} class="text-lg" />
							<!-- Labels only at 2xl+. Below that the row is tight and would overflow
							     the search box, so the desktop links stay icon-only. -->
							<span class="hidden 2xl:inline"><Cloak text={l.label} /></span>
						</a>
					</li>
				{/each}
			</ul>

			<!-- Create CTA (always visible, prominent): make your own game with AI -->
			<a href="/ai" class="btn btn-secondary btn-sm sm:btn-md" title="Make your own game with AI">
				<Icon icon="mdi:sparkles" class="text-lg" />
				<span class="hidden sm:inline"><Cloak text="Create" /></span>
			</a>

			<!-- Private-browser CTA (always visible, prominent) -->
			<a href="/study" class="btn btn-primary btn-sm sm:btn-md" title="Open the private browser">
				<Icon icon="mdi:shield-lock" class="text-lg" />
				<span class="hidden sm:inline"><Cloak text="Study" /></span>
			</a>

			<!-- Discord CTA (always visible), to the right of the Study CTA -->
			{#if config.social.discord}
				<a
					href={config.social.discord}
					target="_blank"
					rel="noopener"
					class="btn btn-ghost btn-circle hidden 2xl:inline-flex"
					aria-label="Join our Discord"
					title="Join our Discord community"
				>
					<Icon icon="ic:baseline-discord" class="text-2xl" />
				</a>
			{/if}

			<!-- Theme toggle (light/dark) -->
			<button
				on:click={toggleTheme}
				class="btn btn-ghost btn-circle hidden sm:inline-flex"
				aria-label="Toggle dark mode"
				title="Toggle dark mode"
			>
				<Icon icon={theme === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'} class="text-xl" />
			</button>

			<!-- Account -->
			<a href="/account" class="btn btn-ghost btn-circle" aria-label="Account" title="Account">
				<Icon icon="ri:account-circle-fill" class="text-2xl" />
			</a>
		</div>
	</nav>
</header>

