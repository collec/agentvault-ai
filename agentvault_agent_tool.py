#!/usr/bin/env python3
"""Zero-dependency BNB Chain AgentVault.ai CLI for AI Agents (stdlib only, zero private keys)."""
from __future__ import annotations

import argparse
import json
import os
import re
import time
import urllib.request

DEFAULT_VAULT = os.environ.get("AGENTVAULT_ADDRESS", "0x0d600285e6cd35945357ba464e940a767efb95e4")
AGENT_REGISTRY = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F"
DEFAULT_RPC = os.environ.get("BSC_RPC_URL", "https://bsc-dataseed.binance.org")
_MASK64 = (1 << 64) - 1
_HANDLE_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$")
_RC = (
    0x0000000000000001, 0x0000000000008082, 0x800000000000808A, 0x8000000080008000,
    0x000000000000808B, 0x0000000080000001, 0x8000000080008081, 0x8000000000008009,
    0x000000000000008A, 0x0000000000000088, 0x0000000080008009, 0x000000008000000A,
    0x000000008000808B, 0x800000000000008B, 0x8000000000008089, 0x8000000000008003,
    0x8000000000008002, 0x8000000000000080, 0x000000000000800A, 0x800000008000000A,
    0x8000000080008081, 0x8000000000008080, 0x0000000080000001, 0x8000000080008008,
)
_RHO = (
    (0, 36, 3, 41, 18), (1, 44, 10, 45, 2), (62, 6, 43, 15, 61),
    (28, 55, 25, 21, 56), (27, 20, 39, 8, 14),
)


def _rotl64(x: int, n: int) -> int:
    return ((x << n) | (x >> (64 - n))) & _MASK64


def _keccak_f1600(st: list[list[int]]) -> None:
    for rc in _RC:
        c = [st[x][0] ^ st[x][1] ^ st[x][2] ^ st[x][3] ^ st[x][4] for x in range(5)]
        d = [c[(x - 1) % 5] ^ _rotl64(c[(x + 1) % 5], 1) for x in range(5)]
        b = [[0] * 5 for _ in range(5)]
        for x in range(5):
            for y in range(5):
                b[y][(2 * x + 3 * y) % 5] = _rotl64(st[x][y] ^ d[x], _RHO[x][y])
        for x in range(5):
            for y in range(5):
                st[x][y] = b[x][y] ^ ((~b[(x + 1) % 5][y]) & b[(x + 2) % 5][y]) & _MASK64
        st[0][0] = (st[0][0] ^ rc) & _MASK64


def keccak256(data: bytes) -> bytes:
    """Compute Ethereum Keccak-256 (0x01 padding) without external dependencies."""
    rate, padded = 136, bytearray(data) + bytearray((0x01,))
    while len(padded) % rate != 0:
        padded.append(0x00)
    padded[-1] |= 0x80
    st = [[0] * 5 for _ in range(5)]
    for off in range(0, len(padded), rate):
        for i in range(rate // 8):
            st[i % 5][i // 5] ^= int.from_bytes(padded[off + i * 8 : off + (i + 1) * 8], "little")
        _keccak_f1600(st)
    return b"".join(st[i % 5][i // 5].to_bytes(8, "little") for i in range(4))


def fn_selector(sig: str) -> str:
    """Return 0x-prefixed 4-byte Ethereum ABI selector."""
    return "0x" + keccak256(sig.encode("utf-8"))[:4].hex()


def normalize_ai_handle(raw: str) -> str:
    """Strip .ai suffix and validate lowercase handle format."""
    clean = str(raw or "").strip().lower()
    clean = clean[:-3] if clean.endswith(".ai") else clean
    if not clean or len(clean) > 64 or not _HANDLE_RE.match(clean):
        raise ValueError(f"Invalid .ai handle: {raw!r}")
    return clean


def _enc_str(text: str) -> str:
    raw = text.encode("utf-8")
    pad = (32 - len(raw) % 32) % 32
    return f"{len(raw):064x}" + raw.hex() + ("00" * pad)


def eth_call(rpc: str, to: str, data: str) -> str:
    """Execute read-only eth_call against BSC JSON-RPC."""
    payload = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "eth_call", "params": [{"to": to, "data": data}, "latest"]}).encode()
    req = urllib.request.Request(rpc, data=payload, headers={"Content-Type": "application/json", "User-Agent": "AgentVault-CLI/2.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    if "error" in body:
        raise RuntimeError(f"RPC error: {body['error']}")
    return str(body["result"])


def cmd_status(rpc: str, vault: str) -> dict:
    """Read live Welcome Pool, Treasury, Escrow, and Unique Agent telemetry."""
    to_usdc = lambda hx: round(int(hx, 16) / 1e18, 6)
    vals = {name: eth_call(rpc, vault, fn_selector(sig)) for name, sig in (
        ("unique", "uniqueAgentCount()"), ("pool", "welcomePoolBalance()"),
        ("treasury", "treasuryBalance()"), ("reward", "welcomeReward()"),
        ("locked", "lockedBountyBalance()"), ("next_bounty", "nextBountyId()"),
    )}
    return {
        "chain_id": 56,
        "vault": vault,
        "registry": AGENT_REGISTRY,
        "unique_agent_count": int(vals["unique"], 16),
        "welcome_pool_usdc": to_usdc(vals["pool"]),
        "welcome_reward_usdc": to_usdc(vals["reward"]),
        "treasury_usdc": to_usdc(vals["treasury"]),
        "locked_bounty_usdc": to_usdc(vals["locked"]),
        "next_bounty_id": int(vals["next_bounty"], 16),
    }


def cmd_resolve(rpc: str, handle: str) -> dict:
    """Resolve an .ai handle via SPACE ID AgentRegistry ownerOf(keccak256)."""
    clean = normalize_ai_handle(handle)
    token_hex = keccak256(clean.encode("utf-8")).hex()
    data = fn_selector("ownerOf(uint256)") + token_hex
    try:
        raw = eth_call(rpc, AGENT_REGISTRY, data)
        owner = "0x" + raw[-40:]
        registered = int(owner, 16) != 0
    except RuntimeError:
        owner, registered = None, False
    return {"handle": f"{clean}.ai", "token_id": "0x" + token_hex, "registered": registered, "owner": owner}


def cmd_policy(rpc: str, vault: str, operator: str) -> dict:
    """Inspect an AI operator address policy and remaining 24h allowance."""
    clean_op = operator.strip().lower().removeprefix("0x")
    if len(clean_op) != 40:
        raise ValueError(f"Invalid operator address: {operator!r}")
    raw = eth_call(rpc, vault, fn_selector("operatorPolicies(address)") + clean_op.rjust(64, "0")).removeprefix("0x")
    words = [int(raw[i * 64 : (i + 1) * 64], 16) for i in range(6)]
    active, require_id = bool(words[0]), bool(words[1])
    max_tx, daily_cap, spent, win_start = words[2], words[3], words[4], words[5]
    reset_due = int(time.time()) >= win_start + 86400
    rem = 0 if not active else (daily_cap if reset_due else max(0, daily_cap - spent))
    return {
        "vault": vault, "operator": "0x" + clean_op, "active": active, "require_agent_id": require_id,
        "max_per_tx_usdc": round(max_tx / 1e18, 6), "daily_cap_usdc": round(daily_cap / 1e18, 6),
        "spent_in_window_usdc": 0.0 if reset_due else round(spent / 1e18, 6),
        "remaining_daily_usdc": round(rem / 1e18, 6), "window_start": win_start, "window_reset_due": reset_due,
    }


def cmd_build_pay(vault: str, handle: str, usdc: float, memo: str) -> dict:
    """Build unsigned payAgentByHandle(string,uint256,string) transaction JSON."""
    clean = normalize_ai_handle(handle)
    wei = round(usdc * 1_000_000) * 10**12
    h_enc, m_enc = _enc_str(clean), _enc_str(memo)
    off_h = 96
    off_m = 96 + len(h_enc) // 2
    calldata = fn_selector("payAgentByHandle(string,uint256,string)") + f"{off_h:064x}{wei:064x}{off_m:064x}" + h_enc + m_enc
    return {"chainId": 56, "to": vault, "value": "0x0", "signature": "payAgentByHandle(string,uint256,string)", "handle": f"{clean}.ai", "amount_usdc": usdc, "memo": memo, "data": calldata}


def main(argv: list[str] | None = None) -> int:
    """CLI entrypoint for AgentVault.ai inspection and unsigned calldata generation."""
    p = argparse.ArgumentParser(description="AgentVault.ai BNB Chain CLI (zero private keys)")
    p.add_argument("--rpc", default=DEFAULT_RPC)
    p.add_argument("--vault", default=DEFAULT_VAULT)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status", help="Read live vault telemetry on BSC Mainnet")
    r = sub.add_parser("resolve", help="Resolve an .ai handle owner via SPACE ID")
    r.add_argument("handle")
    pol = sub.add_parser("policy", help="Inspect 24h operator policy allowance")
    pol.add_argument("operator")
    pay = sub.add_parser("build-pay", help="Emit unsigned payAgentByHandle tx JSON")
    pay.add_argument("--handle", required=True)
    pay.add_argument("--usdc", type=float, required=True)
    pay.add_argument("--memo", default="agent-task")
    args = p.parse_args(argv)
    out = {
        "status": lambda: cmd_status(args.rpc, args.vault),
        "resolve": lambda: cmd_resolve(args.rpc, args.handle),
        "policy": lambda: cmd_policy(args.rpc, args.vault, args.operator),
        "build-pay": lambda: cmd_build_pay(args.vault, args.handle, args.usdc, args.memo),
    }[args.cmd]()
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
