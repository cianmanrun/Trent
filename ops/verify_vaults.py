from solders.pubkey import Pubkey as P
from pathlib import Path
def vaults(wallet):
 pump=P.from_string("6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P")
 swap=P.from_string("pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA")
 token=P.from_string("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
 associated=P.from_string("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")
 wsol=P.from_string("So11111111111111111111111111111111111111112")
 key=bytes(P.from_string(wallet))
 curve=P.find_program_address([b'creator-vault',key],pump)[0]
 auth=P.find_program_address([b'creator_vault',key],swap)[0]
 ata=P.find_program_address([bytes(auth),bytes(token),bytes(wsol)],associated)[0]
 return [str(v) for v in [curve,auth,ata]]
if __name__=='__main__':
 import re
 docs=Path(__file__).resolve().parent.parent/'docs'
 wallet=re.search(r"export const wallet='(.*?)'",(docs/'market.js').read_text('utf8'))[1]
 s=(docs/'solana.js').read_text('utf8')
 for name,expected in zip(('curve','authority','swap'),vaults(wallet)):
  if f"{name}:'{expected}'" not in s:raise ValueError('Mismatched vault '+name)
 print('Reserve vaults verified')
