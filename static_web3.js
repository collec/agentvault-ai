/* Serverless Browser Keccak-256, .ai ABI Calldata & Live BSC RPC for AgentVault.ai */
(function (global) {
  "use strict";
  const REGISTRY = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";
  const DEFAULT_RPC = "https://bsc-dataseed.binance.org";
  const ZERO_PAD = "0".repeat(64);
  const RC = [
    0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
    0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
    0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
    0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
    0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
    0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
  ];
  const RHO = [
    [0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14],
  ];
  const MASK64 = (1n << 64n) - 1n;
  const rotl = (x, n) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64);

  function keccak256Bytes(bytes) {
    const rate = 136;
    const rem = (bytes.length + 1) % rate;
    const padLen = rem === 0 ? 0 : rate - rem;
    const buf = new Uint8Array(bytes.length + 1 + padLen);
    buf.set(bytes);
    buf[bytes.length] = 0x01;
    buf[buf.length - 1] |= 0x80;
    const st = Array.from({ length: 5 }, () => Array(5).fill(0n));
    for (let off = 0; off < buf.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) {
        let w = 0n;
        for (let b = 0; b < 8; b++) w |= BigInt(buf[off + i * 8 + b]) << BigInt(8 * b);
        st[i % 5][Math.floor(i / 5)] ^= w;
      }
      for (const rc of RC) {
        const c = [0, 1, 2, 3, 4].map((x) => st[x][0] ^ st[x][1] ^ st[x][2] ^ st[x][3] ^ st[x][4]);
        const d = [0, 1, 2, 3, 4].map((x) => c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1));
        const B = Array.from({ length: 5 }, () => Array(5).fill(0n));
        for (let x = 0; x < 5; x++) {
          for (let y = 0; y < 5; y++) B[y][(2 * x + 3 * y) % 5] = rotl(st[x][y] ^ d[x], RHO[x][y]);
        }
        for (let x = 0; x < 5; x++) {
          for (let y = 0; y < 5; y++) st[x][y] = B[x][y] ^ ((~B[(x + 1) % 5][y]) & B[(x + 2) % 5][y] & MASK64);
        }
        st[0][0] = (st[0][0] ^ rc) & MASK64;
      }
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 4; i++) {
      let w = st[i % 5][Math.floor(i / 5)];
      for (let b = 0; b < 8; b++) out[i * 8 + b] = Number((w >> BigInt(8 * b)) & 0xffn);
    }
    return out;
  }

  const toHex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
  const utf8 = (s) => new TextEncoder().encode(String(s || ""));
  const keccakHex = (s) => "0x" + toHex(keccak256Bytes(utf8(s)));
  const selectorHex = (sig) => keccakHex(sig).slice(0, 10);

  function normalizeAiHandle(raw) {
    let clean = String(raw || "").trim().toLowerCase();
    if (clean.endsWith(".ai")) clean = clean.slice(0, -3);
    if (!clean || clean.length > 64 || !/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(clean)) {
      throw new Error("Invalid .ai handle: " + raw);
    }
    return clean;
  }

  const u256Hex = (n) => BigInt(n).toString(16).padStart(64, "0");
  function encStrHex(text) {
    const raw = utf8(text);
    const pad = raw.length % 32 === 0 ? 0 : 32 - (raw.length % 32);
    return u256Hex(raw.length) + toHex(raw) + "00".repeat(pad);
  }
  const toWei18 = (usdc) => BigInt(Math.round(Number(usdc || 0) * 1e6)) * 1000000000000n;
  function encodeArgs(types, values) {
    const head = [];
    let tail = "";
    const headLen = 32 * types.length;
    for (let i = 0; i < types.length; i++) {
      const t = types[i], v = values[i];
      if (t === "uint256" || t === "uint64") {
        head.push(u256Hex(v));
      } else if (t === "bool") {
        head.push(u256Hex(v ? 1 : 0));
      } else if (t === "address") {
        const clean = String(v || "").trim().replace(/^0x/i, "").toLowerCase();
        if (!/^[0-9a-f]{40}$/.test(clean)) throw new Error("Expected 20-byte EVM address");
        head.push(clean.padStart(64, "0"));
      } else if (t === "bytes32") {
        const clean = String(v || "").replace(/^0x/, "");
        if (clean.length !== 64) throw new Error("Expected bytes32");
        head.push(clean);
      } else if (t === "string") {
        head.push(u256Hex(headLen + tail.length / 2));
        tail += encStrHex(v);
      }
    }
    return head.join("") + tail;
  }
  function buildVaultCalldata(action, params) {
    const p = params || {};
    if (action === "claimWelcomeBounty") {
      return { signature: "claimWelcomeBounty()", data: selectorHex("claimWelcomeBounty()") };
    }
    if (action === "claimNamedWelcomeBounty") {
      const h = normalizeAiHandle(p.handle);
      return { signature: "claimNamedWelcomeBounty(string)", data: selectorHex("claimNamedWelcomeBounty(string)") + encodeArgs(["string"], [h]) };
    }
    if (action === "payAgentByHandle") {
      const h = normalizeAiHandle(p.handle);
      return { signature: "payAgentByHandle(string,uint256,string)", data: selectorHex("payAgentByHandle(string,uint256,string)") + encodeArgs(["string", "uint256", "string"], [h, toWei18(p.amount_usdc), String(p.memo || "agent-task")]) };
    }
    if (action === "fundWelcomePool") {
      return { signature: "fundWelcomePool(uint256)", data: selectorHex("fundWelcomePool(uint256)") + encodeArgs(["uint256"], [toWei18(p.amount_usdc)]) };
    }
    if (action === "depositTreasury") {
      return { signature: "depositTreasury(uint256)", data: selectorHex("depositTreasury(uint256)") + encodeArgs(["uint256"], [toWei18(p.amount_usdc)]) };
    }
    if (action === "setOperatorPolicy") {
      const requireId = p.require_agent_id === undefined ? true : Boolean(p.require_agent_id);
      return { signature: "setOperatorPolicy(address,uint256,uint256,bool)", data: selectorHex("setOperatorPolicy(address,uint256,uint256,bool)") + encodeArgs(["address", "uint256", "uint256", "bool"], [p.operator, toWei18(p.max_per_tx_usdc), toWei18(p.daily_cap_usdc), requireId]) };
    }
    if (action === "createBounty") {
      const th = String(p.target_handle || "").trim() ? normalizeAiHandle(p.target_handle) : "";
      return { signature: "createBounty(uint256,uint64,string,string)", data: selectorHex("createBounty(uint256,uint64,string,string)") + encodeArgs(["uint256", "uint64", "string", "string"], [toWei18(p.amount_usdc), BigInt(p.expiry || 0), th, String(p.spec_uri || "ipfs://agent-bounty")]) };
    }
    if (action === "completeBounty") {
      const wh = normalizeAiHandle(p.worker_handle);
      const dHash = String(p.deliverable_hash || ("0x" + "00".repeat(32)));
      return { signature: "completeBounty(uint256,string,bytes32)", data: selectorHex("completeBounty(uint256,string,bytes32)") + encodeArgs(["uint256", "string", "bytes32"], [BigInt(p.bounty_id || 0), wh, dHash]) };
    }
    if (action === "reclaimExpiredBounty") {
      return { signature: "reclaimExpiredBounty(uint256)", data: selectorHex("reclaimExpiredBounty(uint256)") + encodeArgs(["uint256"], [BigInt(p.bounty_id || 0)]) };
    }
    throw new Error("Unsupported action: " + action);
  }

  async function bscCall(to, data, rpcUrl) {
    const r = await fetch(rpcUrl || DEFAULT_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
    });
    const j = await r.json();
    if (j.error) return { ok: false, error: j.error.message || JSON.stringify(j.error), result: null };
    return { ok: true, result: j.result };
  }

  async function resolveBscAgentId(handle, rpcUrl) {
    const clean = normalizeAiHandle(handle);
    const tokenId = keccakHex(clean);
    const data = selectorHex("ownerOf(uint256)") + tokenId.slice(2).padStart(64, "0");
    const call = await bscCall(REGISTRY, data, rpcUrl);
    if (!call.ok || !call.result || call.result === "0x" || call.result.slice(2) === ZERO_PAD) {
      return { handle: clean + ".ai", token_id: tokenId, registered: false, owner: null, error: call.error || "Not minted" };
    }
    return { handle: clean + ".ai", token_id: tokenId, registered: true, owner: "0x" + call.result.slice(-40), registry: REGISTRY };
  }

  const wei18ToUsdc = (wei) => Number(BigInt(wei) / 1000000000000n) / 1e6;
  async function readVaultTelemetry(vaultAddr, rpcUrl) {
    const sigs = [
      "uniqueAgentCount()",
      "welcomePoolBalance()",
      "treasuryBalance()",
      "welcomeReward()",
      "lockedBountyBalance()",
      "nextBountyId()",
    ];
    const res = await Promise.all(sigs.map((s) => bscCall(vaultAddr, selectorHex(s), rpcUrl)));
    if (res.some((x) => !x.ok || !x.result || x.result === "0x")) return null;
    return {
      unique_agent_count: Number(BigInt(res[0].result)),
      target_unique_agents: 30,
      welcome_pool_usdc: wei18ToUsdc(res[1].result),
      treasury_usdc: wei18ToUsdc(res[2].result),
      welcome_reward_usdc: wei18ToUsdc(res[3].result),
      locked_bounty_usdc: wei18ToUsdc(res[4].result),
      next_bounty_id: Number(BigInt(res[5].result)),
      source: "bsc_mainnet_rpc",
    };
  }
  async function readOperatorPolicy(vaultAddr, operatorAddr, rpcUrl) {
    const data = selectorHex("operatorPolicies(address)") + encodeArgs(["address"], [operatorAddr]);
    const res = await bscCall(vaultAddr, data, rpcUrl);
    if (!res.ok || !res.result || res.result.length < 386) return null;
    const raw = res.result.slice(2);
    const word = (idx) => BigInt("0x" + raw.slice(idx * 64, (idx + 1) * 64));
    const active = word(0) !== 0n;
    const requireAgentId = word(1) !== 0n;
    const maxPerTx = word(2);
    const dailyCap = word(3);
    const spentInWindow = word(4);
    const windowStart = word(5);
    const nowSec = BigInt(Math.floor(Date.now() / 1000));
    const resetDue = nowSec >= windowStart + 86400n;
    const remainingWei = !active ? 0n : (resetDue ? dailyCap : (dailyCap > spentInWindow ? dailyCap - spentInWindow : 0n));
    return {
      operator: operatorAddr,
      active,
      require_agent_id: requireAgentId,
      max_per_tx_usdc: wei18ToUsdc(maxPerTx),
      daily_cap_usdc: wei18ToUsdc(dailyCap),
      spent_in_window_usdc: resetDue ? 0 : wei18ToUsdc(spentInWindow),
      remaining_daily_usdc: wei18ToUsdc(remainingWei),
      window_start: Number(windowStart),
      window_reset_due: resetDue,
    };
  }

  global.AgentVaultWeb3 = {
    REGISTRY,
    keccakHex,
    selectorHex,
    normalizeAiHandle,
    buildVaultCalldata,
    resolveBscAgentId,
    readVaultTelemetry,
    readOperatorPolicy,
  };
})(window);
