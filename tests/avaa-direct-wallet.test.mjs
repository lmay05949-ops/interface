import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveDirectWalletEntry, connectionWasCancelled } from '../src/components/WalletConnection/directWalletEntry.ts';

const connector = (provider, type = 'injected') => ({
  type,
  async getProvider() { return provider; },
});
const noRequest = { request() { throw Error('No RPC request is permitted in selection'); } };

test('no injected provider uses native Watch Wallet without an account request', async () => {
  assert.deepEqual(await resolveDirectWalletEntry([connector(undefined)]), {kind:'watch'});
});
test('a single direct provider selects only that connector, without issuing RPC', async () => {
  const injected = connector(noRequest);
  assert.deepEqual(await resolveDirectWalletEntry([injected]), {kind:'connect',connector:injected});
});
test('non-injected Aave Account or WalletConnect connectors are never selected or queried', async () => {
  const prohibited = {type:'walletConnect', getProvider(){throw Error('do not query');}};
  const account = {type:'aaveAccountProvider', getProvider(){throw Error('do not query');}};
  assert.deepEqual(await resolveDirectWalletEntry([prohibited, account]), {kind:'watch'});
});
test('multiple distinct injected providers require explicit wallet selection', async () => {
  assert.deepEqual(await resolveDirectWalletEntry([connector(noRequest),connector({...noRequest})]), {kind:'choose'});
  assert.deepEqual(await resolveDirectWalletEntry([connector({...noRequest,providers:[{},{}]})]), {kind:'choose'});
});
test('duplicate provider discovery does not produce an arbitrary second connection', async () => {
  const first=connector(noRequest);
  assert.deepEqual(await resolveDirectWalletEntry([first,connector(noRequest)]), {kind:'connect',connector:first});
});
test('unavailable or invalid provider is watch-only', async () => {
  assert.deepEqual(await resolveDirectWalletEntry([{type:'injected',getProvider(){throw Error('unavailable');}},connector({})]), {kind:'watch'});
});
test('recognizes explicit or wrapped wallet cancellation without an automatic retry', () => {
  assert.equal(connectionWasCancelled({code:4001}),true);
  assert.equal(connectionWasCancelled({cause:{name:'UserRejectedRequestError'}}),true);
  assert.equal(connectionWasCancelled({code:4200}),false);
  assert.equal(connectionWasCancelled(null),false);
});
test('production config and existing Connect button use direct injected connection and existing Watch Wallet only', () => {
  const config=readFileSync(new URL('../src/ui-config/wagmiConfig.ts',import.meta.url),'utf8');
  const button=readFileSync(new URL('../src/components/WalletConnection/ConnectWalletButton.tsx',import.meta.url),'utf8');
  assert.match(config,/connectors: \[injected\(\)\]/);
  assert.doesNotMatch(config,/getDefaultConfig\(|walletConnect\(|aaveAccountProvider|safe\(/);
  assert.match(button,/openReadMode\(\)/);
  assert.equal((button.match(/await connectAsync\(/g)||[]).length,1);
  assert.doesNotMatch(button,/eth_sign|personal_sign|eth_send|sendTransaction|setInterval/);
});
