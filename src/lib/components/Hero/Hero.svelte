<script lang="ts">
	import { page } from '$app/stores';
	import { config } from '$lib/config';
</script>

<div class="hero mb-10 min-h-fit bg-base-200">
	<div class="hero-content flex-col lg:flex-row">
		<img src="/logo.png" alt="{$page.url.hostname} Logo" class="w-full max-w-sm rounded-box" />
		<div>
			<h1 class="text-5xl font-bold">{$page.url.hostname}</h1>
			<p class="py-6">{config.branding.description}</p>
			<div class="flex flex-col gap-2 md:flex-row">
				<a href="/games" class="btn btn-primary">Play Now!</a>
				<a href="/apps" class="btn btn-primary">Browse Now!</a>
			</div>
		</div>
	</div>
</div>
