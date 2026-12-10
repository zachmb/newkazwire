<script lang="ts">
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import Icon from '@iconify/svelte';
	import Cloak from '$lib/components/Cloak.svelte';

	let query = '';
	let iframe: HTMLIFrameElement;
	let loading = false;
	let browsing = false;
	let error = '';

	// Transport engine: 'curl' (libcurl.js, default — best for YouTube & most sites) or
	// 'epoxy' (cloud-gaming mode — the transport GeForce NOW ran on). Persisted so it
	// survives reloads; changing it tears down and re-inits the proxy with the new one.
	let transportMode: 'curl' | 'epoxy' = 'curl';
	if (browser) {
		const saved = localStorage.getItem('kz-proxy-transport');
		if (saved === 'epoxy' || saved === 'curl') transportMode = saved;
	}
	async function setTransportMode(mode: 'curl' | 'epoxy') {
		if (mode === transportMode) return;
		transportMode = mode;
		try {
			localStorage.setItem('kz-proxy-transport', mode);
		} catch {
			/* ignore */
		}
		// The transport is chosen once, before the SW registers, so switching it means a
		// full teardown: unregister workers, purge caches, drop the started-promise, and
		// reload so the next session inits on the new transport cleanly.
		try {
			const regs = await navigator.serviceWorker.getRegistrations();
			await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
		} catch {
			/* best-effort */
		}
		await purgeProxyCaches();
		started = null;
		location.reload();
	}

	// Bump on any change to the proxy asset set (uv.*/baremux/transport) so returning
	// browsers can't run a STALE cached service worker against the new config. The
	// pre-Wisp UV2 SW read `__uv$config.bare` (removed in the Wisp migration), so a
	// cached UV2 /uv.js did `new URL(undefined)` → "Could not start the private
	// browser". Versioned URLs + updateViaCache:'none' + unregistering old workers
	// force a clean, matched set. (Assets are served without Cache-Control.)
	// 2026-11-17: swapped the epoxy transport for libcurl.js (see setTransport below).
	const UV_VERSION = '2026-11-17a';
	const v = (path: string) => `${path}${path.includes('?') ? '&' : '?'}v=${UV_VERSION}`;

	function toUrl(input: string): string {
		const s = input.trim();
		if (!s) return '';
		// Looks like a domain / URL?
		const looksUrl = /^[a-z]+:\/\//i.test(s) || /^[^\s]+\.[^\s]{2,}(\/.*)?$/i.test(s);
		if (looksUrl) return /^[a-z]+:\/\//i.test(s) ? s : 'https://' + s;
		return 'https://www.google.com/search?q=' + encodeURIComponent(s);
	}

	function loadScript(src: string): Promise<void> {
		return new Promise((resolve, reject) => {
			if (document.querySelector(`script[data-kz="${src}"]`)) return resolve();
			const el = document.createElement('script');
			el.src = src;
			el.dataset.kz = src;
			el.onload = () => resolve();
			el.onerror = () => reject(new Error('failed to load ' + src));
			document.head.appendChild(el);
		});
	}

	async function loadUVConfig() {
		if ((window as any).__uv$config) return;
		await loadScript(v('/uv/uv.bundle.js'));
		await loadScript(v('/uv/uv.config.js'));
		for (let i = 0; i < 50 && !(window as any).__uv$config; i++) {
			await new Promise((r) => setTimeout(r, 100));
		}
		if (!(window as any).__uv$config) throw new Error('service config failed to load');
	}

	// The wisp websocket endpoint (cloaked). Must match static/uv/uv.config.js and
	// the edge config. Uses wss:// on https, ws:// on http.
	function wispUrl(): string {
		const proto = location.protocol === 'https:' ? 'wss' : 'ws';
		return `${proto}://${location.host}/w/`;
	}

	// Drop any proxy service worker registered before this asset version, including
	// the pre-cloak `/service/`-scoped UV2 worker and any unversioned `/uv.js` a
	// browser cached. Without this, a returning user runs stale UV2 code against the
	// new config and hits `new URL(undefined)`.
	async function cleanupStaleSW(): Promise<void> {
		try {
			const regs = await navigator.serviceWorker.getRegistrations();
			await Promise.all(
				regs.map((r) => {
					const url = r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || '';
					return url.includes(`v=${UV_VERSION}`) ? Promise.resolve(true) : r.unregister().catch(() => false);
				})
			);
		} catch {
			/* best-effort */
		}
	}

	// A stale worker also leaves a stale CACHE STORAGE behind, and that cached copy of
	// /baremux/index.mjs (or uv.*) is exactly what makes import() throw "Importing a
	// module script failed". Purge every proxy cache so the next start re-fetches a
	// matched, current asset set. Keep this separate from the versioned-SW check above
	// so a hard-reset path can call it unconditionally.
	async function purgeProxyCaches(): Promise<void> {
		try {
			if (!('caches' in window)) return;
			const keys = await caches.keys();
			await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
		} catch {
			/* best-effort */
		}
	}

	// One-time setup: pick the Wisp transport via bare-mux BEFORE the UV service
	// worker is registered, then register the SW under the cloaked scope.
	let started: Promise<void> | null = null;
	function ensureReady(): Promise<void> {
		if (started) return started;
		const run = (async () => {
			if (!('serviceWorker' in navigator)) {
				throw new Error('service workers are not supported in this browser');
			}
			await cleanupStaleSW();
			await purgeProxyCaches();
			await loadUVConfig();
			const cfg = (window as any).__uv$config;

			// bare-mux transport, selected by the user (see `transportMode`). Both talk to
			// the SAME Wisp server (/w/); they just differ in HTTP engine and option key:
			//   • libcurl.js (static/curl/index.mjs, key `websocket`) — DEFAULT. Loads
			//     YouTube/Google/Reddit fine. Epoxy's Rust hyper h2 client reset YouTube
			//     with PROTOCOL_ERROR, which is why this is the default.
			//   • epoxy (static/epoxy/index.mjs, key `wisp`) — "cloud gaming" mode. This is
			//     the transport that ran GeForce NOW before the Nov-2026 swap; some WebRTC/
			//     cloud apps init over it when they stall on libcurl. (Trades away YouTube.)
			// The specifier is held in a variable + @vite-ignore so it stays a RUNTIME URL.
			const baremuxUrl = v('/baremux/index.mjs');
			const baremux: any = await import(/* @vite-ignore */ baremuxUrl);
			const conn = new baremux.BareMuxConnection(v('/baremux/worker.js'));
			if (transportMode === 'epoxy') {
				await conn.setTransport(v('/epoxy/index.mjs'), [{ wisp: wispUrl() }]);
			} else {
				await conn.setTransport(v('/curl/index.mjs'), [{ websocket: wispUrl() }]);
			}

			// Register the UV 3.x service worker under the cloaked scope (/edu/).
			// updateViaCache:'none' makes the browser fetch the SW script AND its
			// importScripts (uv.sw.js/uv.bundle.js) bypassing the HTTP cache, so a
			// stale UV2 worker can never load against the new config.
			const reg = await navigator.serviceWorker.register(v('/uv.js'), {
				scope: cfg.prefix,
				updateViaCache: 'none'
			});
			// Wait for ACTIVATION. We can't use navigator.serviceWorker.ready because
			// this page is outside the SW scope, so `ready` never resolves here.
			if (!reg.active) {
				await new Promise<void>((resolve) => {
					const sw = reg.installing || reg.waiting;
					if (!sw) return resolve();
					const done = () => sw.state === 'activated' && resolve();
					sw.addEventListener('statechange', done);
					done();
				});
			}
			// Started clean — clear the one-shot recovery flag so a genuine failure in a
			// future session can trigger its own recovery reload.
			try {
				sessionStorage.removeItem('kz-study-recovered');
			} catch {
				/* ignore */
			}
		})();
		started = run.catch(async (e: any) => {
			started = null; // allow a retry
			// A failed module import ("Importing a module script failed") is a stale
			// service worker / cached module controlling THIS page — and an unregister
			// can't release control of an already-loaded page, so the stale worker keeps
			// serving the broken module until a reload. So: nuke every worker + purge
			// every cache, then auto-reload ONCE (session-guarded against loops). After
			// the reload no stale worker controls the page and startup succeeds — the
			// user never has to manually retry.
			try {
				const regs = await navigator.serviceWorker.getRegistrations();
				await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
			} catch {
				/* best-effort */
			}
			await purgeProxyCaches();
			let recoveredOnce = false;
			try {
				recoveredOnce = sessionStorage.getItem('kz-study-recovered') === '1';
				if (!recoveredOnce) sessionStorage.setItem('kz-study-recovered', '1');
			} catch {
				/* sessionStorage unavailable — fall through to the manual-retry message */
			}
			if (!recoveredOnce) {
				location.reload();
				return;
			}
			error = 'Could not start the private browser: ' + (e?.message || e) + ' — tap Go again to retry.';
			throw e;
		});
		return started;
	}

	async function go(e?: Event) {
		e?.preventDefault();
		error = '';
		const url = toUrl(query);
		if (!url) return;
		try {
			await ensureReady();
		} catch {
			return;
		}
		const cfg = (window as any).__uv$config;
		loading = true;
		browsing = true;
		const encoded = cfg.prefix + cfg.encodeUrl(url);
		// small delay lets a freshly-installed SW take control
		requestAnimationFrame(() => {
			if (iframe) iframe.src = encoded;
		});
	}

	function reload() {
		if (iframe && iframe.src) {
			loading = true;
			iframe.src = iframe.src;
		}
	}
	function openTab() {
		if (iframe && iframe.src) window.open(iframe.src, '_blank');
	}

	onMount(() => {
		window.scrollTo(0, 0);
		ensureReady().catch(() => {
			/* surfaced via `error` */
		});
	});

	const quickLinks = [
		{ label: 'Google', url: 'https://google.com', icon: 'mdi:google' },
		{ label: 'DuckDuckGo', url: 'https://duckduckgo.com', icon: 'simple-icons:duckduckgo' },
		{ label: 'YouTube', url: 'https://youtube.com', icon: 'mdi:youtube' },
		{ label: 'Wikipedia', url: 'https://wikipedia.org', icon: 'mdi:wikipedia' },
		{ label: 'Reddit', url: 'https://reddit.com', icon: 'mdi:reddit' },
		{ label: 'Snapchat', url: 'https://web.snapchat.com', icon: 'simple-icons:snapchat' },
		{ label: 'Discord', url: 'https://discord.com', icon: 'ic:baseline-discord' },
		{ label: 'Spotify', url: 'https://open.spotify.com', icon: 'mdi:spotify' }
	];
	function quick(url: string) {
		query = url;
		go();
	}
</script>

<svelte:head>
	<meta name="description" content="Browse the web freely and privately." />
	<script src="/uv/uv.bundle.js"></script>
	<script src="/uv/uv.config.js"></script>
</svelte:head>

<div class="flex h-[calc(100vh-4rem)] flex-col bg-base-100">
	<!-- Address bar -->
	<form on:submit={go} class="flex items-center gap-2 border-b border-base-300 bg-base-200 px-3 py-2">
		<button type="button" on:click={reload} class="btn btn-ghost btn-circle btn-sm" aria-label="Reload" title="Reload">
			<Icon icon="mdi:refresh" class="text-xl" />
		</button>
		<label class="input input-bordered flex w-full items-center gap-2">
			<Icon icon="mdi:shield-lock" class="text-xl text-primary" />
			<input
				bind:value={query}
				type="text"
				inputmode="url"
				placeholder="Search Google or enter a website"
				class="grow bg-transparent"
			/>
		</label>
		<button type="submit" class="btn btn-primary">
			<Icon icon="mdi:arrow-right" class="text-lg" /> <span class="hidden sm:inline">Go</span>
		</button>
		<button type="button" on:click={openTab} class="btn btn-ghost btn-circle btn-sm" aria-label="Open in new tab" title="Open in new tab">
			<Icon icon="mdi:open-in-new" class="text-xl" />
		</button>
	</form>

	{#if error}
		<div role="alert" class="alert alert-error rounded-none">
			<Icon icon="mdi:alert-circle" class="text-xl" />
			<span>{error}</span>
		</div>
	{/if}

	<!-- Viewport -->
	<div class="relative flex-1 bg-base-100">
		{#if !browsing}
			<div class="hero h-full">
				<div class="hero-content flex-col text-center">
					<div class="grid h-20 w-20 place-items-center rounded-box bg-primary/15 text-primary">
						<Icon icon="mdi:shield-lock" class="text-5xl" />
					</div>
					<div>
						<h1 class="text-3xl font-bold"><Cloak text="Private Browser" /></h1>
						<p class="mx-auto mt-2 max-w-md text-base-content/70">
							Browse any site right here. Search above or jump to a favorite. Traffic routes through {$page.url.hostname}'s own server.
						</p>
					</div>
					<div class="flex flex-wrap justify-center gap-2">
						{#each quickLinks as q}
							<button on:click={() => quick(q.url)} class="btn btn-sm">
								<Icon icon={q.icon} class="text-lg" /> {q.label}
							</button>
						{/each}
					</div>
					<p class="max-w-md text-xs text-base-content/50">
						Heads up: this hides the destination from your network, but the site can still see it's being accessed. Don't use it for anything sensitive.
					</p>

					<!-- Connection engine: libcurl (default, best for YouTube & most sites) vs
					     epoxy (cloud-gaming mode, for GeForce NOW and other WebRTC apps). -->
					<div class="mt-2 flex flex-col items-center gap-1">
						<span class="text-xs font-semibold text-base-content/50">Connection engine</span>
						<div role="tablist" class="tabs tabs-boxed">
							<button type="button" class="tab {transportMode === 'curl' ? 'tab-active' : ''}" on:click={() => setTransportMode('curl')}>
								Standard
							</button>
							<button type="button" class="tab {transportMode === 'epoxy' ? 'tab-active' : ''}" on:click={() => setTransportMode('epoxy')}>
								Cloud gaming
							</button>
						</div>
						<span class="max-w-xs text-center text-[11px] text-base-content/40">
							{#if transportMode === 'epoxy'}Cloud-gaming mode — use for GeForce NOW and other game-streaming sites. YouTube may not load in this mode.{:else}Works for YouTube and most sites. Switch to Cloud gaming for GeForce NOW.{/if}
						</span>
					</div>
				</div>
			</div>
		{/if}

		{#if loading}
			<div class="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2">
				<span class="loading loading-dots loading-md text-primary"></span>
			</div>
		{/if}

		<iframe
			bind:this={iframe}
			title="Browser"
			class="h-full w-full border-0 {browsing ? 'block' : 'hidden'}"
			on:load={() => (loading = false)}
		></iframe>
	</div>
</div>
