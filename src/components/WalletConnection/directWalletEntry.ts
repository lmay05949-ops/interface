// Resolve a connection path without requesting accounts or signatures.
type DirectConnector = {
  type: string;
  getProvider: () => unknown | Promise<unknown>;
};

type Entry<T> =
  | { kind: 'connect'; connector: T }
  | { kind: 'choose' }
  | { kind: 'watch' };

export async function resolveDirectWalletEntry<T extends DirectConnector>(
  connectors: readonly T[]
): Promise<Entry<T>> {
  const providers = new Map<object, T>();
  let ambiguous = false;

  for (const connector of connectors) {
    if (connector.type !== 'injected') continue;
    try {
      const provider = await connector.getProvider();
      if (
        !provider ||
        typeof provider !== 'object' ||
        !('request' in provider) ||
        typeof provider.request !== 'function'
      ) {
        continue;
      }

      // Never choose an account from an ambiguous multi-provider object.
      if (
        'providers' in provider &&
        Array.isArray(provider.providers) &&
        provider.providers.length > 1
      ) {
        ambiguous = true;
        continue;
      }
      if (!providers.has(provider)) providers.set(provider, connector);
    } catch {
      // Missing/inaccessible providers cannot establish a wallet connection.
    }
  }

  if (ambiguous || providers.size > 1) return { kind: 'choose' };
  const connector = providers.values().next().value;
  return connector ? { kind: 'connect', connector } : { kind: 'watch' };
}

export function connectionWasCancelled(error: unknown): boolean {
  // wagmi/viem may wrap the underlying 4001 user-rejection error.
  let current = error;
  for (let depth = 0; depth < 4; depth++) {
    if (!current || typeof current !== 'object') return false;
    if (
      ('code' in current && (current.code === 4001 || current.code === '4001')) ||
      ('name' in current && current.name === 'UserRejectedRequestError')
    ) {
      return true;
    }
    current = 'cause' in current ? current.cause : undefined;
  }
  return false;
}
