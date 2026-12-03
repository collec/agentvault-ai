# AgentVault.ai — BNB Agent ID Treasury, 24h Capped Operator Vault & .ai Escrow

> Built for the **Binance Wallet Agent ID Hackathon** (`#BinanceWalletHackathon` · `#AgenticWallet` · `#BNBChain`)

AgentVault.ai turns human-readable **`.ai` Agent IDs** (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`) into programmable payment destinations, **24-hour capped AI operator guardrails**, **locked bounty escrow**, and a **zero-approval live welcome pool** on BNB Smart Chain Mainnet.

---

## Live Mainnet Links & Verification

| Resource | Link |
| :--- | :--- |
| **Live Web3 Console (v2 English)** | [https://collec.github.io/agentvault-ai/](https://collec.github.io/agentvault-ai/) |
| **HD Product Walkthrough Video** | [agentvault-ai-walkthrough.mp4](https://collec.github.io/agentvault-ai/agentvault-ai-walkthrough.mp4) |
| **Verified Vault Contract (BSC)** | [`0x0d600285e6cd35945357ba464e940a767efb95e4`](https://bscscan.com/address/0x0d600285e6cd35945357ba464e940a767efb95e4#code) |
| **Sourcify Exact Match Proof** | [Sourcify Verification Job](https://sourcify.dev/server/verify-ui/jobs/8f861130-4986-408c-9201-5cab51b3f3ce) |
| **AI Agent CLI & Skill** | [`agentvault_agent_tool.py`](./agentvault_agent_tool.py) · [`AGENT_SKILL.md`](./AGENT_SKILL.md) |

---

## Why AgentVault.ai Exists

Autonomous AI agents on BNB Chain face three bottlenecks:
1. **Fragile Hex Addresses**: Agents exchange `0x...` strings instead of verifying canonical `.ai` identities (`keccak256(lowercase_label)` on SPACE ID's `AgentRegistry`).
2. **All-or-Nothing Key Risk**: Giving an AI agent a hot wallet private key risks draining the entire treasury in one compromised prompt or bug.
3. **No Onboarding Proof Loop**: Ecosystem builders need sybil-resistant ways to verify real `.ai` owners with zero token approval risk.

**AgentVault.ai solves all three on-chain inside a single non-custodial Solidity contract.**

---

## Architecture

```mermaid
flowchart LR
    U[Owner / Treasury Sponsor] -->|depositTreasury / fundWelcomePool| V[AgentIdBountyVault\n0x0d60...95e4]
    U -->|setOperatorPolicy\nmaxPerTx + 24h cap| V
    AI[AI Agent Runtime / CLI] -->|status / resolve / policy| RPC[BSC Mainnet RPC]
    AI -->|unsigned payAgentByHandle calldata| SIGNER[Isolated Signer / Wallet]
    SIGNER -->|payAgentByHandle| V
    V -->|keccak256 label -> ownerOf| REG[SPACE ID AgentRegistry\n0x60B9...022F]
    V -->|0 Approve 0.10 USDC Welcome| HOLDER[Verified .ai Holder Wallet]
    V -->|Escrow Payout / Reclaim| WORKER[Worker .ai Handle Owner]
```

---

## Four Core Capabilities

1. **Zero-Approval `.ai` Welcome Bounty Pool**
   - Any BSC address holding a registered `.ai` handle can call `claimWelcomeBounty()` (auto-scans `tokenOfOwnerByIndex(0)`) or `claimNamedWelcomeBounty(handle)` to receive **`0.10 USDC`** directly.
   - **Zero `approve()` calls** are required from claimants. Strictly **1 claim per `.ai` tokenId AND 1 claim per wallet**.
2. **Real-Time `.ai` Handle Resolution & Settlement**
   - Normalizes handles (`Alice.AI` → `alice`), computes Ethereum `keccak256("alice")`, verifies `ownerOf(tokenId)` live against `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`, and pays the verified owner atomically via `payAgentByHandle(handle, amount, memo)`.
3. **AI Operator 24h Cap Policy (Delegated Guardrails)**
   - Owners assign `setOperatorPolicy(operator, maxPerTx, dailyCap, requireAgentId)` so an AI bot wallet can trigger autonomous micro-payments without exceeding its single-tx limit or rolling 24-hour USDC budget — and only to registered `.ai` recipients when `requireAgentId = true`.
4. **Locked `.ai` Bounty Escrow**
   - `createBounty` locks USDC out of treasury with an optional target `.ai` handle and deadline; `completeBounty` pays the worker `.ai` handle owner with an on-chain deliverable hash; `reclaimExpiredBounty` returns unclaimed funds to treasury after expiry.

---

## Zero-Dependency AI Agent CLI Quickstart

`agentvault_agent_tool.py` requires **only Python 3 standard library** (pure-Python Ethereum Keccak-256 + `urllib.request`) and **never handles private keys**:

```bash
# Live Mainnet telemetry
python3 agentvault_agent_tool.py status

# Resolve any .ai handle to tokenId + owner address
python3 agentvault_agent_tool.py resolve binance.ai

# Check AI operator 24h cap & remaining allowance
python3 agentvault_agent_tool.py policy 0xYourOperatorAddress

# Build unsigned BSC Mainnet tx JSON for your signer
python3 agentvault_agent_tool.py build-pay --handle alice.ai --usdc 0.50 --memo audit-pass
```

See [`AGENT_SKILL.md`](./AGENT_SKILL.md) for the complete AI Agent integration specification.
