# AgentVault.ai — AI Agent Skill (`AGENT_SKILL.md`)

Use this zero-dependency skill to let an autonomous AI Agent inspect BNB Chain `.ai` identities, verify its own 24-hour spending limits, and build **unsigned** BSC Mainnet settlement calldata without ever handling private keys.

## Live Contract Facts (BNB Chain Mainnet — Chain ID `56`)
- **Vault (`AgentIdBountyVault`)**: `0x0d600285e6cd35945357ba464e940a767efb95e4`
- **BNB Agent ID Registry (`SPACE ID`)**: `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`
- **Settlement Token (BSC USDC)**: `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` (18 decimals on BSC)
- **Live Console**: `https://collec.github.io/agentvault-ai/`

## Security Boundary (Strict Non-Custodial Handshake)
1. **Zero Private Keys**: `agentvault_agent_tool.py` uses Python 3 standard library (`urllib.request`, pure-Python Keccak-256) and **never reads or accepts private keys**.
2. **Hard On-Chain Guardrails**: Before emitting calldata, check `policy <operator_address>` to confirm:
   - `active == true`
   - `max_per_tx_usdc` covers the requested payout
   - `remaining_daily_usdc` covers the payout within the rolling 24h window
   - `require_agent_id == true` guarantees destination safety (vault reverts if the recipient `.ai` handle is unregistered)
3. **Signer Isolation**: Pass the returned `{ chainId: 56, to, value: "0x0", data }` JSON object to your MPC / hardware / Binance Agentic Wallet signer.

## Commands

```bash
# 1. Read live vault telemetry (Welcome Pool, Treasury, Locked Bounties, Unique .ai Agents)
python3 agentvault_agent_tool.py status

# 2. Resolve any .ai Agent ID handle -> tokenId + current ERC-721 owner
python3 agentvault_agent_tool.py resolve binance.ai

# 3. Inspect an AI operator wallet's remaining 24h USDC quota
python3 agentvault_agent_tool.py policy 0xYourOperatorAddress

# 4. Generate unsigned payAgentByHandle(string,uint256,string) transaction JSON
python3 agentvault_agent_tool.py build-pay \
  --handle alice.ai \
  --usdc 0.50 \
  --memo inference-job-42
```

## Contract Entrypoints Summary
- `claimWelcomeBounty()` / `claimNamedWelcomeBounty(string)`: Zero-approval `0.10 USDC` onboarding bounty for verified `.ai` holders (once per handle and once per wallet).
- `payAgentByHandle(string handle, uint256 amount, string memo)`: Owner or authorized AI operator pays any `.ai` handle owner from `treasuryBalance`.
- `setOperatorPolicy(address operator, uint256 maxPerTx, uint256 dailyCap, bool requireAgentId)`: Owner-only bounded delegation (set `0, 0` to revoke instantly).
- `createBounty(uint256 amount, uint64 expiry, string targetHandle, string specUri)` / `completeBounty(...)` / `reclaimExpiredBounty(...)`: Escrow milestone tasks for `.ai` workers.
