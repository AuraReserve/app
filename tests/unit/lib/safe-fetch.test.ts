// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({ lookup, default: { lookup } }));

import { safeFetch } from "@/lib/safe-fetch";

const fetchMock = vi.fn();

describe("safeFetch", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["127.0.0.1", 4],
    ["10.1.2.3", 4],
    ["169.254.169.254", 4],
    ["172.31.0.1", 4],
    ["192.168.1.1", 4],
    ["0.0.0.0", 4],
    ["::1", 6],
    ["fd00::1", 6],
    ["fe80::1", 6],
    ["::ffff:127.0.0.1", 6],
    ["2002:7f00:1::", 6],
  ])("blocks %s", async (address, family) => {
    lookup.mockResolvedValue([{ address, family }]);
    await expect(safeFetch("https://example.com")).rejects.toThrow("private or internal");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks a host when only one of its addresses is internal", async () => {
    lookup.mockResolvedValue([
      { address: "8.8.8.8", family: 4 },
      { address: "10.0.0.1", family: 4 },
    ]);
    await expect(safeFetch("https://example.com")).rejects.toThrow("private or internal");
  });

  it("rejects other protocols", async () => {
    await expect(safeFetch("file:///etc/passwd")).rejects.toThrow("http or https");
  });

  it.each([
    ["8.8.8.8", 4],
    ["2606:4700::1111", 6],
  ])("allows %s and refuses redirects", async (address, family) => {
    lookup.mockResolvedValue([{ address, family }]);
    await safeFetch("https://example.com", { method: "POST" });
    expect(fetchMock).toHaveBeenCalledWith("https://example.com", { method: "POST", redirect: "error" });
  });
});
