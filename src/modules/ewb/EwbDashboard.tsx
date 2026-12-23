import Head from 'next/head';
import { useCallback, useEffect, useState } from 'react';
import { CONTRACTS, OWNER, type Snapshot } from './readOnly';

type DisplaySnapshot = Snapshot & { source: string };
const explorer = (address: string) => 'https://etherscan.io/address/' + address;
const show = (value: unknown) => typeof value === 'string' ? value : 'Unavailable';

export default function EwbDashboard() {
  const [snapshot, setSnapshot] = useState<DisplaySnapshot | null>(null);
  const [status, setStatus] = useState('Not checked');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true);
    setSnapshot(null);
    setStatus('Reading Ethereum Mainnet…');
    try {
      const response = await fetch('/api/ewb-snapshot/', { cache: 'no-store', signal: AbortSignal.timeout(45000) });
      const data = await response.json();
      if (!response.ok || data.chainId !== 1 || data.execution !== 'HOLD') {
        throw new Error(response.status === 503 ? 'Private Allnodes RPC not configured' : 'Mainnet RPC unavailable');
      }
      setSnapshot(data);
      setStatus('Mainnet responded — individual failed reads are marked unavailable.');
    } catch (error) {
      setStatus(error instanceof Error && error.message === 'Private Allnodes RPC not configured'
        ? error.message : 'RPC unavailable — no figures displayed.');
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const metrics = [
    ['ETH balance', snapshot?.wallet.eth, 'ETH'],
    ['USDC balance', snapshot?.wallet.usdc, 'USDC'],
    ['WETH balance', snapshot?.wallet.weth, 'WETH'],
    ['Aave wallet collateral', snapshot?.aave?.collateralUsd, 'USD'],
    ['Aave wallet debt', snapshot?.aave?.debtUsd, 'USD'],
    ['Aave wallet available borrow', snapshot?.aave?.availableUsd, 'USD'],
    ['Whale vault V1 lock records', snapshot?.locks.v1, ''],
    ['Whale vault V2 lock records', snapshot?.locks.v2, ''],
  ];
  return (
    <>
      <Head><title>Ethereum Contract Desk · EWB</title><meta name="description" content="Read-only Ethereum contract monitor" /><meta name="viewport" content="width=device-width, initial-scale=1" /></Head>
      <main>
        <header><div><p className="eyebrow">ETHEREUM MAINNET / CHAIN 1</p><h1>Contract Desk</h1></div><span className="hold">● HOLD</span></header>
        <p className="sub">Direct RPC reads. Contract records on Etherscan. Signing, borrowing and transfers disabled.</p>
        <section className="panel">
          <div className="node"><div><h2>Ethereum RPC</h2><p role="status">{status}</p><p>{snapshot ? snapshot.source : 'Allnodes private endpoint required'}</p></div>
            <button onClick={() => void refresh()} disabled={busy}>{busy ? 'Reading…' : 'Refresh readings'}</button></div>
          <div className="detail"><span>Block</span><span>{snapshot ? <a href={'https://etherscan.io/block/' + snapshot.block} target="_blank" rel="noreferrer">{snapshot.block}</a> : 'Unavailable'}</span></div>
          <div className="detail"><span>Block timestamp</span><span>{snapshot?.blockTime ?? 'Unavailable'}</span></div>
          <div className="detail"><span>Snapshot requested</span><span>{snapshot?.readAt ?? 'Unavailable'}</span></div>
          <div className="detail"><span>Ballet owner wallet</span><a className="address" href={explorer(OWNER)} target="_blank" rel="noreferrer">{OWNER}</a></div>
        </section>
        <section className="panel"><h2>Wallet & positions</h2>
          <div className="metrics">{metrics.map(([label, value, unit]) => <div key={label}><span>{label}</span><strong>{show(value)}{typeof value === 'string' && unit ? ' ' + unit : ''}</strong></div>)}</div>
          <p className="fine">Aave account readings apply to this wallet only. Lock counts are records, not cash, verified collateral or drawdown approval. No loan is authorised by this display.</p>
        </section>
        <section className="panel"><h2>Smart contracts</h2><p className="fine">Code presence is a chain read, not source verification. Open the actual Etherscan records.</p>
          <div className="contracts">{CONTRACTS.map((contract, index) => {
            const code = snapshot?.contracts[index]?.code;
            return <div className="contract" key={contract.address}><div><strong>{contract.name}</strong><p className="address">{contract.address}</p></div><div className="right"><span className={code === true ? 'present' : 'unknown'}>{code === true ? 'Code present' : code === false ? 'No code' : 'Not checked'}</span><a href={explorer(contract.address) + '#readContract'} target="_blank" rel="noreferrer">Etherscan ↗</a></div></div>;
          })}</div>
        </section>
        <footer>Read-only. No wallet connector, signing prompt, approval or transaction payload.</footer>
      </main>
      <style jsx global>{`
        *{box-sizing:border-box} body{margin:0;background:#11171b;color:#eef2f3;font:15px/1.5 system-ui,sans-serif} main{width:min(100% - 32px,1000px);margin:0 auto;padding:32px 0 40px} header,.node,.detail,.contract{display:flex;justify-content:space-between;align-items:center;gap:16px} h1{font-size:clamp(2rem,5vw,3.2rem);letter-spacing:-.055em;line-height:1;margin:6px 0} h2{font-size:1.16rem;margin:0 0 12px} p{margin:0 0 8px} .eyebrow,.fine,.sub,footer,.detail>span:first-child,.metrics span,.address{color:#a3b2bb} .eyebrow{font:600 11px/1.5 system-ui;letter-spacing:.16em} .hold{background:#3b291f;color:#ffc28b;padding:7px 13px;border:1px solid #805331;border-radius:6px;font-weight:700} .sub{margin:15px 0 25px} .panel{border:1px solid #344249;border-radius:12px;background:#1b2429;padding:20px;margin:0 0 16px} button{background:#aeefcb;color:#12251b;border:0;border-radius:7px;padding:12px 15px;font:700 14px system-ui;cursor:pointer} button:disabled{opacity:.55;cursor:wait} .node{margin-bottom:15px} .detail,.contract{padding:12px 0;border-top:1px solid #344249;align-items:flex-start} a{color:#aeefcb;text-underline-offset:3px} .address{font:12px/1.5 ui-monospace,monospace;overflow-wrap:anywhere} .detail>a{color:#aeefcb;text-align:right} .metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin:12px 0} .metrics>div{background:#141b20;padding:12px;border-radius:7px;min-width:0} .metrics strong{display:block;margin-top:5px;font-size:1.05rem;overflow-wrap:anywhere} .right{display:grid;gap:4px;text-align:right;flex-shrink:0}.present{color:#a5dbb5}.unknown{color:#edc492} .fine,footer{font-size:13px} footer{padding:12px 0} @media(max-width:560px){main{width:calc(100% - 24px);padding-top:22px}.panel{padding:14px}.detail,.node{align-items:flex-start;flex-direction:column;gap:5px}.detail>a{text-align:left}.contract{gap:8px}.right{font-size:12px}.metrics{grid-template-columns:1fr 1fr}}
      `}</style>
    </>
  );
}
