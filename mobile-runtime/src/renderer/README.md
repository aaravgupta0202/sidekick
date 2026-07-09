# Renderer

Walks the Virtual Companion Tree (`../vtree/`) and maps each node to a React Native element from the Component Registry (`../components/`). Diffs incoming VCT changes to minimize re-renders — this is the layer the <30ms latency budget (`docs/ARCHITECTURE.md` §16) ultimately depends on.
