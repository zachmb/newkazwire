<script lang="ts">
	import Icon from '@iconify/svelte';
	import { page } from '$app/stores';
	import Cloak from '$lib/components/Cloak.svelte';
	import { siteName } from '$lib/utils/siteName';

	// Brand/copyright show the live domain (works on any mirror), cloaked —
	// registrable domain only, so a subdomain mirror still reads as the brand.
	$: host = siteName($page.url.hostname);

	const year = new Date().getFullYear();

	const columns = [
		{
			title: 'Explore',
			links: [
				{ label: 'Games', href: '/' },
				{ label: 'Apps', href: '/apps' },
				{ label: 'Study', href: '/study' },
				{ label: 'Create with AI', href: '/ai' },
				{ label: 'Community', href: '/ai/gallery' },
				{ label: 'Add your domain', href: '/portal' }
			]
		},
		{
			title: 'Company',
			links: [
				{ label: 'About', href: '/about' },
				{ label: 'Blog', href: '/blog' },
				{ label: 'Contact', href: '/contact' }
			]
		},
		{
			title: 'Legal',
			links: [
				{ label: 'Privacy Policy', href: '/legal/privacy-policy' },
				{ label: 'Terms of Service', href: '/legal/terms-of-service' },
				{ label: 'DMCA', href: '/legal/dmca' }
			]
		}
	];

	const socials = [
		{ icon: 'ic:baseline-discord', href: 'https://joinkaz.com', label: 'Discord' },
		{ icon: 'mdi:twitter', href: 'https://twitter.com', label: 'Twitter' },
		{ icon: 'mdi:github', href: 'https://github.com', label: 'GitHub' }
	];
</script>

<footer class="footer bg-base-200 text-base-content border-t border-base-300 p-10 lg:px-16">
	<!-- Brand -->
	<aside class="max-w-xs">
		<a href="/" class="flex items-center gap-3">
			<img src="/logo.png" alt="" class="h-11 w-11 rounded-xl object-contain" />
			<span class="text-2xl font-black tracking-tight"><Cloak text={host} /></span>
		</a>
		<p class="mt-2 text-sm leading-relaxed opacity-60">
			A comprehensive gaming platform offering a variety of exciting games for players of all ages. Jump in and play, free, no downloads.
		</p>
		<div class="mt-2 flex gap-2">
			{#each socials as s}
				<a
					href={s.href}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={s.label}
					class="btn btn-ghost btn-circle"
				>
					<Icon icon={s.icon} class="text-xl" />
				</a>
			{/each}
		</div>
	</aside>

	<!-- Link columns -->
	{#each columns as col}
		<nav>
			<h6 class="footer-title">{col.title}</h6>
			{#each col.links as l}
				<a href={l.href} class="link link-hover"><Cloak text={l.label} /></a>
			{/each}
		</nav>
	{/each}
</footer>

<footer class="footer footer-center bg-base-200 text-base-content border-t border-base-300 p-4">
	<div class="flex w-full flex-col items-center justify-between gap-2 sm:flex-row">
		<p>© {year} <Cloak text={host} /></p>
		<p class="opacity-60">Fast. Free. Just play.</p>
	</div>
</footer>
