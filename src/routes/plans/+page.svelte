<script lang="ts">
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';
</script>

<svelte:head>
</svelte:head>

<div class="min-h-screen bg-base-200 p-6 md:p-12">
	<div class="mx-auto max-w-4xl">
		<!-- Header -->
		<header class="mb-8 text-center">
			<h1 class="text-4xl font-bold">Plans</h1>
			<p class="mt-2 text-base-content/70">Pick the plan that fits how you play.</p>
		</header>

		<!-- Plans -->
		<div class="grid gap-6 md:grid-cols-2">
			<!-- Free -->
			<div class="card bg-base-100 shadow-xl">
				<div class="card-body">
					<h2 class="card-title text-2xl">Free</h2>
					<p class="text-base-content/70">Unlimited games, limited storage.</p>
					<div class="my-2 text-3xl font-bold">$0<span class="text-base font-normal text-base-content/60">/mo</span></div>
					<ul class="space-y-2 text-sm">
						<li class="flex items-center gap-2"><Icon icon="mdi:check" class="text-success" /> Unlimited games</li>
						<li class="flex items-center gap-2"><Icon icon="mdi:check" class="text-success" /> Limited storage</li>
					</ul>
					<div class="card-actions mt-4">
						<button class="btn btn-ghost w-full">Current plan</button>
					</div>
				</div>
			</div>

			<!-- Pro -->
			<div class="card bg-base-100 shadow-xl">
				<div class="card-body">
					<div class="flex items-center gap-2">
						<h2 class="card-title text-2xl">Pro</h2>
						<span class="badge badge-primary">Popular</span>
					</div>
					<p class="text-base-content/70">Unlimited games, unlimited storage.</p>
					<div class="my-2 text-3xl font-bold">Pro<span class="text-base font-normal text-base-content/60"></span></div>
					<ul class="space-y-2 text-sm">
						<li class="flex items-center gap-2"><Icon icon="mdi:check" class="text-success" /> Unlimited games</li>
						<li class="flex items-center gap-2"><Icon icon="mdi:check" class="text-success" /> Unlimited storage</li>
					</ul>
					<div class="card-actions mt-4">
						<button class="btn btn-primary w-full">Upgrade to Pro</button>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
