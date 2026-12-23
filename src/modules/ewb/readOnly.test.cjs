const test = require('node:test');
const assert = require('node:assert/strict');
const { readSnapshot, createReadRpc, CONTRACTS, OWNER, units } = require('./readOnly.ts');
const NOW = 1798000000000;
const word = (n) => BigInt(n).toString(16).padStart(64, '0');
const abi = (...values) => '0x' + values.map(word).join('');
function mock(overrides = {}) {
  const requests = [];
  return { requests, rpc: async (method, params) => {
    requests.push([method, params]);
    if (overrides[method]) return overrides[method](params);
    if (method === 'eth_chainId') return '0x1';
    if (method === 'eth_getBlockByNumber') return { number: '0x123', timestamp: '0x' + (NOW/1000).toString(16) };
    if (method === 'eth_getBalance') return '0xde0b6b3a7640000';
    if (method === 'eth_getCode') return '0x6000';
    if (method === 'eth_call') {
      if (params[0].data.startsWith('0xbf92857c')) return abi(100000000000n, 50000000000n, 10000000000n, 8000, 7500, 2000000000000000000n);
      return abi(1000000);
    }
    throw Error('Unexpected method');
  }};
}
test('mainnet data and all contract reads are pinned to one block', async () => {
  const { rpc, requests } = mock();
  const s = await readSnapshot(rpc, NOW);
  assert.equal(s.execution, 'HOLD');
  assert.equal(s.block, '291');
  assert.equal(s.wallet.eth, '1');
  assert.equal(s.wallet.usdc, '1');
  assert.equal(s.aave.healthFactor, '2');
  assert.equal(s.contracts.length, CONTRACTS.length);
  assert.ok(s.contracts.every(x => x.code === true));
  assert.ok(requests.filter(([method]) => ['eth_getBalance','eth_getCode','eth_call'].includes(method)).every(([, p]) => p[1] === '0x123'));
  assert.ok(requests.some(([method, p]) => method === 'eth_getBalance' && p[0] === OWNER));
});
test('reject wrong network and stale head before balance calls', async () => {
  const wrong = mock({eth_chainId: () => '0x5'});
  await assert.rejects(readSnapshot(wrong.rpc, NOW), /Wrong Ethereum chain/);
  assert.equal(wrong.requests.length,1);
  const stale = mock({eth_getBlockByNumber: () => ({number:'0x123',timestamp:'0x1'})});
  await assert.rejects(readSnapshot(stale.rpc, NOW), /stale/);
  assert.equal(stale.requests.length,2);
});
test('zero, missing code and failed readings remain distinct', async () => {
  const {rpc} = mock({eth_getBalance: ()=>'0x0',eth_getCode: p => p[0] === CONTRACTS[0].address ? '0x' : 'not hex',eth_call: ()=> {throw Error('unavailable');}});
  const s = await readSnapshot(rpc, NOW);
  assert.equal(s.wallet.eth,'0');
  assert.equal(s.wallet.usdc,null);
  assert.equal(s.aave,null);
  assert.equal(s.contracts[0].code,false);
  assert.equal(s.contracts[1].code,null);
});
test('transport blocks writes and rejects incorrect RPC response ids', async () => {
  let calls = 0;
  const rpc = createReadRpc('https://example.invalid',async () => {calls++;return {ok:true,json:async()=>({jsonrpc:'2.0',id:42,result:'0x1'})};});
  await assert.rejects(rpc('eth_sendRawTransaction',[]), /blocked/);
  assert.equal(calls,0);
  await assert.rejects(rpc('eth_chainId',[]), /Invalid RPC response/);
  assert.equal(calls,1);
});
test('exact base unit conversion does not use floating point', () => {
  assert.equal(units(193226908279146n,18),'0.000193226908279146');
  assert.equal(units(0n,6),'0');
});
