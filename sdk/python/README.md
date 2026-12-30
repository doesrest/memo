# Memo for Python

Keep and find facts that all your agents share. It needs Python 3.10 and nothing else.

```python
import os
from doesrest_memo import Memo

memo = Memo(os.environ["MEMO_KEY"], url="http://localhost:3000")
memo.facts.remember("Invoices for Northwind go out on the 1st", topic="Northwind", source="Contract, page 4")
facts = memo.facts.recall("When do we bill Northwind?")
```

Leave out `url` to use the hosted version at memo.does.rest.

To correct a fact, call `remember` with `replaces` set to the old fact’s id. `forget` hides a fact from agents, and `erase` deletes it for good.

Mistakes raise a `MemoError` with `status` and, for input errors, `field`.
