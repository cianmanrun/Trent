"""Publish a verified mint to the oracle branch using existing gh credentials. Never signs SOL transactions."""
import argparse, base64, json, subprocess, urllib.request, os
from concurrent.futures import ThreadPoolExecutor
from solders.pubkey import Pubkey
repo='repos/cianmanrun/Trent'
url=repo+'/contents/config.json'
pump=Pubkey.from_string('6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P')
def rpc(method,params):
    data=json.dumps(dict(id=1,jsonrpc='2.0',method=method,params=params)).encode()
    req=urllib.request.Request(os.environ.get('SOLANA_RPC') or 'https://solana-rpc.publicnode.com',data,{'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=10) as res:return json.load(res)['result']
def main():
    p=argparse.ArgumentParser()
    p.add_argument('mint',nargs='?')
    p.add_argument('--x')
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    if not args.mint and not args.x:p.error('Supply mint or --x')
    with ThreadPoolExecutor(max_workers=3) as tasks:
        existing=tasks.submit(subprocess.check_output,['gh','api',url+'?ref=oracle'])
        if args.mint:
            key=Pubkey.from_string(args.mint)
            curve=Pubkey.find_program_address([b'bonding-curve',bytes(key)],pump)[0]
            network=tasks.submit(rpc,'getGenesisHash',[])
            accounts=tasks.submit(rpc,'getMultipleAccounts',[[str(key),str(curve)],dict(encoding='jsonParsed',commitment='confirmed')])
        current=json.loads(existing.result())
    cfg=json.loads(base64.b64decode(current['content']))
    if cfg.get('wallet')!='56aF6HAtTMFYdccVjgjNfWMkLYGcc6kvNm7EMQkJQWBC':raise SystemExit('Reserve mismatch')
    if args.mint:
        if cfg['mint'] and args.mint!=cfg['mint']:raise SystemExit('An active mint already exists. Refusing replacement.')
        if network.result()!='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d':raise SystemExit('Wrong cluster')
        mint,curveinfo=accounts.result()['value']
        if not mint or mint['owner'] not in ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']:raise SystemExit('Invalid token account')
        info=mint['data']['parsed']
        if info['type']!='mint' or not info['info']['isInitialized'] or int(info['info']['supply'])<1:raise SystemExit('No active token supply')
        is_pump=bool(curveinfo and curveinfo['owner']==str(pump))
        if not is_pump:raise SystemExit('Missing Pump curve for mint')
        cfg.update(mint=str(key),curve=str(curve),decimals=info['info']['decimals'])
    if args.x:
        import re
        if not re.fullmatch('[A-Za-z0-9_]{1,15}',args.x):raise SystemExit('Invalid handle')
        cfg['x']=args.x
    cfg['revision']+=1
    print(json.dumps(cfg))
    if args.check:return
    body=dict(branch='oracle',message='Publish verified market settings',sha=current['sha'],content=base64.b64encode((json.dumps(cfg)+'\n').encode()).decode())
    subprocess.run(['gh','api',url,'-X','PUT','--input','-','--silent'],input=json.dumps(body).encode(),check=True)
    print('Published to oracle. No transfer was authorized.',flush=True)
    subprocess.run(['gh','workflow','run','observer.yml','--ref','main','--repo','cianmanrun/Trent'],check=True)
if __name__=='__main__':main()
