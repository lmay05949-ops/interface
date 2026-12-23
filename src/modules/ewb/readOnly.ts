// Public addresses from EWB-Lock-Adapter README and the owner's existing records.
export const OWNER = '0xc82a59594560a3010f336ebe2e9cc4794dcd46cf';
export const USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
export const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
export const POOL = '0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2';
export const VAULT = '0x7048fdfa11f70b7f4cd08ba5e8f7f299dcb07529';
export const VAULT_V2 = '0x7b9fe9a6965f6b4878821ee2bbee84c641639a08';
export const PUBLIC_RPC = 'https://ethereum-rpc.publicnode.com';
export const CONTRACTS = [
  { name: 'Gorilla oracle', address: '0x5a82a37899219f58cbd21d7f1873554eb5a21bee' },
  { name: 'Whale vault V1', address: VAULT },
  { name: 'Minting rights vault', address: '0x2e4c26b33ae96823e1c37cdbcb28df0169a2738d' },
  { name: 'Revenue router', address: '0xc810418cfb38e4b6cfe7cc0acb1bb4d0cf318c80' },
  { name: 'Delta neutral vault', address: '0x173ee583c3263fbe41ac08b25484e9798102c12d' },
  { name: 'Credit bridge', address: '0xb4145e014a8338531f136fe73ecfed0dd452ba57' },
  { name: 'Whale vault V2 (source unverified in repo)', address: VAULT_V2 },
  { name: 'EWB NFT collection', address: '0x0c06d6a17eb208a9bc7bd698eb6f22379209e3a4' },
  { name: 'Aave V3 Ethereum pool', address: POOL },
  { name: 'USDC', address: USDC },
  { name: 'WETH', address: WETH },
] as const;

export const READ_METHODS = ['eth_chainId', 'eth_getBlockByNumber', 'eth_getBalance', 'eth_getCode', 'eth_call'] as const;
type ReadMethod = (typeof READ_METHODS)[number];
export type Rpc = (method: ReadMethod, params: unknown[]) => Promise<unknown>;

export function createReadRpc(url: string, fetcher: typeof fetch = fetch): Rpc {
  let id = 0;
  return async (method, params) => {
    // Runtime guard as well as compile-time restriction. No generic forwarding endpoint.
    if (!READ_METHODS.includes(method)) throw new Error('RPC method blocked');
    const requestId = ++id;
    const response = await fetcher(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }),
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
      redirect: 'error',
    });
    if (!response.ok) throw new Error('RPC unavailable');
    const body = await response.json();
    if (body?.jsonrpc !== '2.0' || body.id !== requestId || body.error || body.result == null) {
      throw new Error('Invalid RPC response');
    }
    return body.result;
  };
}

function quantity(value: unknown): bigint {
  if (typeof value !== 'string' || !/^0x[0-9a-f]+$/i.test(value)) throw new Error('Invalid quantity');
  return BigInt(value);
}

function words(value: unknown, count: number): bigint[] {
  if (typeof value !== 'string' || !/^0x[0-9a-f]+$/i.test(value) || value.length !== 2 + 64 * count) {
    throw new Error('Unexpected ABI result');
  }
  return Array.from({ length: count }, (_, i) => BigInt('0x' + value.slice(2 + 64 * i, 66 + 64 * i)));
}

export function units(value: bigint, decimals: number): string {
  const scale = 10n ** BigInt(decimals);
  const fraction = (value % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
  return (value / scale).toString() + (fraction ? '.' + fraction : '');
}

export async function readSnapshot(rpc: Rpc, now = Date.now()) {
  if (quantity(await rpc('eth_chainId', [])) !== 1n) throw new Error('Wrong Ethereum chain');
  const head = (await rpc('eth_getBlockByNumber', ['latest', false])) as { number?: unknown; timestamp?: unknown };
  const block = quantity(head.number);
  const timestamp = Number(quantity(head.timestamp)) * 1000;
  if (!Number.isSafeInteger(timestamp) || timestamp < now - 300000 || timestamp > now + 60000) {
    throw new Error('Ethereum node head is stale or invalid');
  }
  const tag = '0x' + block.toString(16);
  const call = (to: string, data: string) => rpc('eth_call', [{ to, data }, tag]);
  const addressArg = OWNER.slice(2).padStart(64, '0');
  const attempt = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn(); } catch { return null; }
  };

  // All values are pinned to the same Mainnet block. Failed calls are null, never zero.
  const [eth, usdc, weth, lockV1, lockV2, aave, ...code] = await Promise.all([
    attempt(async () => units(quantity(await rpc('eth_getBalance', [OWNER, tag])), 18)),
    attempt(async () => units(words(await call(USDC, '0x70a08231' + addressArg), 1)[0], 6)),
    attempt(async () => units(words(await call(WETH, '0x70a08231' + addressArg), 1)[0], 18)),
    attempt(async () => words(await call(VAULT, '0x9b10b6f5'), 1)[0].toString()),
    attempt(async () => words(await call(VAULT_V2, '0x9b10b6f5'), 1)[0].toString()),
    attempt(async () => {
      const [collateral, debt, available, , , health] = words(await call(POOL, '0xbf92857c' + addressArg), 6);
      return { collateralUsd: units(collateral, 8), debtUsd: units(debt, 8), availableUsd: units(available, 8),
        healthFactor: debt === 0n ? null : units(health, 18) };
    }),
    ...CONTRACTS.map(({ address }) => attempt(async () => {
      const result = await rpc('eth_getCode', [address, tag]);
      if (typeof result !== 'string' || !/^0x(?:[0-9a-f]{2})*$/i.test(result)) throw new Error('Invalid code');
      return result.length > 2;
    })),
  ] as const);

  return {
    chainId: 1,
    block: block.toString(),
    blockTime: new Date(timestamp).toISOString(),
    readAt: new Date(now).toISOString(),
    execution: 'HOLD' as const,
    wallet: { eth, usdc, weth },
    locks: { v1: lockV1, v2: lockV2 },
    aave,
    contracts: CONTRACTS.map((contract, i) => ({ ...contract, code: code[i] ?? null })),
  };
}

export type Snapshot = Awaited<ReturnType<typeof readSnapshot>>;
