<script lang="ts">
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';
	import { page } from '$app/stores';
	import { isSearchOpen, searchQuery, searchOrigin } from '$lib/stores/search';
	import { onMount, tick } from 'svelte';
	import Cloak from '$lib/components/Cloak.svelte';
	import { brandTileMerged } from '$lib/stores/brandTile';
	import { siteName } from '$lib/utils/siteName';

	// The brand wordmark + tab title are always just the domain we're served from.
	$: host = siteName($page.url.hostname);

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

	// The nav search bar element — its on-screen rect is the origin the overlay
	// geometrically expands out of.
	let searchBarEl: HTMLElement;
	function captureOrigin() {
		if (!searchBarEl) return;
		const r = searchBarEl.getBoundingClientRect();
		searchOrigin.set({ top: r.top, left: r.left, width: r.width, height: r.height });
	}
	// Mobile hamburger menu — fully controlled so a second tap closes it (daisyUI's
	// focus-based dropdown stays open on re-tap because the button is still focused).
	let menuOpen = false;
	function toggleMenu(e: MouseEvent) {
		menuOpen = !menuOpen;
		// Drop focus on close so daisyUI's focus-within CSS can't re-open it.
		if (!menuOpen) (e.currentTarget as HTMLElement)?.blur();
	}

	function openSearch() {
		captureOrigin();
		isSearchOpen.set(true);
	}
	function submitSearch(e: Event) {
		e.preventDefault();
		captureOrigin();
		isSearchOpen.set(true);
	}

	// Create lives as its own prominent CTA button (below); Community is the AI gallery.
	const links = [
		{ href: '/', label: 'Games', icon: 'mdi:gamepad-variant' },
		{ href: '/feed', label: 'Feed', icon: 'mdi:cards-variant' },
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

	// Sliding orange selector behind the active nav link — same treatment as the home
	// category-tab picker. Measures the active link and an absolute indicator glides to
	// it (CSS transition) whenever the route changes.
	let navEls: HTMLAnchorElement[] = [];
	let navInd = { left: 0, width: 0, ready: false };
	function updateNavInd() {
		const i = links.findIndex((l) => isActive(l.href, $page.url.pathname));
		const el = i >= 0 ? navEls[i] : null;
		if (el) navInd = { left: el.offsetLeft, width: el.offsetWidth, ready: true };
		else navInd = { ...navInd, ready: false }; // not on a nav page -> hide the pill
	}
	$: $page.url.pathname, tick().then(updateNavInd);
	onMount(() => {
		updateNavInd();
		const onResize = () => updateNavInd();
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	});
</script>

<!-- Any tap outside the hamburger button closes the mobile menu (the button itself
     stops propagation so its toggle still works). -->
<svelte:window on:click={() => (menuOpen = false)} />

<header class="sticky top-0 z-50 border-b border-base-300 bg-base-200">
	<nav class="navbar mx-auto max-w-[1800px] gap-2 px-3 sm:px-5">
		<div class="navbar-start w-auto flex-none gap-1">
			<!-- Mobile dropdown menu (controlled: re-tap closes) -->
			<div class="dropdown lg:hidden" class:dropdown-open={menuOpen}>
				<button
					type="button"
					class="btn btn-ghost btn-circle"
					aria-label="Menu"
					aria-expanded={menuOpen}
					on:click|stopPropagation={toggleMenu}
				>
					<Icon icon={menuOpen ? 'mdi:close' : 'mdi:menu'} class="text-2xl" />
				</button>
				{#if menuOpen}
				<ul
					class="menu dropdown-content menu-sm z-[60] mt-3 w-56 rounded-box bg-base-100 p-2 shadow"
					on:click={() => (menuOpen = false)}
				>
					{#each links as l}
						<li>
							<a href={l.href} class={isActive(l.href, $page.url.pathname) ? 'active' : ''}>
								<Icon icon={l.icon} class="text-lg" />
								<Cloak text={l.label} />
							</a>
						</li>
					{/each}
					<div class="divider my-1"></div>
					<li>
						<a href="/account" class={isActive('/account', $page.url.pathname) ? 'active' : ''}>
							<Icon icon="mdi:account-circle" class="text-lg" />
							<Cloak text="Account" />
						</a>
					</li>
					<li>
						<a href="/settings" class={isActive('/settings', $page.url.pathname) ? 'active' : ''}>
							<Icon icon="mdi:cog" class="text-lg" />
							<Cloak text="Settings" />
						</a>
					</li>
				</ul>
				{/if}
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
				<label bind:this={searchBarEl} class="input input-bordered mx-auto flex w-full max-w-xl items-center gap-2">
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
			<!-- Desktop links: relative row with an orange selector that slides to the
			     active page (same animation as the home category tabs). -->
			<div class="relative hidden items-center gap-1 lg:flex">
				<div
					class="pointer-events-none absolute bottom-1 top-1 rounded-btn bg-primary transition-all duration-300 ease-out {navInd.ready ? 'opacity-100' : 'opacity-0'}"
					style="left: {navInd.left}px; width: {navInd.width}px;"
				></div>
				{#each links as l, i}
					<a
						href={l.href}
						data-tip={l.label}
						bind:this={navEls[i]}
						class="tooltip tooltip-secondary tooltip-bottom relative z-10 flex items-center gap-2 rounded-btn px-3 py-2 text-sm font-semibold transition-colors {isActive(l.href, $page.url.pathname) ? 'text-primary-content' : 'opacity-70 hover:opacity-100'}"
					>
						<Icon icon={l.icon} class="text-lg" />
						<!-- Labels only at 2xl+. Below that the row is tight and would overflow
						     the search box, so the desktop links stay icon-only. -->
						<span class="hidden 2xl:inline"><Cloak text={l.label} /></span>
					</a>
				{/each}
			</div>

			<!-- Create CTA (always visible, prominent): make your own game with AI -->
			<a href="/ai" class="tooltip tooltip-secondary tooltip-bottom btn btn-secondary btn-sm sm:btn-md" data-tip="Make a game with AI" aria-label="Create a game">
				<Icon icon="mdi:sparkles" class="text-lg" />
				<span class="hidden sm:inline"><Cloak text="Create" /></span>
			</a>

			<!-- Private-browser CTA (always visible, prominent) -->
			<a href="/study" class="tooltip tooltip-secondary tooltip-bottom btn btn-primary btn-sm sm:btn-md" data-tip="Private browser" aria-label="Private browser">
				<Icon icon="mdi:shield-lock" class="text-lg" />
				<span class="hidden sm:inline"><Cloak text="Browse" /></span>
			</a>

			<!-- Discord CTA (always visible), to the right of the Study CTA -->
			{#if config.social.discord}
				<a
					href={config.social.discord}
					target="_blank"
					rel="noopener"
					class="tooltip tooltip-secondary tooltip-bottom btn btn-ghost btn-circle hidden 2xl:inline-flex"
					aria-label="Join our Discord"
					data-tip="Discord"
				>
					<Icon icon="ic:baseline-discord" class="text-2xl" />
				</a>
			{/if}

			<!-- Theme toggle (light/dark) -->
			<button
				on:click={toggleTheme}
				class="tooltip tooltip-secondary tooltip-bottom btn btn-ghost btn-circle hidden sm:inline-flex"
				aria-label="Toggle dark mode"
				data-tip="Toggle theme"
			>
				<Icon icon={theme === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'} class="text-xl" />
			</button>

			<!-- Account -->
			<a href="/account" class="tooltip tooltip-secondary tooltip-bottom btn btn-ghost btn-circle" aria-label="Account" data-tip="Account">
				<Icon icon="ri:account-circle-fill" class="text-2xl" />
			</a>
		</div>
	</nav>
</header>

