// The site's display name = the registrable domain, with any subdomain stripped,
// so www.kazwire.com / study.kazwire.com / play.kazwire.com all read as
// "kazwire.com". IP addresses and single-label hosts (e.g. localhost, 127.0.0.1
// in dev) are shown unchanged.
export function siteName(hostname: string): string {
	if (!hostname) return hostname;
	if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return hostname; // IPv4
	if (!hostname.includes('.')) return hostname; // localhost / single label
	const parts = hostname.split('.');
	if (parts.length <= 2) return hostname; // already registrable (domain.tld)
	return parts.slice(-2).join('.'); // drop subdomain(s)
}
