VeriWeb's original code is MIT licensed. The following files come from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)
at c1083748806d7c1d84fea06e85142630c39f73cb under Apache 2.0, reproduced
in packages/rules/LICENSE and each runtime/LICENSE.txt.

* Each runtime/ is the unmodified agentify-website copy of the patched
  nsdeploy runtime. Its README records upstream changes.
* packages/rules/ contains conformance rules and pure kernel modules.
  The rules use local imports and a browser adapter with extracted URL and
  peer helpers. The auditor uses its own fetch, evidence and aggregation.
* site.js, assistant styles, network instructions, manifests, bridge and test
  scaffolding adapt the agentify-website templates for VeriWeb and the demos.

The main scanner embeds the Latin subsets of IBM Plex Sans and IBM Plex Mono
from Fontsource. Copyright © 2017 IBM Corp. They are distributed under the
SIL Open Font License 1.1. See fonts/OFL.txt in the scanner distribution.
