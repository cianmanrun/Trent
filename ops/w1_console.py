"""Owner-operated Windows console. Opening this file never starts trading."""
import hashlib
import os
import queue
import re
import runpy
import threading
import time
import tkinter as tk
from tkinter import messagebox, ttk
from pathlib import Path
from solders.transaction import VersionedTransaction
import w1_engine as engine
from w1_standby import wait_for_mint

ROOT=Path(os.environ['LOCALAPPDATA'])/'Trent-Reserve'
PANEL_HASH='536817ebe7db358605608f0a52ad460431d208b04907f9fb06fb4f09eb6b1b98'


def read_ceiling(text):
    if not re.fullmatch(r'[0-9]{1,7}(?:\.[0-9]{1,9})?',text):
        raise engine.Halt('请输入以 SOL 计的累计回购上限，最多九位小数。')
    whole,_,fraction=text.partition('.')
    return int(whole)*10**9+int(fraction.ljust(9,'0'))


def owner_session(cfg,ceiling,stop,send,approved,deadline,sources):
    # Called only by the affirmative local dialog. No server, file or CLI switch can authorize.
    import msvcrt
    with (ROOT/'w1-run.lock').open('a+b') as file:
        msvcrt.locking(file.fileno(),msvcrt.LK_NBLCK,1)
        panel=ROOT/'panel.py'
        engine.require(hashlib.sha256(panel.read_bytes()).hexdigest()==PANEL_HASH,'Wallet panel changed. Review required.')
        if not cfg['mint']:
            cfg=wait_for_mint(ROOT,cfg,stop,send,approved,deadline)
        engine.require(not stop.is_set() and time.monotonic()<deadline,'预授权已过期或停止')
        engine.require(engine.public_release()==cfg,'Release changed before activation')
        mint,program,_=engine.verify_release(cfg)
        journal=engine.Journal(ROOT/'w1-journal.sqlite',mint)
        def authorize(msg):
            engine.require(not stop.is_set() and time.monotonic()<deadline,'Stopped')
            owner=runpy.run_path(str(panel))['local']()
            engine.require(owner.pubkey()==engine.W1 and not stop.is_set(),'Wrong reserve or stopped')
            return VersionedTransaction(msg,[owner])
        session=engine.Session(dict(cfg,token_program=str(program)),journal,ceiling,authorize,
                               lambda:not stop.is_set(),sources=sources)
        session.expires=deadline
        send('W1 已启用 · '+cfg['mint'])
        previous=''
        while not stop.is_set():
            try:
                text=session.tick()
            except (OSError,TimeoutError):
                text='RPC 无响应。下一轮先核对未确认签名。'
            if text!=previous:
                labels={'awaiting funding':'等待已授权地址的 SOL 入金确认','waiting':'等待下一轮',
                        'need burn fee':'等待销毁所需手续费','budget complete':'授权额度已用完。'}
                send(labels.get(text,text))
                previous=text
            if text=='budget complete':
                return
            stop.wait(engine.GAP)
        journal.db.close()


def main():
    page=tk.Tk()
    page.title('Trent · W1 执行控制台')
    page.geometry('780x680')
    sources=engine.funding_sources(ROOT)
    extra=('额外入金地址   '+sources[1]) if len(sources)>1 else '未设置额外入金地址'
    frame=ttk.Frame(page,padding=20)
    frame.pack(fill='both',expand=True)
    current=None
    queue_ui=queue.Queue()
    stopping=threading.Event()
    status=tk.StringVar(value='读取正式 CA 和 W1 余额中…')
    title=tk.StringVar(value='只读待机')
    ttk.Label(frame,textvariable=title,font=('Microsoft YaHei UI',16,'bold')).pack(anchor='w')
    ttk.Label(frame,text='W1   '+str(engine.W1),font=('Consolas',11)).pack(anchor='w',pady=8)
    ttk.Label(frame,textvariable=status).pack(anchor='w')
    ttk.Label(frame,text='W2 自行领奖和操作。W1 只计入下方授权地址直接转入并最终确认的 SOL。\n'
        '每次回购 0.005 至 0.5 SOL，最多 1% 报价余量。至少留 0.01 SOL，另预估 0.006 SOL 开销。\n'
        '持仓市值达到 0.25 SOL 或累计额度用尽后整批销毁。停止或过期后可能保留待销毁余额。',wraplength=680).pack(anchor='w',pady=10)
    ttk.Label(frame,text='W2   '+str(engine.W2),font=('Consolas',11)).pack(anchor='w')
    ttk.Label(frame,text=extra,font=('Microsoft YaHei UI',10)).pack(anchor='w',pady=3)
    hint=tk.StringVar(value='等待发布状态')
    ttk.Label(frame,textvariable=hint).pack(anchor='w',pady=(6,0))
    ca=ttk.Entry(frame,width=68)
    ca.pack(anchor='w',pady=4)
    ca.config(state='disabled')
    ttk.Label(frame,text='默认按已授权来源的确认入金计算。可选填更低的累计回购上限（SOL，含历史回购额度）').pack(anchor='w')
    budget=ttk.Entry(frame,width=24)
    budget.pack(anchor='w',pady=4)
    buttons=ttk.Frame(frame)
    buttons.pack(anchor='w',pady=6)
    history=tk.Text(frame,height=8,wrap='word',state='disabled')
    history.pack(fill='both',expand=True,pady=4)
    def log(s):
        history.configure(state='normal')
        history.insert('end',time.strftime('%H:%M:%S')+'  '+s+'\n')
        history.see('end')
        history.configure(state='disabled')
    def worker(cfg,limit,approved,deadline):
        try:
            owner_session(cfg,limit,stopping,queue_ui.put,approved,deadline,sources)
        except engine.Halt as exc:
            queue_ui.put(str(exc))
        except Exception as exc:
            queue_ui.put('执行停止，请检查连接、锁或本地配置。'+type(exc).__name__)
        finally:
            queue_ui.put('STOPPED')
    def approve():
        cfg=current
        if not cfg or (cfg['mint'] and ca.get().strip()!=cfg['mint']):
            return messagebox.showwarning('未启用','CA 与正式版本不符。')
        raw=budget.get().strip()
        try:
            limit=read_ceiling(raw) if raw else None
            engine.require(limit is None or engine.MIN<=limit<2**53,'累计上限无效。')
        except engine.Halt as exc:
            return messagebox.showwarning('未启用',str(exc))
        scope=('仅限 '+cfg['mint'] if cfg['mint'] else
               '仅限本次待机后由 W2 签名创建、代码为 TTMM 且由本机发布的第一份匹配合约。')
        allowance=('累计上限 '+raw+' SOL。' if raw else '按所列来源的已确认直接入金和授权期内的新增直接入金计算，不设额外累计额度。')
        if not messagebox.askyesno('确认 W1 主网预授权',
            f"W1   {engine.W1}\nW2   {engine.W2}\n{extra}\n{scope}\n{allowance}\n"
            '单笔最多 0.5 SOL，保留 0.016 SOL 缓冲，手续费和租金另计。\n'
            '同意本机从现在起最多 24 小时自动签名并广播 W1 回购和永久销毁吗？\n'
            'W2 和额外入金地址始终只读。停止或关窗后不能撤回已发送的交易。',default='no'):
            return
        stopping.clear()
        enable.config(state='disabled')
        ca.config(state='disabled')
        budget.config(state='disabled')
        stop.config(state='normal')
        title.set('W1 · 正在复核授权')
        approved=time.time()
        deadline=time.monotonic()+86400
        log('最晚停止时间（本机） '+time.strftime('%Y-%m-%d %H:%M:%S',time.localtime(approved+86400)))
        threading.Thread(target=worker,args=(cfg,limit,approved,deadline),daemon=True).start()
    enable=ttk.Button(buttons,text='核对并预授权 W1',command=approve,state='disabled')
    enable.pack(side='left')
    stop=ttk.Button(buttons,text='停止并撤销本次授权',command=stopping.set,state='disabled')
    stop.pack(side='left',padx=12)
    def check():
        try:
            cfg=engine.public_release()
            lamports=engine.rpc('getBalance',[str(engine.W1),engine.FINAL])['value']
            if cfg['mint']:
                engine.verify_release(cfg)
                engine.require(cfg['tracking']['creator']==str(engine.W2),'Expected W2')
            queue_ui.put((cfg,lamports))
        except Exception:
            queue_ui.put((None,None))
    def refresh():
        if str(stop['state'])=='disabled':
            threading.Thread(target=check,daemon=True).start()
        page.after(15000,refresh)
    def process():
        nonlocal current
        while not queue_ui.empty():
            entry=queue_ui.get()
            if isinstance(entry,tuple):
                if str(stop['state'])!='disabled':
                    continue
                current,amount=entry
                if current:
                    status.set(f"CA   {current['mint'] or 'TBA'}     W1   {amount/1e9:.9f} SOL")
                else:
                    status.set('读取失败，稍后自动重试。')
                live=bool(current and current['mint'])
                hint.set('核对后输入 $TTMM 正式合约地址' if live else '待机时无需填写 CA，等待本机发布 W2 签名创建的 TTMM。')
                ca.config(state='normal' if live else 'disabled')
                enable.config(text='核对并启用 W1' if live else '核对并预授权 W1',state='normal' if current else 'disabled')
            elif entry=='STOPPED':
                stop.config(state='disabled')
                title.set('已停止 · 只读待机')
                budget.config(state='normal')
                current=None
                threading.Thread(target=check,daemon=True).start()
            else:
                if entry.startswith('已预授权'):
                    title.set('W1 · 已预授权，等待正式 CA')
                if entry.startswith('W1 已启用'):
                    status.set(entry)
                    hint.set('合约已锁定，关闭窗口即停止。')
                    title.set('W1 · 主网自动交易已启用')
                log(entry)
        page.after(200,process)
    def close():
        stopping.set()
        page.destroy()
    page.protocol('WM_DELETE_WINDOW',close)
    process()
    refresh()
    page.mainloop()


if __name__=='__main__':
    main()
