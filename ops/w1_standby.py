"""Read-only checks for the locally approved next release. No signer or broadcast."""
import json
import os
import time
import tempfile
from pathlib import Path

from w1_engine import payout_scope, FINAL, GENESIS, W1, W2, PUMP, Halt, require, public_release, rpc, verify_release

NAME='w1-release.json'
ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
CREATES={bytes.fromhex('181ec828051c0777'):7,bytes.fromhex('d6904cec5f8b31b4'):5}


def announce(folder,cfg):
    """The publisher can only leave a public mint notice. It cannot approve a session."""
    require(cfg['mint'] and cfg['wallet']==str(W1) and payout_scope(cfg),'Wrong creator')
    doc={k:cfg[k] for k in ('mint','revision','curve')}
    doc['published']=time.time()
    with tempfile.NamedTemporaryFile('w',dir=folder,delete=False,encoding='ascii') as f:
        json.dump(doc,f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name,Path(folder)/NAME)


def decoded(s):
    if not s or len(s)>1600:
        return b''
    num=0
    for ch in s:
        digit=ALPHABET.find(ch)
        if digit<0:
            return b''
        num=num*58+digit
    return bytes(len(s)-len(s.lstrip('1')))+num.to_bytes((num.bit_length()+7)//8,'big')


def matches_create(tx,cfg):
    """Check a successful, direct Pump create signed by W2 for the exact published mint."""
    if tx['meta']['err'] is not None:
        return False
    msg=tx['transaction']['message']
    if not any(a['pubkey']==str(W2) and a['signer'] for a in msg['accountKeys']):
        return False
    for ix in msg['instructions']:
        if ix['programId']!=str(PUMP):
            continue
        data=decoded(ix.get('data',''))
        user=CREATES.get(data[:8])
        a=ix.get('accounts',[])
        if not user or len(a)<=user or a[0]!=cfg['mint'] or a[2]!=cfg['curve'] or a[user]!=str(W2):
            continue
        pos=8
        fields=[]
        for _ in range(3):
            require(pos+4<=len(data),'Truncated creation data')
            length=int.from_bytes(data[pos:pos+4],'little')
            pos+=4
            require(pos+length<=len(data),'Bad creation data')
            fields.append(data[pos:pos+length])
            pos+=length
        require(fields[1]==b'TTMM' and data[pos:pos+32]==bytes(W2),'TTMM ticker or creator mismatch')
        return True
    return False


def creation_proof(cfg,after,call=rpc):
    # Search the creator, not the heavily traded mint. Never accept an older transaction.
    if cfg.get('creation'):
        sig=cfg['creation']
        tx=call('getTransaction',[sig,dict(FINAL,encoding='jsonParsed',maxSupportedTransactionVersion=1)])
        if not tx:raise OSError('Creation receipt unavailable')
        require(tx['slot']>after and tx['transaction']['signatures'][0]==sig and matches_create(tx,cfg),
                'Wrong creation receipt')
        return sig
    rows=call('getSignaturesForAddress',[str(W2),dict(FINAL,limit=64)])
    for row in rows:
        if row['slot']<=after:
            break
        if row['err'] or row.get('confirmationStatus')!='finalized':
            continue
        sig=row['signature']
        tx=call('getTransaction',[sig,dict(FINAL,encoding='jsonParsed',maxSupportedTransactionVersion=1)])
        if tx is None:
            raise OSError('Receipt unavailable')
        require(tx['slot']==row['slot'] and tx['transaction']['signatures'][0]==sig,'Invalid creation receipt')
        if matches_create(tx,cfg):
            return sig
    return None


def wait_for_mint(folder,initial,stop,send,approved,deadline,call=rpc,release=public_release):
    require(initial['mint'] is None and initial['wallet']==str(W1),'Not a prelaunch release')
    require(call('getGenesisHash')==GENESIS,'Wrong network')
    floor=call('getSlot',[FINAL])
    require(release()==initial,'Release changed while arming. Review again.')
    send('已预授权 · 等待本机发布 发行人签名创建的 TTMM。')
    pinned=None
    last=None
    while not stop.is_set() and time.monotonic()<deadline:
        try:
            path=Path(folder)/NAME
            if not path.exists():
                stop.wait(0.5)
                continue
            notice=json.loads(path.read_text('ascii'))
            if notice['published']<approved or notice['revision']<=initial['revision']:
                stop.wait(0.5)
                continue
            if pinned is None:
                pinned=notice
            require(pinned==notice,'Local mint notice changed')
            cfg=release()
            if cfg['revision']<notice['revision']:
                raise OSError('Waiting for public release')
            require(all(cfg[k]==notice[k] for k in ('mint','revision','curve')) and
                    payout_scope(cfg),'Release does not match this computer or W2')
            sig=creation_proof(cfg,floor,call)
            if sig:
                verify_release(cfg,call)
                require(not stop.is_set() and time.monotonic()<deadline,'Stopped')
                send('已核实 发行人主网建币记录 '+sig)
                return cfg
            message='等待 发行人的 TTMM 建币交易最终确认。尚未动用资金。'
        except OSError:
            message='等待主网或发布服务恢复。尚未动用资金。'
        if last!=message:
            last=message
            send(message)
        stop.wait(2)
    raise Halt('预授权已停止或过期。')
