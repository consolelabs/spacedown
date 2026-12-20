# Mermaid diagrams

```mermaid
flowchart LR
  A[Write] --> B{Review}
  B -->|Ready| C[Publish]
  B -->|Revise| A
```

```mermaid
sequenceDiagram
  Alice->>Bob: Ready?
  Bob-->>Alice: Yes
```

## Incomplete diagram

```mermaid
flowchart LR
  A -->
```
