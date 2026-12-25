---
branch: fix/export-batches
status: ready for review
---

# Why large exports time out

> [!tip] Short answer
> The export asked the database once per row. Now it asks once per 500 rows.

| Rows | Before | After |
|---:|---:|---:|
| 1,000 | 6.3 s | 0.06 s |
| 20,000 | timed out | 1.2 s |

Time for $n$ rows, $t_q$ per query, $t_r$ per row:

$$t(n) = \frac{n}{500}\,t_q + n\,t_r$$

```python
for batch in chunks(ids, 500):
    yield from db.fetch(batch)
```

- [x] Test with 20,000 rows
- [ ] Decide if the row limit can go up to 50,000
