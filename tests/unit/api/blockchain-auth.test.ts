import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const safeFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth-utils", () => ({ getSession }));
vi.mock("@/lib/safe-fetch", () => ({ safeFetch }));

import { POST as balance } from "@/app/api/blockchain/balance/route";
import { POST as tokenDecimals } from "@/app/api/blockchain/token-decimals/route";

const address = `0x${"1".repeat(40)}`;
const request = () =>
  new Request("http://localhost/api/blockchain", {
    method: "POST",
    body: JSON.stringify({ rpcUrl: "https://rpc.example.com", walletAddress: address, tokenAddress: address }),
  });

describe.each([
  ["balance", balance],
  ["token-decimals", tokenDecimals],
])("POST /api/blockchain/%s", (_name, handler) => {
  beforeEach(() => {
    vi.resetAllMocks();
    safeFetch.mockImplementation(async (_url, init) => {
      const { id } = JSON.parse(init.body);
      return Response.json({ jsonrpc: "2.0", id, result: `0x${"6".padStart(64, "0")}` });
    });
  });

  it("returns 401 without a valid session", async () => {
    getSession.mockResolvedValue(null);
    expect((await handler(request())).status).toBe(401);
    expect(safeFetch).not.toHaveBeenCalled();
  });

  it("sends RPC calls through safeFetch", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    expect((await handler(request())).status).toBe(200);
    expect(safeFetch).toHaveBeenCalled();
  });
});
