# AgentVault.ai — BNB Chain `.ai` Bounty & Allowance Vault

**Target Program**: Binance Wallet & BNB Chain **Agent ID Hackathon** (`60,000 USDC` prize pool · Deadline **Dec 9, 2026 08:00 UTC**).

**Live Serverless Web3 Console**: [https://collec.github.io/agentvault-ai/](https://collec.github.io/agentvault-ai/)  
**Live BSC Mainnet Vault (`Chain ID: 56`)**: [`0x0d600285e6cd35945357ba464e940a767efb95e4`](https://bscscan.com/address/0x0d600285e6cd35945357ba464e940a767efb95e4)  
*(Pre-bound on the live Web3 Console; append `?vault=0x...` to override.)*

---

## Architecture & Security Guarantees

1. **Zero Token Approvals from Claimants**: `.ai` holders claiming welcome rewards (`claimWelcomeBounty()` / `claimNamedWelcomeBounty(string)`) sign **zero** `ERC20.approve()` transactions and **zero** off-chain permit/QR messages.
2. **Explicit Handle Resolution on BSC (`Chain ID: 56`)**: Resolves SPACE ID `.ai` Agent IDs (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`) on-chain using `ownerOf(uint256(keccak256(bytes(cleanHandle))))`.
3. **Storage-Isolated Vault Buckets**: `welcomePoolBalance`, `treasuryBalance`, and `lockedBountyBalance` are strictly isolated so owner withdrawals can never drain escrowed worker bounties.
4. **Rolling 24h AI Operator Caps**: Automated AI payout operators are bound by per-transaction `maxPerTx`, rolling 24-hour `dailyCap`, and optional `.ai` NFT ownership checks.

## Verified BNB Smart Chain Anchors (`Chain ID: 56`)

- **SPACE ID `.ai` Agent ID Registry**: `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`
- **Binance-Peg USDC (18 Decimals)**: `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d`

## Files Included

- [`AgentIdBountyVault.flat.sol`](./AgentIdBountyVault.flat.sol) — Self-contained single-file Solidity `^0.8.24` contract ready for Remix deployment and BscScan Single-File Verification.
- [`index.html`](./index.html) & [`static_web3.js`](./static_web3.js) — Zero-backend static Web3 console (pure JS Keccak-256 + ABI calldata encoder + direct `bsc-dataseed.binance.org` JSON-RPC reads + EIP-1193 wallet broadcasting).
- [`DEPLOY_AND_SUBMIT.md`](./DEPLOY_AND_SUBMIT.md) — 3-minute browser deployment & Binance Square verification playbook.

---

*Independent open-source project built for the BNB Chain & Agent ID ecosystem; not affiliated with or endorsed by Binance.*
