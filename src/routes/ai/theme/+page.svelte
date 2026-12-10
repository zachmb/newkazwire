<script lang="ts">
	import Icon from '@iconify/svelte';
	import {
		customThemes,
		activeThemeId,
		addTheme,
		removeTheme,
		applyTheme,
		sanitizeBackground
	} from '$lib/stores/customThemes';

	let prompt = '';
	let generating = false;
	let error = '';
	// The latest AI result, previewed before saving.
	let preview: { name: string; background: string } | null = null;

	async function generate() {
		const p = prompt.trim();
		if (!p || generating) return;
		generating = true;
		error = '';
		preview = null;
		try {
			const r = await fetch('/api/ai/theme', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ prompt: p })
			});
			const data = await r.json();
			if (!r.ok) throw new Error(data.error || 'Could not generate a theme.');
			const background = sanitizeBackground(data.background || '');
			if (!background) throw new Error('That theme came back empty. Try describing it differently.');
			preview = { name: data.name || 'Custom theme', background };
		} catch (e: any) {
			error = e.message || 'Something went wrong.';
		} finally {
			generating = false;
		}
	}

	function saveAndApply() {
		if (!preview) return;
		const t = addTheme({ name: preview.name, background: preview.background, prompt: prompt.trim() });
		applyTheme(t.id);
		preview = null;
		prompt = '';
	}
	function saveOnly() {
		if (!preview) return;
		addTheme({ name: preview.name, background: preview.background, prompt: prompt.trim() });
		preview = null;
		prompt = '';
	}

	const examples = [
		'Deep space galaxy with purple and blue nebula',
		'Warm sunset over the ocean',
		'Minty fresh pastel gradient',
		'Dark hacker terminal, black and neon green',
		'Cotton candy pink and blue clouds'
	];
</script>

<svelte:head>
	<title>Make a theme</title>
	<meta name="description" content="Describe a background and the AI makes a site theme you can apply." />
</svelte:head>

<div class="kz-page">
	<div class="mb-6 flex items-center gap-3">
		<a href="/ai" class="btn btn-ghost btn-sm btn-square" aria-label="Back to AI Lab">
			<Icon icon="mdi:arrow-left" class="text-xl" />
		</a>
		<div class="kz-scrim">
			<h1 class="text-3xl font-bold">Make a theme</h1>
			<p class="text-sm opacity-60">Describe a background and the AI builds a site theme. Apply it from here or your account.</p>
		</div>
	</div>

	<!-- Creator -->
	<div class="card border border-base-300 bg-base-100">
		<div class="card-body gap-3">
			<label class="form-control">
				<span class="label-text mb-1 font-semibold">Describe your theme</span>
				<textarea
					bind:value={prompt}
					rows="3"
					placeholder="e.g. a deep space galaxy with purple and blue nebula"
					class="textarea textarea-bordered w-full"
					on:keydown={(e) => {
						if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate();
					}}
				></textarea>
			</label>
			<div class="flex flex-wrap gap-2">
				{#each examples as ex}
					<button type="button" class="badge badge-ghost badge-lg cursor-pointer" on:click={() => (prompt = ex)}>{ex}</button>
				{/each}
			</div>
			<div>
				<button class="btn btn-primary" on:click={generate} disabled={generating || !prompt.trim()}>
					{#if generating}<span class="loading loading-spinner loading-sm"></span> Generating…{:else}<Icon icon="mdi:palette" /> Generate theme{/if}
				</button>
			</div>
			{#if error}
				<div class="alert alert-error"><Icon icon="mdi:alert-circle" /><span>{error}</span></div>
			{/if}
		</div>
	</div>

	<!-- Preview of the latest result -->
	{#if preview}
		<div class="card mt-6 border border-base-300 bg-base-100">
			<div class="card-body gap-4">
				<h2 class="card-title">Preview: {preview.name}</h2>
				<div class="h-48 w-full rounded-box border border-base-300" style="background: {preview.background}; background-size: cover; background-position: center;"></div>
				<div class="flex flex-wrap gap-2">
					<button class="btn btn-primary" on:click={saveAndApply}><Icon icon="mdi:check" /> Save &amp; apply</button>
					<button class="btn btn-ghost" on:click={saveOnly}>Save for later</button>
					<button class="btn btn-ghost" on:click={generate}><Icon icon="mdi:refresh" /> Regenerate</button>
				</div>
			</div>
		</div>
	{/if}

	<!-- Your saved themes -->
	<div class="mt-8">
		<h2 class="mb-3 text-xl font-bold">Your themes</h2>
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
			<!-- Default (no theme) -->
			<button
				class="group relative aspect-video overflow-hidden rounded-box border-2 bg-base-200 {$activeThemeId === null ? 'border-primary' : 'border-base-300'}"
				on:click={() => applyTheme(null)}
			>
				<span class="absolute inset-0 grid place-items-center text-sm font-bold opacity-70">Default</span>
				{#if $activeThemeId === null}
					<span class="absolute right-1 top-1 badge badge-primary badge-sm">Active</span>
				{/if}
			</button>

			{#each $customThemes as t (t.id)}
				<div class="group relative aspect-video overflow-hidden rounded-box border-2 {$activeThemeId === t.id ? 'border-primary' : 'border-base-300'}" style="background: {t.background}; background-size: cover; background-position: center;">
					<button class="absolute inset-0" on:click={() => applyTheme(t.id)} aria-label="Apply {t.name}"></button>
					<span class="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/40 px-2 py-1 text-xs font-bold text-white">{t.name}</span>
					{#if $activeThemeId === t.id}
						<span class="pointer-events-none absolute right-1 top-1 badge badge-primary badge-sm">Active</span>
					{/if}
					<button
						class="absolute left-1 top-1 btn btn-xs btn-circle btn-error opacity-0 transition-opacity group-hover:opacity-100"
						on:click|stopPropagation={() => removeTheme(t.id)}
						aria-label="Delete {t.name}"
					>
						<Icon icon="mdi:close" />
					</button>
				</div>
			{/each}
		</div>
		{#if $customThemes.length === 0}
			<p class="py-6 text-center text-sm opacity-50">No themes yet. Describe one above to get started.</p>
		{/if}
	</div>
</div>
