<script lang="ts">
	import { page } from '$app/stores';
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';

	let name = '';
	let email = '';
	let message = '';

	function send(e: Event) {
		e.preventDefault();
		const subject = encodeURIComponent(`Message from ${name || 'a player'}`);
		const body = encodeURIComponent(`${message}\n\nFrom ${name}${email ? ` (${email})` : ''}`);
		window.location.href = `mailto:${config.branding.supportEmail}?subject=${subject}&body=${body}`;
	}

	const channels = [
		{ icon: 'mdi:email', label: 'Email us', value: config.branding.supportEmail, href: `mailto:${config.branding.supportEmail}` },
		{ icon: 'ic:baseline-discord', label: 'Community', value: 'Join our Discord', href: 'https://joinkaz.com' },
		{ icon: 'mdi:twitter', label: 'Updates', value: 'Follow us', href: 'https://twitter.com' }
	];
</script>

<svelte:head>
	<meta name="description" content="Get in touch with the {$page.url.hostname} team." />
</svelte:head>

<div class="kz-page">
	<div class="card overflow-hidden border border-base-300 bg-base-200">
		<div class="grid grid-cols-1 md:grid-cols-2">
			<!-- Info -->
			<div class="bg-neutral p-8 text-neutral-content md:p-12">
				<h1 class="text-4xl font-bold">Get in touch</h1>
				<p class="mt-4 text-lg opacity-80">
					Questions, feedback, or a game to request? We'd love to hear from you.
				</p>
				<div class="mt-10 space-y-6">
					{#each channels as c}
						<a href={c.href} class="flex items-center gap-4 transition hover:opacity-90" target={c.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">
							<div class="grid h-12 w-12 place-items-center rounded-xl bg-base-100/10 text-primary">
								<Icon icon={c.icon} class="text-2xl" />
							</div>
							<div>
								<p class="text-xs font-semibold uppercase tracking-wider opacity-50">{c.label}</p>
								<p class="text-lg font-bold">{c.value}</p>
							</div>
						</a>
					{/each}
				</div>
			</div>

			<!-- Form -->
			<div class="card-body bg-base-100 p-8 md:p-12">
				<form on:submit={send} class="flex flex-col gap-4">
					<label class="form-control w-full">
						<div class="label">
							<span class="label-text">Your name</span>
						</div>
						<input id="name" bind:value={name} type="text" placeholder="Alex Player" class="input input-bordered w-full" />
					</label>
					<label class="form-control w-full">
						<div class="label">
							<span class="label-text">Email</span>
						</div>
						<input id="email" bind:value={email} type="email" placeholder="you@example.com" class="input input-bordered w-full" />
					</label>
					<label class="form-control w-full">
						<div class="label">
							<span class="label-text">Message</span>
						</div>
						<textarea id="message" bind:value={message} rows="5" placeholder="What's on your mind?" class="textarea textarea-bordered w-full"></textarea>
					</label>
					<button type="submit" class="btn btn-primary mt-2">
						<Icon icon="mdi:send" class="text-xl" /> Send message
					</button>
				</form>
			</div>
		</div>
	</div>
</div>
