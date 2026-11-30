# 3-Minute BSC Deployment & Hackathon Submission Playbook

## 1. Deploy via Remix (`https://remix.ethereum.org`)
1. Open Remix and upload [`AgentIdBountyVault.flat.sol`](./AgentIdBountyVault.flat.sol) (zero external imports).
2. In **Solidity Compiler**:
   - Compiler: **`0.8.24`**
   - EVM Version: **`paris`**
   - Optimization: **Enabled, `200` runs**
3. In **Deploy & Run Transactions**:
   - Environment: **Injected Provider** (Rabby / MetaMask / Binance Wallet switched to **BNB Smart Chain `Chain ID: 56`**).
   - Deploy `AgentIdBountyVault` with constructor args:
     - `_TOKEN`: `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` (BSC-Peg USDC, 18 decimals)
     - `_AGENTREGISTRY`: `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` (SPACE ID `.ai` Registry)
     - `_WELCOMEREWARD`: `100000000000000000` (`0.10 USDC`, 18 decimals)

## 2. Verify Source Code on BscScan
1. Open your deployed contract on `https://bscscan.com/verifyContract`.
2. Choose **Solidity (Single file)**, Compiler **`v0.8.24`**, License **`MIT`**, Optimization **`Yes` (`200`)**, EVM **`paris`**.
3. Paste the exact contents of [`AgentIdBountyVault.flat.sol`](./AgentIdBountyVault.flat.sol) and publish.

## 3. Fund Welcome Pool & Hit `>= 30 .ai` Interactions
1. Call `approve(vaultAddress, 5000000000000000000)` on BSC USDC (`0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d`).
2. Call `fundWelcomePool(5000000000000000000)` (`5.00 USDC` = 50 claims at `0.10 USDC` each) on your Vault.
3. Open your live Web3 DApp pre-bound to your contract:
   `https://collec.github.io/agentvault-ai/?vault=<YOUR_VAULT_ADDRESS>`
4. Copy the Tab 3 post template, insert your BscScan verified contract + live DApp URL, and post on Binance Square with `#AgentID #BinanceWallet #BNBChain`.
5. Submit via Binance's official Hackathon `"Submit Project Now"` form before **Dec 9, 2026 08:00 UTC**.
