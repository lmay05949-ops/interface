# Ethereum Contract Desk — HOLD

Isolated branch for the existing Next.js interface. Do not merge into upstream main or trigger its publishing workflow. The existing Aave modules stay in source but are not mounted by the HOLD app shell. No Reown/WalletConnect connection, signature, payment, approval, transaction payload or borrowing control is provided. Etherscan links point to addresses and Read Contract; any later signing must be a separate, owner-authorised operation outside this HOLD dashboard.

## Server setup (operator only)

This build requires a Next.js server (not static export). On an authorised Allnodes server with Node and the project's pinned pnpm version, configure the server-only environment variable EWB_ETHEREUM_RPC_URL with the actual Ethereum Mainnet HTTPS RPC endpoint (or http://127.0.0.1 for a local node). Never put this URL in Git, the browser or chat. The dashboard is fail-closed by default. For an explicitly requested public test, use EWB_ALLOW_PUBLIC_RPC=true with no private URL; the UI identifies the shared Allnodes PublicNode source. A failing private endpoint is never replaced silently.

Use the existing pnpm install/build/start lifecycle on the authorised server, with STATIC_EXPORT unset. Restrict the web service to Wayne's authenticated access via HTTPS and the server's access controls; the application itself adds no authentication. Do not publish the unprotected snapshot route publicly, since it can consume private RPC quota. The legacy generic RPC proxy is disabled.

The data endpoint uses fixed read-only Ethereum JSON-RPC methods, validates chain ID 1 and a fresh head, and pins all calls to one block. No value is fabricated when a call fails. No valuation, balance or bytecode presence constitutes proof of funding, source verification, ownership or collateral acceptance. Aave numbers are current wallet-account reads only; no delegation or borrowing capacity assertion beyond that account.

The EWB address set includes the six legacy contracts documented in EWB-Lock-Adapter README, the V2 vault (source unverified in that record), the NFT collection, USDC/WETH and Aave pool. This is not a verified 20-contract deployment inventory. The target private endpoint and actual bare-metal hosting entitlement must be confirmed in the Allnodes account before deployment. No purchase or production deployment is authorised by this branch.

## Managed Allnodes node

The managed Ethereum node provides the RPC data service, not automatically an application server. Confirm whether the existing plan supports customer application hosting before deploying the Next.js app; otherwise the app needs an approved separate host while using the managed node for all chain reads. Do not order a bare-metal server or change the existing hosting plan without the owner's explicit choice. No public RPC fallback is enabled by default.
