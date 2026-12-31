"""Local, single-reserve execution. No private key, web server or remote command interface."""
import base64
import json
import os
from pathlib import Path
import sqlite3
import struct
import subprocess
import time
import urllib.request
from solders.pubkey import Pubkey
from solders.instruction import Instruction, AccountMeta
from solders.message import MessageV0
from solders.hash import Hash
from solders.transaction import VersionedTransaction
from solders.signature import Signature

P = Pubkey.from_string
W1 = P('56aF6HAtTMFYdccVjgjNfWMkLYGcc6kvNm7EMQkJQWBC')
W2 = P('Cj2xZPNrcULHUMmBWjrRvBi3NXCcs8obUE2Sk9TQSnaL')
PUMP = P('6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P')
SWAP = P('pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA')
SPL = P('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
TOKEN22 = P('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
WSOL = P('So11111111111111111111111111111111111111112')
SYS = Pubkey.default()
ATA = P('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
RPC = 'https://solana-rpc.publicnode.com'
MIN, MAX, GAP = 5_000_000, 500_000_000, 2
CUSHION, EXTRA, FEE = 10_000_000, 6_000_000, 10_000
FINAL = {'commitment':'finalized'}


class Halt(Exception):
    """A check failed. The operator must review before resuming."""


def require(ok, reason):
    if not ok:
        raise Halt(reason)


def rpc(method, params=None):
    body = json.dumps(dict(jsonrpc='2.0',id=1,method=method,params=params or [])).encode()
    req = urllib.request.Request(RPC,body,{'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=9) as response:
        result = json.load(response)
    if 'error' in result or 'result' not in result:
        raise OSError('RPC unavailable: '+method)
    return result['result']


def public_release():
    with urllib.request.urlopen('https://pogzvrauvophhmeqxhsj.supabase.co/functions/v1/trent-head',timeout=7) as f:
        row = json.load(f)
    sha = row['git_commit']
    require(len(sha)==40 and all(c in '0123456789abcdef' for c in sha),'Invalid release reference')
    with urllib.request.urlopen('https://raw.githubusercontent.com/cianmanrun/Trent/'+sha+'/config.json',timeout=7) as f:
        cfg = json.load(f)
    require(cfg['wallet']==str(W1) and cfg['revision']==row['revision'] and cfg['version']==1,'Wrong release')
    return cfg


def pda(program,*seeds):
    return Pubkey.find_program_address([bytes(s) for s in seeds],program)[0]


def ata(owner,mint,program):
    return pda(ATA,owner,program,mint)


def verify_release(cfg, call=rpc):
    require(cfg.get('mint') and cfg['wallet']==str(W1),'No active TTMM release')
    require(call('getGenesisHash')==GENESIS,'Wrong network')
    mint = P(cfg['mint'])
    curve = pda(PUMP,b'bonding-curve',mint)
    require(str(curve)==cfg['curve'] and mint not in (WSOL,W1,SYS),'Wrong curve or mint')
    m,c = call('getMultipleAccounts',[[str(mint),str(curve)],dict(FINAL,encoding='base64')])['value']
    require(m and c and c['owner']==str(PUMP) and P(m['owner']) in (SPL,TOKEN22),'Mint not finalized')
    raw,data = [base64.b64decode(x['data'][0]) for x in (m,c)]
    require(len(raw)>=82 and raw[45]==1 and raw[44]==cfg['decimals'] and int.from_bytes(raw[36:44],'little')>0,'Invalid supply')
    require(len(data)>=115 and data[:8].hex()=='17b7f83760d8ac60' and data[49:81]==bytes(P(cfg['tracking']['creator'])),'Unexpected creator')
    require(data[83:115] in (bytes(WSOL),bytes(SYS)),'Only SOL pairs supported')
    return mint, P(m['owner']), raw[44]


def quote(mint,limit):
    file = Path(__file__).resolve().with_name('w1_quote.cjs')
    env = {k:v for k,v in os.environ.items() if k.upper() in ('PATH','SYSTEMROOT','TEMP','TMP','WINDIR','HOME','USERPROFILE')}
    env['SOLANA_RPC'] = RPC
    result = subprocess.run(['node',str(file),str(mint),str(limit)],cwd=file.parent,env=env,
                            capture_output=True,check=True,timeout=24)
    return json.loads(result.stdout)


def checked_buy(raw,mint,program,limit):
    require(program in (SPL,TOKEN22) and MIN<=limit<=MAX and 1<=len(raw)<=6,'Unsupported buy')
    base = ata(W1,mint,program)
    wrapped = ata(W1,WSOL,SPL)
    curve = pda(PUMP,b'bonding-curve',mint)
    pool = pda(SWAP,b'pool',bytes(2),pda(PUMP,b'pool-authority',mint),mint,WSOL)
    steps,ixs = [],[]
    wrapped_amount = None
    for row in raw:
        pid = P(row['programId'])
        data = bytes.fromhex(row['data'])
        keys = [AccountMeta(P(k),s,w) for k,s,w in row['keys']]
        a = [k.pubkey for k in keys]
        require(all(not k.is_signer or k.pubkey==W1 for k in keys),'Other signer')
        require(W1 not in a or any(k.is_signer for k in keys),'Unexpected authority')
        if pid==ATA:
            require(data==b'\x01' and len(a)==6,'Only idempotent ATA creation')
            if a==[W1,base,W1,mint,SYS,program]:
                steps.append('base')
            elif a==[W1,wrapped,W1,WSOL,SYS,SPL]:
                steps.append('wrap')
            else:
                raise Halt('Foreign token account')
        elif pid==SYS:
            require(a==[W1,wrapped] and len(data)==12 and data[:4]==b'\x02\0\0\0','Not an own WSOL wrap')
            wrapped_amount = int.from_bytes(data[4:],'little')
            steps.append('deposit')
        elif pid==SPL:
            if data==b'\x11' and a==[wrapped]:
                steps.append('sync')
            elif data==b'\x09' and a==[wrapped,W1,W1]:
                steps.append('close')
            else:
                raise Halt('Unexpected token instruction')
        elif pid in (PUMP,SWAP):
            require(data[:8].hex()=='66063d1201daebea' and data[24:] in (b'\x01',b'\x01\0'),'Unsupported order type')
            units,cost = struct.unpack('<QQ',data[8:24])
            require(units>0 and limit-2<=cost<=limit,'Buy exceeds approved quote or has no output')
            if pid==PUMP:
                require(len(a)>=16 and a[2:9]==[mint,curve,ata(curve,mint,program),base,W1,SYS,program] and a[11]==PUMP,'Wrong curve buy')
                steps.append('pump')
            else:
                require(len(a)>=22 and a[:2]==[pool,W1] and a[3:7]==[mint,WSOL,base,wrapped] and
                        a[11:15]==[program,SPL,SYS,ATA] and a[16]==SWAP and cost==wrapped_amount,'Wrong swap')
                steps.append('swap')
        else:
            raise Halt('Unsupported program')
        ixs.append(Instruction(pid,data,keys))
    require(steps in (['pump'],['base','pump'],['wrap','deposit','sync','swap','close'],
                       ['wrap','deposit','sync','base','swap','close']),'Unexpected instruction sequence')
    return ixs,units


def checked_burn(mint,program,decimals,units):
    require(0<units<2**64 and program in (SPL,TOKEN22) and mint!=WSOL,'Invalid burn')
    return [Instruction(program,struct.pack('<BQB',15,units,decimals),[
        AccountMeta(ata(W1,mint,program),False,True),AccountMeta(mint,False,True),AccountMeta(W1,True,False)])]


def account_units(account,mint,program):
    if account is None:
        return 0
    raw = base64.b64decode(account['data'][0])
    require(account['owner']==str(program) and len(raw)>=165 and raw[:64]==bytes(mint)+bytes(W1)
            and raw[108]==1 and raw[72:76]==bytes(4) and raw[129:133]==bytes(4),'Unsafe token account')
    return int.from_bytes(raw[64:72],'little')


def funds(mint,program,call=rpc):
    result=call('getMultipleAccounts',[[str(W1),str(ata(W1,mint,program)),str(ata(W1,WSOL,SPL))],
                                       dict(FINAL,encoding='base64')])
    user,base,wrapped=result['value']
    require(not user or (user['owner']==str(SYS) and not user['executable'] and not user['data'][0]),'Invalid W1 system account')
    return (user or {}).get('lamports',0),account_units(base,mint,program),wrapped is not None


def budget(balance,remaining,ceiling):
    n = min(balance-CUSHION-EXTRA,remaining,ceiling,MAX)
    return n if n>=MIN else 0


def preflight(ixs,mint,program,units,limit,call=rpc,held=0):
    validity = call('getLatestBlockhash',[FINAL])['value']
    msg = MessageV0.try_compile(W1,ixs,[],Hash.from_string(validity['blockhash']))
    require(msg.header.num_required_signatures==1 and msg.account_keys[0]==W1 and not msg.address_table_lookups,'Invalid message')
    tx = VersionedTransaction.populate(msg,[Signature.default()])
    require(len(bytes(tx))<=1232,'Transaction too large')
    addresses=[str(W1),str(ata(W1,mint,program))]
    before = call('getMultipleAccounts',[addresses,dict(FINAL,encoding='base64')])
    user,base = before['value']
    require(user is not None and account_units(base,mint,program)==held,'W1 inventory changed')
    opts=dict(FINAL,encoding='base64',sigVerify=False,minContextSlot=before['context']['slot'],
              accounts={'encoding':'base64','addresses':addresses})
    dry = call('simulateTransaction',[base64.b64encode(bytes(tx)).decode(),opts])['value']
    require(dry['err'] is None,'Simulation failed. No transaction sent.')
    after,out=dry['accounts']
    debit=user['lamports']-after['lamports']
    require(0<debit<=limit+(EXTRA if limit else FEE) and after['lamports']>=(CUSHION if limit else 0),'Unexpected SOL debit')
    require(account_units(out,mint,program)==(held+units if limit else 0),'Token delta mismatch')
    return msg,validity['lastValidBlockHeight']

class Journal:
    """Only public transaction identifiers. Never persist signed payloads."""
    def __init__(self,path,mint):
        self.db=sqlite3.connect(path,timeout=2)
        self.db.execute('PRAGMA synchronous=FULL')
        self.db.execute("""CREATE TABLE IF NOT EXISTS tx (
          sig TEXT PRIMARY KEY, mint TEXT NOT NULL, kind TEXT NOT NULL, units TEXT NOT NULL,
          ceiling INTEGER NOT NULL, height INTEGER NOT NULL, submitted INTEGER NOT NULL,
          finalized INTEGER, error TEXT
        )""")
        self.db.execute('CREATE UNIQUE INDEX IF NOT EXISTS inflight ON tx((1)) WHERE finalized IS NULL')
        require(not self.db.execute('SELECT 1 FROM tx WHERE mint != ?',(str(mint),)).fetchone(),'Another mint in journal')
        self.mint=str(mint)

    def stage(self,sig,kind,units,ceiling,height):
        require(kind in ('buy','burn') and type(units) is int and units>0,'Not a W1 action')
        with self.db:
            self.db.execute('INSERT INTO tx VALUES (?,?,?,?,?,?,?,NULL,NULL)',
                            (sig,self.mint,kind,str(units),ceiling,height,int(time.time())))

    def state(self):
        pending,used,last=0,0,0
        for action,units,limit,t in self.db.execute('SELECT kind,units,ceiling,submitted FROM tx WHERE finalized IS NOT NULL AND error IS NULL'):
            if action=='buy':
                pending+=int(units)
                used+=limit
                last=max(last,t)
            if action=='burn':
                pending-=int(units)
        require(pending>=0,'Unexpected burn balance')
        return pending,used,last

    def finish(self,sig,slot,error=None):
        with self.db:
            self.db.execute('UPDATE tx SET finalized=?,error=? WHERE sig=? AND finalized IS NULL',(slot,error,sig))

    def reconcile(self,call=rpc):
        row=self.db.execute('SELECT sig,kind,units,ceiling,height FROM tx WHERE finalized IS NULL').fetchone()
        if not row:
            return
        sig,kind,units,limit,height=row
        r=call('getSignatureStatuses',[[sig],dict(searchTransactionHistory=True)])['value'][0]
        if not r:
            require(call('getBlockHeight',[FINAL])<=height,'Unresolved signature. Review before resuming: '+sig)
            return 'Waiting for receipt '+sig
        if r['confirmationStatus']!='finalized':
            return 'Confirming '+kind+' '+sig
        if r['err'] is not None:
            self.finish(sig,r['slot'],'failed')
            raise Halt('Transaction failed. Review '+sig)
        tx=call('getTransaction',[sig,dict(FINAL,encoding='jsonParsed',maxSupportedTransactionVersion=1)])
        if not tx:
            return 'Waiting for transaction data '+sig
        meta=tx['meta']
        msg=tx['transaction']['message']
        require(tx['slot']==r['slot'] and tx['transaction']['signatures']==[sig] and meta['err'] is None
                and msg['accountKeys'][0]['pubkey']==str(W1) and msg['accountKeys'][0]['signer'],'Receipt mismatch')
        def balance(key):
            return sum(int(t['uiTokenAmount']['amount']) for t in meta[key]
                       if t.get('owner')==str(W1) and t['mint']==self.mint)
        delta=balance('postTokenBalances')-balance('preTokenBalances')
        debit=meta['preBalances'][0]-meta['postBalances'][0]
        require(delta==int(units)*dict(buy=1,burn=-1)[kind],'Unmatched inventory: '+sig)
        if kind=='buy':
            require(0<debit<=limit+EXTRA,'Unexpected confirmed cost')
        elif kind=='burn':
            require(0<debit<=FEE and len(msg['instructions'])==1 and
                    msg['instructions'][0]['parsed']['type']=='burnChecked','Unexpected burn receipt')
        else:
            raise Halt('Unexpected action')
        self.finish(sig,r['slot'])
        return 'Finalized '+kind+' '+sig


BATCH = 250_000_000


def marked_value(mint,units,call=rpc):
    curve=pda(PUMP,b'bonding-curve',mint)
    result=call('getAccountInfo',[str(curve),dict(FINAL,encoding='base64')])['value']
    require(result and result['owner']==str(PUMP),'No price yet')
    data=base64.b64decode(result['data'][0])
    require(data[:8].hex()=='17b7f83760d8ac60','Bad curve')
    if not data[48]:
        base,price=struct.unpack_from('<QQ',data,8)
    else:
        pool=pda(SWAP,b'pool',bytes(2),pda(PUMP,b'pool-authority',mint),mint,WSOL)
        result=call('getAccountInfo',[str(pool),dict(FINAL,encoding='base64')])['value']
        if not result:
            raise OSError('Waiting for canonical pool')
        raw=base64.b64decode(result['data'][0])
        require(result['owner']==str(SWAP) and raw[:8].hex()=='f19a6d0411b16dbc' and
                raw[43:107]==bytes(mint)+bytes(WSOL),'Wrong pool')
        keys=[str(Pubkey.from_bytes(raw[k:k+32])) for k in [139,171]]
        sides=call('getMultipleAccounts',[keys,dict(FINAL,encoding='base64')])['value']
        amounts=[]
        for asset,acc in zip((mint,WSOL),sides):
            b=base64.b64decode(acc['data'][0])
            require(acc['owner'] in (str(SPL),str(TOKEN22)) and b[:64]==bytes(asset)+bytes(pool),'Wrong pool vault')
            amounts.append(int.from_bytes(b[64:72],'little'))
        base,price=amounts
        # PumpSwap pool virtual quote reserves are signed i128 after the two mode flags.
        if len(raw)>=261:
            price+=int.from_bytes(raw[245:261],'little',signed=True)
    require(base>0 and price>0,'Empty pool')
    return units*price//base


def choose(balance,pending,used,last,cap,now,value=0):
    if pending and (value>=BATCH or cap-used<MIN):
        return ('burn',0) if balance>=FEE else ('need burn fee',0)
    if cap-used<MIN:
        return 'budget complete',0
    if now-last<GAP:
        return 'waiting',0
    limit=budget(balance,cap-used,MAX)
    return ('buy',limit) if limit else ('awaiting funding',0)


def funding_sources(root):
    """Read one optional public address at console startup. Never follow a remote list."""
    path=Path(root)/'w1-extra-funder.txt'
    if not path.exists():
        return (str(W2),)
    extra=P(path.read_text('ascii').strip())
    require(extra not in (W1,W2,SYS) and extra.is_on_curve(),'Invalid extra funding wallet')
    return (str(W2),str(extra))


def deposits(total,cursor,call=rpc,sources=None):
    # Only allow direct transfers signed by a locally approved source.
    allowed=frozenset(sources if sources is not None else (str(W2),))
    require(str(W2) in allowed and str(W1) not in allowed and len(allowed)<=2,'Invalid funding scope')
    seen=set()
    head=None
    before=None
    for _ in range(100):
        opts=dict(FINAL,limit=50)
        if cursor:
            opts['until']=cursor
        if before:
            opts['before']=before
        rows=call('getSignaturesForAddress',[str(W1),opts])
        if not rows:
            return total,head or cursor
        head=head or rows[0]['signature']
        for row in rows:
            require(row['confirmationStatus']=='finalized','Unfinalized funding history')
            sig=row['signature']
            if sig==cursor:
                return total,head
            if sig in seen:
                continue
            seen.add(sig)
            if row['err']:
                continue
            tx=call('getTransaction',[sig,dict(FINAL,encoding='jsonParsed',maxSupportedTransactionVersion=1)])
            if tx is None:
                raise OSError('Missing funding history')
            require(tx['transaction']['signatures'][0]==sig and tx['slot']==row['slot'] and
                    tx['meta']['err'] is None,'Funding receipt mismatch')
            msg=tx['transaction']['message']
            signers={a['pubkey'] for a in msg['accountKeys'] if a['signer']}
            if not signers.intersection(allowed):
                continue
            index=next((i for i,a in enumerate(msg['accountKeys']) if a['pubkey']==str(W1) and not a['signer']),None)
            if index is None:
                continue
            amount=0
            direct=0
            for ix in msg['instructions']:
                if ix['programId']!=str(SYS) or ix.get('parsed',{}).get('type')!='transfer':
                    continue
                info=ix['parsed']['info']
                if info['destination']!=str(W1):
                    continue
                n=info['lamports']
                require(type(n) is int and 0<=n<2**64,'Invalid transfer amount')
                direct+=n
                if info['source'] in allowed and info['source'] in signers:
                    amount+=n
            if amount>0 and tx['meta']['postBalances'][index]-tx['meta']['preBalances'][index]==direct:
                total+=amount
        if len(rows)<50:
            return total,head
        before=rows[-1]['signature']
    raise Halt('Funding history incomplete')


class Session:
    def __init__(self,cfg,journal,cap,authorize,active,call=rpc,*,sources=None):
        self.cfg=cfg
        self.journal=journal
        self.cap=cap
        self.authorize=authorize
        self.active=active
        self.call=call
        require(journal.mint==cfg['mint'] and cfg['wallet']==str(W1),'Unexpected release')
        require(cap is None or (type(cap)==int and MIN<=cap<=2**53-1),'Invalid approved cumulative ceiling')
        self.expires=time.monotonic()+86400
        require(cfg['tracking']['creator']==str(W2),'Creator mismatch. Expected W2.')
        self.sources=tuple(sources) if sources is not None else (str(W2),)
        self.deposit_cursor=None
        self.deposits=0

    def alive(self):
        require(self.active() and time.monotonic()<self.expires,'Authorization stopped or expired')

    def tick(self):
        self.alive()
        status=self.journal.reconcile(self.call)
        if status:
            return status
        pending,used,last=self.journal.state()
        mint=P(self.cfg['mint'])
        program=P(self.cfg['token_program'])
        decimals=self.cfg['decimals']
        balance,held,wrapped=funds(mint,program,self.call)
        require(held==pending,'W1 contains unmatched tokens. Review before trading.')
        open_budget=self.cap is None or self.cap-used>=MIN
        value=marked_value(mint,pending,self.call) if pending and open_budget else 0
        if balance>=CUSHION+EXTRA+MIN and value<BATCH and open_budget:
            self.deposits,self.deposit_cursor=deposits(self.deposits,self.deposit_cursor,self.call,self.sources)
        # An unrelated transfer can never enlarge the approved allowance. Reserve headroom
        # once against the smaller of verified unspent funding and actual balance.
        available=min(balance,max(0,self.deposits-used))
        # A deposit-funded session waits for the next transfer, even after the
        # current allowance is depleted. Never interpret a missing cap as infinity.
        cap=self.cap if self.cap is not None else used+max(MIN,available)
        kind,limit=choose(available,pending,used,last,cap,int(time.time()),value)
        if pending and value>=BATCH and balance>=FEE:
            kind,limit='burn',0
        if kind=='burn' and balance<FEE:
            return 'need burn fee'
        units=pending if kind=='burn' else 0
        if kind in ('waiting','budget complete','need burn fee'):
            return kind
        if kind=='awaiting funding':
            return kind
        require(verify_release(self.cfg,self.call)==(mint,program,decimals),'Changed token program')
        if kind=='burn':
            ixs=checked_burn(mint,program,decimals,units)
        elif kind=='buy':
            require(not wrapped,'W1 has a pre-existing WSOL account. Review before trading.')
            raw=quote(mint,limit)
            ixs,units=checked_buy(raw,mint,program,limit)
        msg,height=preflight(ixs,mint,program,units,limit,self.call,held=held)
        self.alive()
        signed=self.authorize(msg)
        require(isinstance(signed,VersionedTransaction) and bytes(signed.message)==bytes(msg)
                and signed.verify_with_results()==[True],'Approval failed')
        self.alive()
        sig=str(signed.signatures[0])
        self.journal.stage(sig,kind,units,limit,height)
        payload=base64.b64encode(bytes(signed)).decode()
        result=self.call('sendTransaction',[payload,dict(encoding='base64',skipPreflight=False,
                                                         preflightCommitment='finalized',maxRetries=2)])
        require(result==sig,'Uncertain submission. Check '+sig)
        return 'Submitted '+kind+' '+sig
