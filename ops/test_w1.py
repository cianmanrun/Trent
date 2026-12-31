"""No mainnet requests. All signing tests use ephemeral keys and a stub transport."""
import base64
import json
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch

from solders.keypair import Keypair
import w1_engine as w


def meta(k,sign=False,write=False):
    return [str(k),sign,write]


class Operator(unittest.TestCase):
    def setUp(self):
        self.pair=Keypair()
        self.user=self.pair.pubkey()
        change=patch.object(w,'W1',self.user)
        change.start()
        self.addCleanup(change.stop)
        self.mint=Keypair().pubkey()
        self.base=w.ata(self.user,self.mint,w.TOKEN22)
        self.cfg=dict(wallet=str(self.user),mint=str(self.mint),decimals=6,token_program=str(w.TOKEN22),
                      tracking={'creator':str(w.sharing(self.mint)),'issuer':str(w.W2),'recipient':str(self.user),'shareBps':10000})
        self.j=w.Journal(':memory:',self.mint)
        self.addCleanup(self.j.db.close)

    def test_journal_isolation_and_legacy_resume(self):
        with tempfile.TemporaryDirectory() as path:
            root=Path(path)
            other=Keypair().pubkey()
            old=root/'w1-journal.sqlite'
            j=w.Journal(old,self.mint)
            j.stage('a','buy',100,5000000,9)
            self.assertEqual(w.journal_path(root,self.mint),old)
            with self.assertRaises(w.Halt):w.journal_path(root,other)
            j.finish('a',77)
            with self.assertRaises(w.Halt):w.journal_path(root,other)
            j.stage('b','burn',100,0,10)
            j.finish('b',78)
            j.db.close()
            new=w.journal_path(root,other)
            self.assertNotEqual(new,old)
            j=w.Journal(new,other)
            self.assertEqual(j.state(),(0,0,0))
            j.db.close()
            self.assertEqual(w.journal_path(root,self.mint),old)

    def order(self):
        curve=w.pda(w.PUMP,b'bonding-curve',self.mint)
        keys=[meta(w.SYS)]*2+[meta(self.mint),meta(curve),meta(w.ata(curve,self.mint,w.TOKEN22)),
              meta(self.base,False,True),meta(self.user,True,True),meta(w.SYS),meta(w.TOKEN22),
              meta(w.SYS),meta(w.SYS),meta(w.PUMP)]+[meta(w.SYS)]*4
        return dict(programId=str(w.PUMP),data='66063d1201daebea'+w.struct.pack('<QQ',123,w.MIN).hex()+'0100',keys=keys)

    def test_conditional_standby(self):
        import threading
        import time
        import w1_standby as stand
        # Module-level W1 is intentionally the actual public key in standby.
        cfg=dict(self.cfg,curve=str(self.base),wallet=str(w.W1),revision=10)
        initial=dict(cfg,mint=None,revision=9)
        def encode(b):
            n=int.from_bytes(b,'big')
            result=''
            while n:
                n,j=divmod(n,58)
                result=stand.ALPHABET[j]+result
            return result
        def data(ticker):
            return encode(bytes.fromhex('d6904cec5f8b31b4')+
                b''.join(len(x).to_bytes(4,'little')+x for x in [b'Toly & Trent',ticker,b'uri'])+bytes(stand.W2))
        instruction=dict(accounts=[str(self.mint),None,str(self.base),None,None,str(stand.W2)],
                         programId=str(w.PUMP),data=data(b'TTMM'))
        actor=dict(pubkey=str(stand.W2),signer=True)
        tx=dict(version=1,slot=42,meta=dict(err=None),transaction=dict(signatures=['proof'],
             message=dict(accountKeys=[actor],instructions=[instruction])))
        def call(method,params=None):
            if method=='getTransaction':
                self.assertEqual(params[1]['maxSupportedTransactionVersion'],1)
                self.assertEqual(params[1]['commitment'],'finalized')
            return {'getSignaturesForAddress':[dict(signature='proof',slot=42,err=None,confirmationStatus='finalized')],
                    'getTransaction':tx,'getGenesisHash':w.GENESIS,'getSlot':41}[method]
        self.assertEqual(stand.creation_proof(cfg,41,call),'proof')
        self.assertIsNone(stand.creation_proof(cfg,42,call))
        actor['signer']=False
        self.assertIsNone(stand.creation_proof(cfg,41,call))
        actor['signer']=True
        instruction['data']=data(b'TT')
        with self.assertRaises(w.Halt):
            stand.matches_create(tx,cfg)
        instruction['data']=data(b'TTMM')
        with tempfile.TemporaryDirectory() as root, patch.object(stand,'verify_release') as verify:
            stamp=time.time()
            with patch.object(stand,'W1',self.user):stand.announce(root,cfg)
            stop=threading.Event()
            def run(releases):
                with patch.object(stand,'W1',self.user):return stand.wait_for_mint(root,initial,stop,lambda s:None,stamp,time.monotonic()+3,call,iter(releases).__next__)
            self.assertEqual(run([initial,cfg]),cfg)
            verify.assert_called_once_with(cfg,call)
            with self.assertRaises(w.Halt):
                run([initial,dict(cfg,mint=str(w.W2))])
            stop.set()
            with self.assertRaises(w.Halt):
                run([initial,cfg])
            self.assertEqual(verify.call_count,1)

    def test_automatic_budget_tracks_rewards_only(self):
        session=w.Session(self.cfg,self.j,None,None,lambda:True,lambda *a:self.fail())
        with patch.object(w,'claim_plan',return_value=[]),patch.object(w,'funds',return_value=(900_000_000,0,False)), \
             patch.object(w,'deposits',side_effect=[(0,None),(100_000_000,'a'),(100_000_000,'a'),(150_000_000,'b')]), \
             patch.object(w,'verify_release',return_value=(self.mint,w.TOKEN22,6)), \
             patch.object(w,'quote',side_effect=OSError) as quote:
            self.assertEqual(session.tick(),'awaiting funding')
            with self.assertRaises(OSError):session.tick()
            quote.assert_called_with(self.mint,100_000_000)
            self.j.stage('old','buy',100,100_000_000,1)
            self.j.finish('old',5)
            self.j.stage('burn','burn',100,0,1)
            self.j.finish('burn',6)
            with patch.object(w.time,'time',return_value=9999999999):
                self.assertEqual(session.tick(),'awaiting funding')
                with self.assertRaises(OSError):session.tick()
                quote.assert_called_with(self.mint,50_000_000)
            self.assertEqual(quote.call_count,2)

    def test_budget_and_buffer(self):
        self.assertEqual(w.budget(10**9,10**9,10**9),w.MAX)
        self.assertEqual(w.budget(w.MIN+w.CUSHION+w.EXTRA-1,w.MAX,w.MAX),0)
        self.assertEqual(w.budget(w.MAX,w.MIN-1,w.MAX),0)

    def test_reject_foreign_spend(self):
        self.assertEqual(w.checked_buy([self.order()],self.mint,w.TOKEN22,w.MIN)[1],123)
        for index in (2,5,6):
            order=self.order()
            order['keys'][index]=meta(w.W2)
            with self.assertRaises(w.Halt):
                w.checked_buy([order],self.mint,w.TOKEN22,w.MIN)
        malicious=dict(programId=str(w.SYS),data='02000000'+w.struct.pack('<Q',w.MIN).hex(),
                       keys=[meta(self.user,True,True),meta(w.W2,False,True)])
        with self.assertRaises(w.Halt):
            w.checked_buy([malicious,self.order()],self.mint,w.TOKEN22,w.MIN)
        with self.assertRaises(w.Halt):
            w.checked_buy([self.order(),self.order()],self.mint,w.TOKEN22,w.MIN)
        self.cfg['tracking']['creator']=str(self.user)
        with self.assertRaises(w.Halt):
            w.Session(self.cfg,self.j,w.MIN,None,None)

    def test_distribution_only(self):
        mint=self.mint
        config,curve,*_=w.claim_keys(mint)
        raw=(bytes.fromhex('e445a52e51cb9a1da537817004b3ca28')+bytes(8)+bytes(mint)+bytes(curve)+
             bytes(config)+bytes(w.W2)+w.struct.pack('<I',1)+bytes(self.user)+w.struct.pack('<HQ',10000,8000000)+bytes(w.WSOL))
        ix=dict(programId=str(w.PUMP),data='event')
        tx=dict(meta=dict(err=None,preBalances=[0,100],postBalances=[0,7900100],
                        innerInstructions=[dict(instructions=[ix])]),
                transaction=dict(message=dict(accountKeys=[dict(pubkey=str(w.W2)),dict(pubkey=str(self.user))])))
        with patch('w1_standby.decoded',return_value=raw):
            self.assertEqual(w.payout(tx,mint),7900000)
            self.assertEqual(w.payout(tx,w.W2),0)
            tx['meta']['postBalances'][1]=90000100
            self.assertEqual(w.payout(tx,mint),8000000)
            ix['programId']=str(w.SYS)
            self.assertEqual(w.payout(tx,mint),0)
        tx['meta']['innerInstructions']=[]
        self.assertEqual(w.payout(tx,mint),0)

    def test_claim_cycle(self):
        from w1_standby import ALPHABET
        config,curve,pool,vault,auth,wrapped=w.claim_keys(self.mint)
        split=(bytes.fromhex('d84a0900388c5d4b000101')+bytes(self.mint)+bytes(w.W2)
               +bytes([1])+w.struct.pack('<I',1)+bytes(self.user)+w.struct.pack('<H',10000))
        raw=bytearray(133)
        raw[:8]=bytes.fromhex('17b7f83760d8ac60')
        raw[49:81]=bytes(config)
        def account(owner,data):return dict(owner=str(owner),data=[base64.b64encode(data).decode()])
        def state(*args):return dict(value=[account(w.FEES,split),account(w.PUMP,raw),None,None,None])
        self.assertEqual(w.claim_plan(self.mint,state),[])
        raw[125:133]=w.struct.pack('<Q',10_000_000)
        ixs=w.claim_plan(self.mint,state)
        self.assertEqual(len(ixs),2)
        self.assertEqual(ixs[-1].accounts[-1].pubkey,self.user)
        pay=bytes.fromhex('e445a52e51cb9a1da537817004b3ca28')+bytes(8)+bytes(self.mint)+bytes(curve)+bytes(config)+bytes(w.W2)+split[76:]+w.struct.pack('<Q',10000000)+bytes(w.WSOL)
        num=int.from_bytes(pay,'big')
        encoded=''
        while num:
            num,n=divmod(num,58)
            encoded=ALPHABET[n]+encoded
        sent=[]
        def call(m,p):
            if m=='getLatestBlockhash':return dict(value=dict(blockhash=str(w.Hash.default()),lastValidBlockHeight=200))
            if m=='getMultipleAccounts':
                if len(p[0])==5:return state()
                return dict(context=dict(slot=2),value=[dict(lamports=20_000_000),None])
            if m=='simulateTransaction':
                return dict(value=dict(err=None,accounts=[dict(lamports=29995000),None]))
            if m=='sendTransaction':
                tx=w.VersionedTransaction.from_bytes(base64.b64decode(p[0]))
                self.assertEqual(tx.verify_with_results(),[True])
                sent.append(str(tx.signatures[0]))
                return sent[0]
            if m=='getSignatureStatuses':return dict(value=[dict(confirmationStatus='finalized',err=None,slot=3)])
            if m=='getSignaturesForAddress':
                if not sent or p[1].get('until')==sent[0]:return []
                return [dict(signature=sent[0],confirmationStatus='finalized',err=None,slot=3)]
            if m=='getTransaction':
                return dict(transaction=dict(signatures=sent,message=dict(accountKeys=[dict(pubkey=str(self.user),signer=True)])),
                    slot=3,meta=dict(err=None,preBalances=[20000000],postBalances=[29995000],preTokenBalances=[],postTokenBalances=[],
                    innerInstructions=[dict(instructions=[dict(programId=str(w.PUMP),data=encoded)])]))
            raise AssertionError(m)
        with patch.object(w,'verify_release',return_value=(self.mint,w.TOKEN22,6)),patch.object(w,'funds',return_value=(20000000,0,False)):
            session=w.Session(self.cfg,self.j,None,lambda msg:w.VersionedTransaction(msg,[self.pair]),lambda:True,call)
            self.assertTrue(session.tick().startswith('Submitted claim'))
            self.assertTrue(session.tick().startswith('Finalized claim'))
            total,cursor=w.deposits(0,None,call,self.mint)
            self.assertEqual(total,9995000)
            self.assertEqual(w.deposits(total,cursor,call,self.mint),(total,cursor))
            self.assertEqual(len(sent),1)
        self.assertIsNone(w.preflight(ixs,self.mint,w.TOKEN22,0,0,lambda m,p:dict(value=dict(err='failed')) if m=='simulateTransaction' else call(m,p),claim=True))

    def test_sharing_scope(self):
        b=bytearray(bytes.fromhex('d84a0900388c5d4b000101')+bytes(self.mint)+bytes(w.W2)
                    +bytes([1])+w.struct.pack('<I',1)+bytes(self.user)+w.struct.pack('<H',10000))
        def acc():return dict(owner=str(w.FEES),data=[base64.b64encode(b).decode()])
        w.check_split(self.mint,acc())
        for index in (0,10,11,75,76,80,112):
            b[index]^=1
            with self.assertRaises(w.Halt):w.check_split(self.mint,acc())
            b[index]^=1
        with self.assertRaises(w.Halt):w.check_split(self.mint,dict(acc(),owner=str(w.SYS)))

    def test_per_order_limit_and_preview_retry_boundary(self):
        self.assertEqual(w.budget(5*10**9,2*10**9,500000000),200000000)
        self.assertEqual(w.budget(5*10**9,17000000,w.MAX),17000000)
        with self.assertRaises(w.Halt):
            w.checked_buy([self.order()],self.mint,w.TOKEN22,200000001)
        with self.assertRaises(w.StalePreview):
            w.check_simulation('BlockhashNotFound',[],False)
        for program,code in [(w.PUMP,6002),(w.SWAP,6004)]:
            ixs=[w.Instruction(program,b'',[])]
            err={'InstructionError':[0,{'Custom':code}]}
            with self.assertRaises(w.StalePreview):w.check_simulation(err,ixs,True)
            with self.assertRaises(w.Halt):w.check_simulation(err,ixs,False)
            with self.assertRaises(w.Halt):w.check_simulation(err,[],True)
            with self.assertRaises(w.Halt):w.check_simulation(err,[w.Instruction(w.SPL,b'',[])],True)
        with self.assertRaises(w.Halt):w.check_simulation('InsufficientFundsForFee',[],True)

    def test_declined_or_mismatched_approval(self):
        with patch.object(w,'verify_release',return_value=(self.mint,w.TOKEN22,6)), \
             patch.object(w,'funds',return_value=(w.MAX,0,False)), \
             patch.object(w,'deposits',return_value=(w.MAX,'fund')), \
             patch.object(w,'quote',return_value=[self.order()]), \
             patch.object(w,'preflight',return_value=(w.MessageV0.default(),120)):
            with self.assertRaises(w.Halt):
                w.Session(self.cfg,self.j,w.MIN,lambda msg:None,lambda:True,lambda *args:self.fail()).tick()
            self.assertEqual(self.j.db.execute('SELECT COUNT(*) FROM tx').fetchone()[0],0)

    def test_manual_w1_activity_is_not_automatically_burned(self):
        with patch.object(w,'funds',return_value=(w.MAX,123,False)):
            with self.assertRaisesRegex(w.Halt,'unmatched'):
                w.Session(self.cfg,self.j,w.MIN,None,lambda:True,lambda *args:self.fail()).tick()

    @unittest.skipUnless(__import__('sys').platform.startswith('linux'),'Linux local Solana bank')
    def test_exact_engine_burn_in_litesvm(self):
        import subprocess,sys
        for program in [w.SPL,w.TOKEN22]:
            ixs=w.checked_burn(self.mint,program,6,12000007)
            msg=w.MessageV0.try_compile(self.user,ixs,[],w.Hash.default())
            tx=w.VersionedTransaction(msg,[self.pair])
            result=subprocess.check_output([sys.executable,str(Path(__file__).with_name('burn_bank.py')),
                str(program),str(self.user),str(self.mint),str(w.ata(self.user,self.mint,program)),
                base64.b64encode(bytes(tx)).decode()])
            self.assertEqual(json.loads(result),{'balance':0,'supply':0})

    def test_unknown_submission_survives_restart(self):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'state.db'
            j=w.Journal(path,self.mint)
            j.stage('sig','buy',123,w.MIN,12345)
            j.db.close()
            j=w.Journal(path,self.mint)
            self.assertIn('Waiting',j.reconcile(lambda m,p:{'value':[None]} if m=='getSignatureStatuses' else 1))
            with self.assertRaises(w.Halt):
                j.reconcile(lambda m,p:{'value':[None]} if m=='getSignatureStatuses' else 12346)
            with self.assertRaises(w.sqlite3.IntegrityError):
                j.stage('different','buy',123,w.MIN,12345)
            j.db.close()

    def test_buy_finalize_burn_finalize(self):
        sent=[]
        held=0
        def acct(n):
            raw=bytearray(165)
            raw[:64]=bytes(self.mint)+bytes(self.user)
            raw[64:72]=n.to_bytes(8,'little')
            raw[108]=1
            return dict(owner=str(w.TOKEN22),data=[base64.b64encode(raw).decode(),'base64'])
        def rpc(m,p):
            nonlocal held
            if m=='getLatestBlockhash':
                return dict(value=dict(blockhash=str(w.Hash.default()),lastValidBlockHeight=200))
            if m=='getMultipleAccounts':
                return dict(context=dict(slot=10),value=[dict(lamports=w.MAX),acct(held)])
            if m=='simulateTransaction':
                return dict(value=dict(err=None,accounts=[dict(lamports=w.MAX-(5000 if held else w.MIN)),acct(0 if held else 123)]))
            if m=='sendTransaction':
                tx=w.VersionedTransaction.from_bytes(base64.b64decode(p[0]))
                self.assertEqual(tx.verify_with_results(),[True])
                self.assertEqual(tx.message.account_keys[0],self.user)
                self.assertFalse(p[1]['skipPreflight'])
                sent.append(tx)
                return str(tx.signatures[0])
            if m=='getSignatureStatuses':
                return dict(value=[dict(slot=11,confirmationStatus='finalized',err=None)])
            if m=='getTransaction':
                pre=held
                held=0 if pre else 123
                def balance(n):
                    return [dict(owner=str(self.user),mint=str(self.mint),uiTokenAmount=dict(amount=str(n)))]
                return dict(slot=11,transaction=dict(signatures=[p[0]],message=dict(
                    accountKeys=[dict(pubkey=str(self.user),signer=True)],instructions=[dict(parsed=dict(type='burnChecked' if pre else 'buy'))])),
                    meta=dict(err=None,preBalances=[w.MAX],postBalances=[w.MAX-(5000 if pre else w.MIN)],
                    preTokenBalances=balance(pre),postTokenBalances=balance(held)))
            raise AssertionError(m)
        with patch.object(w,'verify_release',return_value=(self.mint,w.TOKEN22,6)), \
             patch.object(w,'funds',side_effect=lambda *a:(w.MAX,held,False)), \
             patch.object(w,'deposits',return_value=(w.MAX,'fund')), \
             patch.object(w,'quote',return_value=[self.order()]):
            signer=lambda msg:w.VersionedTransaction(msg,[self.pair])
            session=w.Session(self.cfg,self.j,w.MIN,signer,lambda:True,rpc)
            for status in ['Submitted buy','Finalized buy','Submitted burn','Finalized burn','budget complete']:
                self.assertTrue(session.tick().startswith(status))
            self.assertEqual(len(sent),2)
            self.assertEqual(self.j.state()[:2],(0,w.MIN))
            self.assertEqual(bytes(sent[1].message.instructions[0].data),w.struct.pack('<BQB',15,123,6))
            session.active=lambda:False
            with self.assertRaises(w.Halt):
                session.tick()


if __name__=='__main__':
    unittest.main()
