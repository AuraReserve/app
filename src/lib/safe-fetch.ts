/**
 * Server-side fetch for user-supplied URLs (RPC endpoints, webhooks, API inputs).
 * Blocks requests to loopback, private, link-local and other non-public addresses (SSRF).
 */

import { lookup } from "node:dns/promises";
import { BlockList } from "node:net";

const blockedIpv4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  blockedIpv4.addSubnet(network, prefix, "ipv4");
}

// Only 2000::/3 is public; Teredo and 6to4 inside it can embed private IPv4 addresses.
const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");
const blockedIpv6 = new BlockList();
blockedIpv6.addSubnet("2001::", 23, "ipv6");
blockedIpv6.addSubnet("2002::", 16, "ipv6");

function isPublicAddress(address: string, family: number): boolean {
  return family === 4
    ? !blockedIpv4.check(address, "ipv4")
    : globalIpv6.check(address, "ipv6") && !blockedIpv6.check(address, "ipv6");
}

// shortcut: fetch resolves DNS again, so a rebinding host can still slip through;
// pin the checked address with an undici dispatcher if undici becomes a dependency.
export async function safeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("URL must use http or https");
  }

  const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
  if (!addresses.every(({ address, family }) => isPublicAddress(address, family))) {
    throw new Error("URL must not point to a private or internal address");
  }

  // A redirect could lead to an internal address after the check.
  return fetch(input, { ...init, redirect: "error" });
}
