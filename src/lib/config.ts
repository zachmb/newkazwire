export const config = {
	branding: {
		name: 'Kazwire',
		description: 'Hundreds of free browser games. No downloads, no account, just click and play. Works anywhere.',
		slogan: 'Play the internet.',
		mainDomain: 'https://kazwire.com',
		supportEmail: 'support@kazwire.com'
	},
	social: {
		tiktok: null,
		discord: 'https://joinkaz.com'
	},
	analytics: {
		// GA4 is loaded directly via gtag.js in src/app.html (see $lib/ga.ts). The old
		// GTM container (GTM-KVGNDGZ7) is retired — it only carried GA4 and sat behind an
		// unanswered consent framework, so it never reported on any domain.
		ga4ID: 'G-FLBJ64LGWV'
	},
	// Options: "hero", "main", "faq"
	// Order: top to bottom
	homeLayoutOrder: ['hero', 'main'],
	// "Popular" row: a curated mix of timeless classics and current hits (all
	// verified present in the library). Shown first on the home page.
	pinnedGames: [
		'subway-surfers', 'steal-a-brainrot', 'retro-bowl', 'geometry-dash', 'clash-royale',
		'1v1-lol', 'plants-vs-brainrots', 'slope', 'drift-hunters', 'basketball-stars',
		'eggy-car', 'fruit-ninja', 'moto-x3m', 'basket-random', '99-nights-in-the-forest',
		'tiny-fishing', 'agent-smith', 'ovo', 'happy-wheels', 'cluster-rush'
	],
	features: {
		searchBar: true,
		accountCreation: true
	},
	faq: [
		{
			question: 'What is Kazwire?',
			answer: "It's a big pile of free browser games. They run right here — nothing to download or install, and you don't need an account."
		},
		{
			question: 'Is Kazwire free?',
			answer: 'Yep, all of it. Every game is free, no catch.'
		},
		{
			question: 'Do the games work at school?',
			answer: "That's the whole point. Everything loads fast and plays on school and work networks."
		},
		{
			question: 'How do I request a game?',
			answer: 'Hit the Request a Game tile on the home page and tell us what you want. We add new ones all the time.'
		}
	],
	styling: {
		// Options: "boxy", "rounded"
		contentBoxStyleType: 'rounded',
		// Stock daisyUI v3 themes, with only the two Kazwire brand hues overridden:
		// primary = Kazwire orange, secondary/accent = Kazwire blue. Everything else
		// (neutral, base canvas, semantic colors, button radii/case/animation) is left
		// at daisyUI's defaults so the UI reads as plain, prebuilt daisyUI.
		daisyUITheme: {
			primary: 'hsl(33, 90%, 55%)', // Kazwire orange
			secondary: 'hsl(202, 70%, 40%)', // Kazwire blue
			accent: 'hsl(202, 70%, 40%)', // Kazwire blue
			neutral: '#3d4451', // stock daisyUI light neutral (replaces the old steel)
			'base-100': '#ffffff', // stock white canvas
			info: '#3abff8',
			success: '#36d399',
			warning: '#fbbd23',
			error: '#f87272'
		},
		daisyUIDarkTheme: {
			primary: 'hsl(33, 90%, 55%)', // Kazwire orange
			secondary: 'hsl(202, 70%, 40%)', // Kazwire blue
			accent: 'hsl(202, 70%, 40%)', // Kazwire blue
			neutral: '#191d24', // stock daisyUI dark neutral
			'base-100': '#2a303c', // stock daisyUI dark canvas
			info: '#3abff8',
			success: '#36d399',
			warning: '#fbbd23',
			error: '#f87272'
		}
	},
	fonts: {
		headingFont: ['ui-sans-serif', 'system-ui', 'sans-serif'],
		bodyFont: ['ui-sans-serif', 'system-ui', 'sans-serif'],
		googleFont: '' // stock system font stack; no custom web font
	}
} as const;
