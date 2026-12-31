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
W1 = P('2tUCxbL6RPZUtuxaRBjRQLSD6ETHq3mNoW2WFMY3bx6r')
W2 = P('6fPQCxC9Q4hy2pHJCupRbKfvqnymwftsCzvQqw4UPr2o')
PUMP = P('6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P')
SWAP = P('pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA')
SPL = P('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
TOKEN22 = P('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
WSOL = P('So11111111111111111111111111111111111111112')
SYS = Pubkey.default()
ATA = P('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
RPC = 'https://solana-rpc.publicnode.com'
MIN, MAX, GAP = 5_000_000, 200_000_000, 2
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


FEES=P('pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ')


def sharing(mint):
    return pda(FEES,b'sharing-config',mint)


def payout_scope(cfg):
    t=cfg['tracking']
    return (t.get('creator')==str(sharing(P(cfg['mint']))) and t.get('issuer')==str(W2)
            and t.get('recipient')==str(W1) and t.get('shareBps')==10000)


def check_split(mint,account):
    require(account and account['owner']==str(FEES),'Missing Pump fee sharing account')
    data=base64.b64decode(account['data'][0])
    require(len(data)>=114 and data[:8].hex()=='d84a0900388c5d4b' and data[10]==1
            and data[11:43]==bytes(mint) and data[75]==1 and data[76:80]==struct.pack('<I',1)
            and data[80:112]==bytes(W1) and data[112:114]==struct.pack('<H',10000),
            'Expected active, locked 100% Pump allocation to the TTMM reserve')


def verify_release(cfg, call=rpc):
    require(cfg.get('mint') and cfg['wallet']==str(W1),'No active TTMM release')
    require(call('getGenesisHash')==GENESIS,'Wrong network')
    mint = P(cfg['mint'])
    curve = pda(PUMP,b'bonding-curve',mint)
    require(str(curve)==cfg['curve'] and mint not in (WSOL,W1,SYS),'Wrong curve or mint')
    require(payout_scope(cfg),'Unexpected recipient, issuer or split')
    m,c,split = call('getMultipleAccounts',[[str(mint),str(curve),str(sharing(mint))],dict(FINAL,encoding='base64')])['value']
    check_split(mint,split)
    require(m and c and c['owner']==str(PUMP) and P(m['owner']) in (SPL,TOKEN22),'Mint not finalized')
    raw,data = [base64.b64decode(x['data'][0]) for x in (m,c)]
    require(len(raw)>=82 and raw[45]==1 and raw[44]==cfg['decimals'] and int.from_bytes(raw[36:44],'little')>0,'Invalid supply')
    require(len(data)>=115 and data[:8].hex()=='17b7f83760d8ac60' and data[49:81]==bytes(P(cfg['tracking']['creator'])),'Unexpected creator')
    require(data[83:115] in (bytes(WSOL),bytes(SYS)),'Only SOL pairs supported')
    return mint, P(m['owner']), raw[44]


def claim_keys(mint):
    config=sharing(mint)
    curve=pda(PUMP,b'bonding-curve',mint)
    pool=pda(SWAP,b'pool',bytes(2),pda(PUMP,b'pool-authority',mint),mint,WSOL)
    vault=pda(PUMP,b'creator-vault',config)
    authority=pda(SWAP,b'creator_vault',config)
    return config,curve,pool,vault,authority,ata(authority,WSOL,SPL)


def claim_instructions(mint,curve_due,pool_due,move):
    # All account metas derived locally, no external transaction payload.
    config,curve,pool,vault,auth,wrapped=claim_keys(mint)
    def event(pid):return pda(pid,b'__event_authority')
    def ix(pid,code,keys,writable,sign=False):
        return Instruction(pid,bytes.fromhex(code),[AccountMeta(k,sign and i==0,i in writable)
                                                  for i,k in enumerate(keys)])
    sweep='20f6bf3408c949ba'
    ixs=[]
    if curve_due:
        ixs.append(ix(PUMP,sweep,[W1,pda(PUMP,b'global'),mint,WSOL,SPL,ATA,SYS,curve,
            ata(curve,WSOL,SPL),vault,ata(vault,WSOL,SPL),event(PUMP),PUMP],{0,7,8,9,10},True))
    if pool_due:
        ixs.append(ix(SWAP,sweep,[W1,pda(SWAP,b'global_config'),pool,WSOL,SPL,ata(pool,WSOL,SPL),
            auth,wrapped,SYS,ATA,event(SWAP),SWAP],{0,2,5,7},True))
    if move or pool_due:
        ixs.append(ix(SWAP,'8b348655e4e56cf1',[WSOL,SPL,SYS,ATA,config,auth,wrapped,vault,
            event(SWAP),SWAP],{5,6,7}))
    ixs.append(ix(PUMP,'a572670079cef751',[mint,curve,config,vault,SYS,event(PUMP),PUMP,W1],{3,7}))
    return ixs


def claim_plan(mint,call):
    config,curve,pool,vault,auth,wrapped=claim_keys(mint)
    keys=[str(x) for x in (config,curve,pool,vault,wrapped)]
    split,c,p,v,a=call('getMultipleAccounts',[keys,dict(FINAL,encoding='base64')])['value']
    check_split(mint,split)
    def raw(acc,owner):
        require(acc and acc['owner']==str(owner),'Wrong fee account owner')
        return base64.b64decode(acc['data'][0])
    def amount(data,pos):return struct.unpack_from('<Q',data,pos)[0]
    b=raw(c,PUMP)
    require(len(b)>=133 and b[:8].hex()=='17b7f83760d8ac60' and b[49:81]==bytes(config)
            and b[83:115] in (bytes(WSOL),bytes(SYS)) and not b[124],'Unsupported Pump fee mode')
    curve_due=amount(b,125)
    pool_due=0
    if p:
        b=raw(p,SWAP)
        require(len(b)>=287 and b[:8].hex()=='f19a6d0411b16dbc' and b[43:107]==bytes(mint)+bytes(WSOL)
                and b[211:243]==bytes(config) and not b[270],'Unsupported PumpSwap fee mode')
        pool_due=amount(b,279)
    due=curve_due+pool_due
    if a and p and a['owner']==str(SPL):
        b=raw(a,SPL)
        require(len(b)>=165 and b[:64]==bytes(WSOL)+bytes(auth),'Wrong WSOL fee vault')
        due+=amount(b,64)
    if v:
        require(v['owner'] in (str(SYS),str(PUMP)),'Invalid native vault')
        due+=v['lamports']
    if due<MIN:
        return []
    return claim_instructions(mint,curve_due,pool_due,bool(p and a and a['owner']==str(SPL)))


def payout(tx,mint):
    # Count only a native Pump distribution CPI event for this exact split,
    # capped by the reserve balance increase. Anyone can trigger distribution.
    from w1_standby import decoded
    meta=tx['meta']
    msg=tx['transaction']['message']
    idx=next((i for i,k in enumerate(msg['accountKeys']) if k['pubkey']==str(W1)),None)
    if idx is None or meta['err'] is not None:return 0
    delta=meta['postBalances'][idx]-meta['preBalances'][idx]
    if delta<=0:return 0
    config,curve,_,vault,_,_=claim_keys(mint)
    total=0
    for group in meta.get('innerInstructions') or []:
        for ix in group['instructions']:
            if ix['programId']!=str(PUMP):continue
            b=decoded(ix.get('data',''))
            if (len(b)>=198 and b[:16].hex()=='e445a52e51cb9a1da537817004b3ca28'
                and b[24:120]==bytes(mint)+bytes(curve)+bytes(config)
                and b[152:190]==struct.pack('<I',1)+bytes(W1)+struct.pack('<H',10000)
                and b[198:230] in (b'',bytes(WSOL),bytes(SYS))):
                total+=struct.unpack_from('<Q',b,190)[0]
    return min(total,delta)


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


class StalePreview(Exception):
    """No signature was requested and no journal entry exists."""


def check_simulation(err,ixs,buy):
    if err is None:
        return
    if err=='BlockhashNotFound':
        raise StalePreview('BlockhashNotFound')
    detail=err.get('InstructionError') if isinstance(err,dict) else None
    if buy and isinstance(detail,list) and len(detail)==2:
        i,reason=detail
        if type(i)==int and 0<=i<len(ixs) and isinstance(reason,dict):
            pid=ixs[i].program_id
            allowed={PUMP:(6002,6042),SWAP:(6004,6040)}
            if reason.get('Custom') in allowed.get(pid,()):
                raise StalePreview('Slippage '+str(reason['Custom']))
    raise Halt('Simulation failed. No transaction sent. '+str(err)[:160])


def preflight(ixs,mint,program,units,limit,call=rpc,held=0,claim=False):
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
    if claim:
        if dry['err'] is not None:return None
        after,out=dry['accounts']
        require(account_units(out,mint,program)==held,'Unexpected claim inventory change')
        if after['lamports']-user['lamports']<MIN:return None
        return msg,validity['lastValidBlockHeight']
    check_simulation(dry['err'],ixs,limit>0)
    after,out=dry['accounts']
    debit=user['lamports']-after['lamports']
    require(0<debit<=limit+(EXTRA if limit else FEE) and after['lamports']>=(CUSHION if limit else 0),'Unexpected SOL debit')
    require(account_units(out,mint,program)==(held+units if limit else 0),'Token delta mismatch')
    return msg,validity['lastValidBlockHeight']

def journal_path(root,mint):
    """Reuse existing history and reject any unresolved prior release under the W1 lock."""
    name=str(P(str(mint)))
    dest=root/('w1-journal-'+name+'.sqlite')
    legacy=root/'w1-journal.sqlite'
    candidates=[]
    for path in root.glob('w1-journal*.sqlite'):
        db=sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)
        try:
            mints=list(db.execute('SELECT DISTINCT mint FROM tx'))
            require(len(mints)<=1,'Mixed reserve history')
            if not mints:
                continue
            prior=mints[0][0]
            require(path==legacy or path.name=='w1-journal-'+prior+'.sqlite','Misnamed reserve journal')
            if prior==name:
                candidates.append(path)
                continue
            require(not db.execute('SELECT 1 FROM tx WHERE finalized IS NULL OR error IS NOT NULL').fetchone(),
                    'Review unresolved transaction on previous mint')
            held=sum((1 if kind=='buy' else -1)*int(units) for kind,units in
                     db.execute("SELECT kind,units FROM tx WHERE kind IN ('buy','burn')"))
            require(held==0,'Review unmatched inventory on previous mint')
        finally:
            db.close()
    require(len(candidates)<=1,'Duplicate reserve journals')
    return candidates[0] if candidates else dest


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
        require(kind in ('buy','burn','claim') and type(units) is int and (units==0 if kind=='claim' else units>0),'Not a W1 action')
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
        require(delta==int(units)*dict(buy=1,burn=-1,claim=0)[kind],'Unmatched inventory: '+sig)
        if kind=='buy':
            require(0<debit<=limit+EXTRA,'Unexpected confirmed cost')
        elif kind=='claim':
            require(debit<0 and payout(tx,P(self.mint))>0,'Unverified distribution. Inspect '+sig)
        elif kind=='burn':
            require(0<debit<=FEE and len(msg['instructions'])==1 and
                    msg['instructions'][0]['parsed']['type']=='burnChecked','Unexpected burn receipt')
        else:
            raise Halt('Unexpected action')
        self.finish(sig,r['slot'])
        return 'Finalized '+kind+' '+sig


def deposits(total,cursor,call,mint):
    # Receipt-based funding also covers third-party distributions.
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
            total+=payout(tx,mint)
        if len(rows)<50:
            return total,head
        before=rows[-1]['signature']
    raise Halt('Funding history incomplete')


class Session:
    def __init__(self,cfg,journal,cap,authorize,active,call=rpc):
        self.cfg=cfg
        self.journal=journal
        self.cap=cap
        self.authorize=authorize
        self.active=active
        self.call=call
        require(journal.mint==cfg['mint'] and cfg['wallet']==str(W1),'Unexpected release')
        require(cap is None or (type(cap)==int and MIN<=cap<=2**53-1),'Invalid approved cumulative ceiling')
        self.expires=time.monotonic()+86400
        require(payout_scope(cfg),'Expected TTMM allocation')
        self.next_claim=0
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
        if pending:
            if balance<FEE:return 'need burn fee'
            kind,units,limit='burn',pending,0
        else:
            if self.cap is not None and self.cap-used<MIN:return 'budget complete'
            if balance<FEE:return 'need claim fee'
            if time.time()-last<GAP:return 'waiting'
            self.deposits,self.deposit_cursor=deposits(self.deposits,self.deposit_cursor,self.call,mint)
            allowance=min(self.deposits,self.cap) if self.cap is not None else self.deposits
            limit=budget(balance,allowance-used,MAX)
            if not limit:
                if time.monotonic()<self.next_claim:return 'awaiting funding'
                ixs=claim_plan(mint,self.call)
                if not ixs:return 'awaiting funding'
                kind,units='claim',0
            else:
                kind='buy'
        require(verify_release(self.cfg,self.call)==(mint,program,decimals),'Changed token program')
        if kind=='burn':
            ixs=checked_burn(mint,program,decimals,units)
        elif kind=='buy':
            require(not wrapped,'W1 has a pre-existing WSOL account. Review before trading.')
            raw=quote(mint,limit)
            ixs,units=checked_buy(raw,mint,program,limit)
        plan=preflight(ixs,mint,program,units,limit,self.call,held=held,claim=kind=='claim')
        if plan is None:
            self.next_claim=time.monotonic()+20
            return 'Claim simulation below minimum or rejected. No transaction sent. Retrying.'
        msg,height=plan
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
