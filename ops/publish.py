"""Publish a verified mint to the oracle branch using existing gh credentials. Never signs SOL transactions."""
from w1_engine import W2,W1,verify_release
from verify_vaults import vaults
import argparse, base64, json, subprocess, urllib.request, os
from concurrent.futures import ThreadPoolExecutor
from solders.pubkey import Pubkey
repo='repos/cianmanrun/Trent'
url=repo+'/contents/config.json'
pump=Pubkey.from_string('6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P')
swap=Pubkey.from_string('pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA')
wsol=Pubkey.from_string('So11111111111111111111111111111111111111112')
def tracking(key,curveinfo,program):
    owners=[str(W1)]
    associated=Pubkey.from_string('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
    accounts=[str(Pubkey.find_program_address([bytes(Pubkey.from_string(k)),bytes(Pubkey.from_string(program)),bytes(key)],associated)[0]) for k in owners]
    data=base64.b64decode(curveinfo['data'][0])
    if data[:8]!=bytes([23,183,248,55,96,216,172,96]) or len(data)<81:
        raise SystemExit('Unrecognized Pump curve')
    creator=Pubkey.from_bytes(data[49:81])
    auth=Pubkey.find_program_address([b'pool-authority',bytes(key)],pump)[0]
    pool=Pubkey.find_program_address([b'pool',bytes(2),bytes(auth),bytes(key),bytes(wsol)],swap)[0]
    curve_vault,_,amm_vault=vaults(str(creator))
    return dict(accounts=accounts,issuer=str(W2),recipient=str(W1),shareBps=10000,creator=str(creator),pool=str(pool),curveVault=curve_vault,swapVault=amm_vault)

def rpc(method,params=None):
    data=json.dumps(dict(id=1,jsonrpc='2.0',method=method,params=params or [])).encode()
    req=urllib.request.Request(os.environ.get('SOLANA_RPC') or 'https://solana-rpc.publicnode.com',data,{'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=10) as res:return json.load(res)['result']
def main():
    p=argparse.ArgumentParser()
    p.add_argument('mint',nargs='?')
    p.add_argument('--x')
    p.add_argument('--creation',help='Finalized Pump creation signature to verify for a busy issuer')
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    if not args.mint and not args.x:p.error('Supply mint or --x')
    with ThreadPoolExecutor(max_workers=3) as tasks:
        existing=tasks.submit(subprocess.check_output,['gh','api',url+'?ref=oracle'])
        if args.mint:
            key=Pubkey.from_string(args.mint)
            curve=Pubkey.find_program_address([b'bonding-curve',bytes(key)],pump)[0]
            network=tasks.submit(rpc,'getGenesisHash',[])
            accounts=tasks.submit(rpc,'getMultipleAccounts',[[str(key),str(curve)],dict(encoding='jsonParsed',commitment='finalized')])
        current=json.loads(existing.result())
    cfg=json.loads(base64.b64decode(current['content']))
    if cfg.get('wallet')!='2tUCxbL6RPZUtuxaRBjRQLSD6ETHq3mNoW2WFMY3bx6r':raise SystemExit('Reserve mismatch')
    if args.mint:
        if cfg['mint'] and args.mint!=cfg['mint']:raise SystemExit('An active mint already exists. Refusing replacement.')
        if network.result()!='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d':raise SystemExit('Wrong cluster')
        mint,curveinfo=accounts.result()['value']
        if not mint or mint['owner'] not in ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']:raise SystemExit('Invalid token account')
        info=mint['data']['parsed']
        if info['type']!='mint' or not info['info']['isInitialized'] or int(info['info']['supply'])<1:raise SystemExit('No active token supply')
        for ext in info['info'].get('extensions',[]):
            if ext.get('extension')=='tokenMetadata' and ext['state'].get('symbol')!='TTMM':
                raise SystemExit('Unexpected ticker. Expected TTMM. No configuration was published.')
        is_pump=bool(curveinfo and curveinfo['owner']==str(pump))
        if not is_pump:raise SystemExit('Missing Pump curve for mint')
        cfg.update(mint=str(key),curve=str(curve),tracking=tracking(key,curveinfo,mint["owner"]),decimals=info['info']['decimals'])
        verify_release(cfg,rpc)
        from w1_standby import creation_proof
        if args.creation:
            from solders.signature import Signature
            cfg['creation']=str(Signature.from_string(args.creation))
        proof=creation_proof(cfg,488272896,rpc)
        if not proof:
            raise SystemExit('Awaiting finalized Pump creation signed by the TTMM issuer')
        cfg['creation']=proof
    if args.x:
        import re
        if not re.fullmatch('[A-Za-z0-9_]{1,15}',args.x):raise SystemExit('Invalid handle')
        cfg['x']=args.x
    cfg['revision']+=1
    print(json.dumps(cfg))
    if args.check:return
    body=dict(branch='oracle',message='Publish verified market settings',sha=current['sha'],content=base64.b64encode((json.dumps(cfg)+'\n').encode()).decode())
    from notify_launch import notify
    result=subprocess.check_output(['gh','api',url,'-X','PUT','--input','-'],input=json.dumps(body).encode())
    print('Published to oracle. No transfer was authorized.',flush=True)
    try:
        notify(cfg['revision'],json.loads(result)['commit']['sha'])
    except Exception as exc:
        raise SystemExit('GitHub write succeeded, notification failed ('+type(exc).__name__+'). Retry python ops/notify_launch.py, not publication.')
    if args.mint and os.name=='nt':
        from pathlib import Path
        folder=Path(os.environ['LOCALAPPDATA'])/'TTMM-Reserve'
        if folder.is_dir():
            from w1_standby import announce
            announce(folder,cfg)
            print('Local release notice delivered. Only a pre-approved console can act.')
    # The push already triggers observer.yml. A dispatch is redundant and can cancel a running scan.
if __name__=='__main__':main()
