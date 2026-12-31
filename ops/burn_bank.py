"""Execute the signed Node fixture entirely in a disposable local bank."""
import sys
import base64
import json
from solders.account import Account
from solders.litesvm import LiteSVM
from solders.pubkey import Pubkey
from solders.token.state import Mint, TokenAccount, TokenAccountState
from solders.transaction import VersionedTransaction
from solders.transaction_metadata import FailedTransactionMetadata

program, user, mint, ata = map(Pubkey.from_string, sys.argv[1:5])
tx = VersionedTransaction.from_bytes(base64.b64decode(sys.argv[5]))
assert all(tx.verify_with_results())
# Node generated an independent test blockhash. Keep signature verification on.
bank = LiteSVM().with_blockhash_check(False)
bank.airdrop(user, 2_000_000_000)
units = 12_000_007
info = Mint(None, units, 6, True)
source = TokenAccount(mint, user, units, None, TokenAccountState.Initialized, None, 0)
bank.set_account(mint, Account(3_000_000, bytes(info), program))
bank.set_account(ata, Account(3_000_000, bytes(source), program))

def state():
    return dict(balance=TokenAccount.from_bytes(bank.get_account(ata).data).amount,
                supply=Mint.from_bytes(bank.get_account(mint).data).supply)

assert state() == dict(balance=units, supply=units)
result = bank.send_transaction(tx)
assert not isinstance(result, FailedTransactionMetadata), str(result)
assert state() == dict(balance=0, supply=0)
print(json.dumps(state()))
