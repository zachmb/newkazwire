<script lang="ts">
	import { page } from '$app/stores';
	import { config } from '$lib/config';
</script>

<div class="hero mb-10 min-h-fit bg-base-200">
	<div class="hero-content flex-col gap-12 lg:flex-row">
		<img src="/logo.png" alt="{$page.url.hostname} Logo" class="w-full max-w-sm rounded-box" />
		<div class="flex flex-col gap-3">
			<a href="/games" class="btn btn-primary btn-lg w-full justify-start text-3xl uppercase">
				Games
			</a>
			<a href="/apps" class="btn btn-secondary btn-lg w-full justify-start text-3xl uppercase">
				Apps
			</a>
			<a href="/search" class="btn btn-accent btn-lg w-full justify-start text-3xl uppercase">
				Browse
			</a>
		</div>
	</div>
</div>
