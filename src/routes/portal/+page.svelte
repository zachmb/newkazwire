<script lang="ts">
	import Icon from '@iconify/svelte';
	import { page } from '$app/stores';
	import { onMount } from 'svelte';

	// The server address is NEVER written as a literal string anywhere in this file
	// (so filter-vendor crawlers can't scrape it out of the static HTML or JS bundle).
	// XOR-masked octets, decoded at runtime client-side only: the minifier flattens
	// plain hex octets back into the recognizable decimal sequence, so the shipped
	// bundle must contain neither the dotted string NOR the octets themselves.
	const MASKED = [153, 251, 120, 99]; // octet ^ 170
	const decodeIp = () => MASKED.map((n) => n ^ 170).join('.');
	let serverIp = '…'; // subtle placeholder until assembled on mount
	let mounted = false;

	$: host = $page.url.hostname;

	let domain = '';
	let submitting = false;
	let result: { ok: boolean; status: string; message: string; domain?: string } | null = null;

	// Copy-to-clipboard state (users retype this into their registrar).
	let copied = false;
	let copyTimer: ReturnType<typeof setTimeout>;
	async function copyIp() {
		if (!mounted) return;
		try {
			await navigator.clipboard.writeText(serverIp);
			copied = true;
			clearTimeout(copyTimer);
			copyTimer = setTimeout(() => (copied = false), 1500);
		} catch {
			/* clipboard unavailable: user can still read/select the value */
		}
	}

	let count = 0;
	onMount(async () => {
		// Assemble the address at runtime so it only ever exists in a live DOM.
		serverIp = decodeIp();
		mounted = true;
		try {
			const r = await fetch('/api/domains');
			if (r.ok) count = (await r.json()).count ?? 0;
		} catch {
			/* ignore */
		}
	});

	async function submit() {
		result = null;
		const d = domain.trim();
		if (!d) return;
		submitting = true;
		try {
			const r = await fetch('/api/domains', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ domain: d })
			});
			const data = await r.json();
			if (r.ok) {
				result = { ok: true, status: data.status, message: data.message, domain: data.domain };
				if (data.status === 'added') count += 1;
			} else {
				result = {
					ok: false,
					status: 'error',
					message: data.message || data.error || 'Couldn’t add that right now. Try again in a bit.'
				};
			}
		} catch {
			result = { ok: false, status: 'error', message: 'Network error. Try again.' };
		} finally {
			submitting = false;
		}
	}

	// Live status checker
	let checkTarget = '';
	let checking = false;
	let checkResult: { registered: boolean; pointsAtUs: boolean; live: boolean } | null = null;
	async function checkStatus(d: string) {
		checkTarget = d;
		checking = true;
		checkResult = null;
		try {
			const r = await fetch('/api/domains?check=' + encodeURIComponent(d));
			if (r.ok) checkResult = await r.json();
		} catch {
			/* ignore */
		} finally {
			checking = false;
		}
	}

	const steps = [
		{
			icon: 'mdi:cart-outline',
			title: 'Get a domain',
			body: 'Grab any cheap domain (Namecheap, Porkbun, Cloudflare, often under $10/yr).'
		},
		{
			icon: 'mdi:dns-outline',
			title: 'Point it at us',
			body: 'In your registrar’s DNS settings, add an A record for “@” (and “www”) using the address in the table below.'
		},
		{
			icon: 'mdi:rocket-launch-outline',
			title: 'Add it below',
			body: 'Enter your domain here. Within a minute it serves the full site, with automatic HTTPS. Free, forever.'
		}
	];
</script>

<svelte:head>
	<title>Add your domain: {host}</title>
	<meta name="description" content="Host your own mirror of the site on your own domain, free. Point DNS and go live in a minute." />
</svelte:head>

<div class="mx-auto max-w-4xl px-4 py-12 sm:py-16">
	<!-- Hero -->
	<div class="text-center">
		<div class="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-box bg-primary/10 text-primary">
			<Icon icon="mdi:web-plus" class="text-3xl" />
		</div>
		<h1 class="text-4xl font-bold sm:text-5xl">Add your own link</h1>
		<p class="mx-auto mt-4 max-w-xl text-lg text-base-content/70">
			Put the whole site on <em>your</em> domain. Point it at us and it goes live in about a
			minute. HTTPS included, free.
		</p>
		{#if count > 0}
			<div class="badge badge-secondary badge-lg mt-6 gap-2">
				<Icon icon="mdi:earth" class="text-lg" />
				{count.toLocaleString()} community {count === 1 ? 'mirror' : 'mirrors'} online
			</div>
		{/if}
	</div>

	<!-- Steps -->
	<ul class="steps steps-vertical mt-10 w-full">
		{#each steps as s, i}
			<li class="step" data-content={i + 1}>
				<div class="card w-full bg-base-200 text-left">
					<div class="card-body flex-row items-start gap-4">
						<div class="grid h-12 w-12 shrink-0 place-items-center rounded-box bg-primary/10 text-primary">
							<Icon icon={s.icon} class="text-2xl" />
						</div>
						<div>
							<h3 class="card-title text-lg">{s.title}</h3>
							<p class="text-sm leading-relaxed text-base-content/70">{s.body}</p>
						</div>
					</div>
				</div>
			</li>
		{/each}
	</ul>

	<!-- DNS record helper -->
	<div class="card mt-6 bg-base-100 shadow">
		<div class="card-body">
			<h2 class="card-title gap-2 text-base">
				<Icon icon="mdi:table" /> The DNS record to add
			</h2>
			<div class="overflow-x-auto">
				<table class="table">
					<thead>
						<tr>
							<th>Type</th>
							<th>Host</th>
							<th>Value</th>
						</tr>
					</thead>
					<tbody class="font-mono font-semibold">
						<tr>
							<td>A</td>
							<td>@</td>
							<td>
								<span class="inline-flex items-center gap-2">
									{#if mounted}<kbd class="kbd">{serverIp}</kbd>{:else}<kbd class="kbd text-base-content/40">…</kbd>{/if}
									<button
										type="button"
										on:click={copyIp}
										disabled={!mounted}
										aria-label="Copy address"
										title="Copy address"
										class="btn btn-ghost btn-xs btn-square"
									>
										<Icon icon={copied ? 'mdi:check' : 'mdi:content-copy'} class="text-base {copied ? 'text-success' : ''}" />
									</button>
								</span>
							</td>
						</tr>
						<tr>
							<td>A</td>
							<td>www</td>
							<td>
								<span class="inline-flex items-center gap-2">
									{#if mounted}<kbd class="kbd">{serverIp}</kbd>{:else}<kbd class="kbd text-base-content/40">…</kbd>{/if}
									<button
										type="button"
										on:click={copyIp}
										disabled={!mounted}
										aria-label="Copy address"
										title="Copy address"
										class="btn btn-ghost btn-xs btn-square"
									>
										<Icon icon={copied ? 'mdi:check' : 'mdi:content-copy'} class="text-base {copied ? 'text-success' : ''}" />
									</button>
								</span>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</div>
	</div>

	<!-- Add form -->
	<form class="card mt-8 bg-base-200" on:submit|preventDefault={submit}>
		<div class="card-body">
			<h2 class="card-title">Your domain</h2>
			<div class="join w-full flex-col sm:flex-row">
				<input
					id="domain-input"
					bind:value={domain}
					placeholder="myfavgames.com"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					class="input input-bordered join-item flex-1 font-mono"
				/>
				<button
					type="submit"
					disabled={submitting || !/^\S+\.\S{2,}$/.test(domain.trim().replace(/^[a-z]+:\/\//i, '').replace(/[/?#].*$/, ''))}
					class="btn btn-primary join-item"
				>
					{#if submitting}
						<span class="loading loading-spinner loading-sm"></span> Adding…
					{:else}
						<Icon icon="mdi:plus" class="text-xl" /> Add it
					{/if}
				</button>
			</div>

			{#if result}
				<div class="alert {result.ok ? 'alert-success' : 'alert-error'} mt-4">
					<Icon icon={result.ok ? 'mdi:check-circle' : 'mdi:alert-circle'} class="shrink-0 text-lg" />
					<div>
						<p>{result.message}</p>
						{#if result.ok && result.domain}
							<button
								type="button"
								class="btn btn-sm mt-2"
								on:click={() => checkStatus(result?.domain || '')}
							>
								<Icon icon="mdi:radar" /> Check if it’s live
							</button>
						{/if}
					</div>
				</div>
			{/if}

			{#if checking || checkResult}
				<div class="card mt-3 border border-base-300 bg-base-100">
					<div class="card-body p-4 text-sm">
						{#if checking}
							<span class="flex items-center gap-2 text-base-content/60"><span class="loading loading-spinner loading-sm"></span> Checking {checkTarget}…</span>
						{:else if checkResult}
							<div class="space-y-1.5">
								<div class="flex items-center gap-2">
									<Icon icon={checkResult.registered ? 'mdi:check-circle' : 'mdi:circle-outline'} class="{checkResult.registered ? 'text-success' : 'text-base-content/40'}" />
									<span class="font-semibold">Registered with us</span>
								</div>
								<div class="flex items-center gap-2">
									<Icon icon={checkResult.pointsAtUs ? 'mdi:check-circle' : 'mdi:circle-outline'} class="{checkResult.pointsAtUs ? 'text-success' : 'text-base-content/40'}" />
									<span class="font-semibold">DNS points at our server</span>
									{#if !checkResult.pointsAtUs}<span class="text-base-content/50">: add the A record above (can take a few minutes)</span>{/if}
								</div>
								{#if checkResult.live}
									<p class="mt-2 flex items-center gap-2 font-bold text-success"><Icon icon="mdi:party-popper" /> It’s live! Open it in a new tab.</p>
								{/if}
							</div>
						{/if}
					</div>
				</div>
			{/if}

			<div class="alert mt-4 text-xs">
				<Icon icon="mdi:information-outline" class="shrink-0 text-base" />
				<span class="leading-relaxed">
					Only add domains you own. HTTPS is issued automatically the first time someone visits. DNS changes can take a
					few minutes to spread. Keep it legal: no illegal or abusive content.
				</span>
			</div>
		</div>
	</form>
</div>
