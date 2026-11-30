// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

interface ISpaceIdAgentId {
    function balanceOf(address owner) external view returns (uint256);
    function ownerOf(uint256 tokenId) external view returns (address);
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
}

/// @title AgentIdBountyVault
/// @notice Non-custodial BNB Chain USDC treasury, zero-approval .ai welcome pool, and bounty escrow.
contract AgentIdBountyVault {
    struct OperatorPolicy {
        bool active;
        bool requireAgentId;
        uint256 maxPerTx;
        uint256 dailyCap;
        uint256 spentInWindow;
        uint256 windowStart;
    }

    struct Bounty {
        address sponsor;
        uint256 reward;
        uint256 targetTokenId;
        uint64 expiry;
        bool settled;
        string specUri;
    }

    error Unauthorized();
    error InvalidAmount();
    error InvalidHandle();
    error InvalidAgentIdOwner();
    error AlreadyClaimed();
    error InsufficientPool();
    error CapExceeded();
    error BountyUnavailable();
    error NotExpired();
    error TransferFailed();
    error ReentrantCall();

    event WelcomeFunded(address indexed funder, uint256 amount, uint256 welcomePoolBalance);
    event WelcomeRewardUpdated(uint256 reward);
    event WelcomeClaimed(address indexed claimant, string handle, uint256 reward, uint256 uniqueAgentCount);
    event TreasuryDeposited(address indexed depositor, uint256 amount, uint256 treasuryBalance);
    event TreasuryWithdrawn(address indexed to, uint256 amount, uint256 treasuryBalance);
    event OperatorPolicySet(address indexed operator, uint256 maxPerTx, uint256 dailyCap, bool requireAgentId);
    event AgentPaid(address indexed operator, address indexed to, string handle, uint256 amount, string memo);
    event BountyCreated(uint256 indexed bountyId, address indexed sponsor, uint256 reward, uint256 targetTokenId, uint64 expiry);
    event BountyCompleted(uint256 indexed bountyId, address indexed worker, uint256 reward, bytes32 deliverableHash);
    event BountyReclaimed(uint256 indexed bountyId, address indexed sponsor, uint256 reward);

    IERC20 public immutable token;
    ISpaceIdAgentId public immutable agentRegistry;
    address public owner;
    uint256 public welcomeReward;
    uint256 public welcomePoolBalance;
    uint256 public treasuryBalance;
    uint256 public lockedBountyBalance;
    uint256 public uniqueAgentCount;
    uint256 public nextBountyId = 1;
    uint256 private _locked = 1;

    mapping(address => bool) public hasInteractedAgent;
    mapping(address => bool) public hasClaimedWelcome;
    mapping(uint256 => bool) public hasClaimedTokenId;
    mapping(address => OperatorPolicy) public operatorPolicies;
    mapping(uint256 => Bounty) public bounties;

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier nonReentrant() {
        if (_locked != 1) revert ReentrantCall();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address _token, address _agentRegistry, uint256 _welcomeReward) {
        if (_token == address(0) || _agentRegistry == address(0)) revert InvalidAmount();
        token = IERC20(_token);
        agentRegistry = ISpaceIdAgentId(_agentRegistry);
        owner = msg.sender;
        welcomeReward = _welcomeReward;
    }

    function normalizeHandle(string calldata raw) public pure returns (string memory clean, uint256 tokenId) {
        bytes calldata b = bytes(raw);
        uint256 len = b.length;
        if (len >= 3 && b[len - 3] == "." && (b[len - 2] == "a" || b[len - 2] == "A") && (b[len - 1] == "i" || b[len - 1] == "I")) {
            len -= 3;
        }
        if (len == 0 || len > 64) revert InvalidHandle();
        bytes memory out = new bytes(len);
        for (uint256 i = 0; i < len; i++) {
            bytes1 c = b[i];
            if (c >= "A" && c <= "Z") c = bytes1(uint8(c) + 32);
            bool ok = (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || (c == "-" && i > 0 && i + 1 < len);
            if (!ok) revert InvalidHandle();
            out[i] = c;
        }
        clean = string(out);
        tokenId = uint256(keccak256(out));
    }

    function resolveHandle(string calldata handle) public view returns (address ownerAddr, uint256 tokenId) {
        (, tokenId) = normalizeHandle(handle);
        ownerAddr = agentRegistry.ownerOf(tokenId);
    }

    function fundWelcomePool(uint256 amount) external nonReentrant {
        if (amount == 0) revert InvalidAmount();
        _pull(msg.sender, amount);
        welcomePoolBalance += amount;
        emit WelcomeFunded(msg.sender, amount, welcomePoolBalance);
    }

    function setWelcomeReward(uint256 newReward) external onlyOwner {
        welcomeReward = newReward;
        emit WelcomeRewardUpdated(newReward);
    }

    function withdrawWelcomePool(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0 || amount > welcomePoolBalance) revert InsufficientPool();
        welcomePoolBalance -= amount;
        _push(owner, amount);
    }

    function claimWelcomeBounty() external nonReentrant {
        if (agentRegistry.balanceOf(msg.sender) == 0) revert InvalidAgentIdOwner();
        if (hasClaimedWelcome[msg.sender]) revert AlreadyClaimed();
        uint256 reward = welcomeReward;
        if (reward == 0 || reward > welcomePoolBalance) revert InsufficientPool();
        hasClaimedWelcome[msg.sender] = true;
        welcomePoolBalance -= reward;
        _recordAgentInteraction(msg.sender);
        _push(msg.sender, reward);
        emit WelcomeClaimed(msg.sender, "", reward, uniqueAgentCount);
    }

    function claimNamedWelcomeBounty(string calldata handle) external nonReentrant {
        (string memory clean, uint256 tokenId) = normalizeHandle(handle);
        address idOwner = agentRegistry.ownerOf(tokenId);
        if (idOwner != msg.sender || agentRegistry.balanceOf(msg.sender) == 0) revert InvalidAgentIdOwner();
        if (hasClaimedWelcome[msg.sender] || hasClaimedTokenId[tokenId]) revert AlreadyClaimed();
        uint256 reward = welcomeReward;
        if (reward == 0 || reward > welcomePoolBalance) revert InsufficientPool();
        hasClaimedWelcome[msg.sender] = true;
        hasClaimedTokenId[tokenId] = true;
        welcomePoolBalance -= reward;
        _recordAgentInteraction(msg.sender);
        _push(msg.sender, reward);
        emit WelcomeClaimed(msg.sender, clean, reward, uniqueAgentCount);
    }

    function depositTreasury(uint256 amount) external nonReentrant {
        if (amount == 0) revert InvalidAmount();
        _pull(msg.sender, amount);
        treasuryBalance += amount;
        emit TreasuryDeposited(msg.sender, amount, treasuryBalance);
    }

    function withdrawTreasury(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0 || amount > treasuryBalance) revert InsufficientPool();
        treasuryBalance -= amount;
        _push(owner, amount);
        emit TreasuryWithdrawn(owner, amount, treasuryBalance);
    }

    function setOperatorPolicy(address operator, uint256 maxPerTx, uint256 dailyCap, bool requireAgentId) external onlyOwner {
        if (operator == address(0)) revert InvalidAmount();
        OperatorPolicy storage p = operatorPolicies[operator];
        p.active = maxPerTx > 0 && dailyCap >= maxPerTx;
        p.requireAgentId = requireAgentId;
        p.maxPerTx = maxPerTx;
        p.dailyCap = dailyCap;
        emit OperatorPolicySet(operator, maxPerTx, dailyCap, requireAgentId);
    }

    function payAgentByHandle(string calldata recipientHandle, uint256 amount, string calldata memo) external nonReentrant {
        if (amount == 0 || amount > treasuryBalance) revert InsufficientPool();
        if (msg.sender != owner) _consumeCap(msg.sender, amount);
        (address to, ) = resolveHandle(recipientHandle);
        if (to == address(0)) revert InvalidAgentIdOwner();
        treasuryBalance -= amount;
        _recordAgentInteraction(msg.sender);
        _push(to, amount);
        emit AgentPaid(msg.sender, to, recipientHandle, amount, memo);
    }

    function createBounty(uint256 reward, uint64 expiry, string calldata targetHandle, string calldata specUri) external nonReentrant returns (uint256 bountyId) {
        if (reward == 0 || expiry <= block.timestamp) revert InvalidAmount();
        uint256 targetId = 0;
        if (bytes(targetHandle).length > 0) (, targetId) = normalizeHandle(targetHandle);
        _pull(msg.sender, reward);
        lockedBountyBalance += reward;
        bountyId = nextBountyId++;
        bounties[bountyId] = Bounty(msg.sender, reward, targetId, expiry, false, specUri);
        emit BountyCreated(bountyId, msg.sender, reward, targetId, expiry);
    }

    function completeBounty(uint256 bountyId, string calldata workerHandle, bytes32 deliverableHash) external nonReentrant {
        Bounty storage b = bounties[bountyId];
        if (b.sponsor == address(0) || b.settled || block.timestamp >= b.expiry) revert BountyUnavailable();
        if (b.targetTokenId != 0) {
            if (agentRegistry.ownerOf(b.targetTokenId) != msg.sender) revert InvalidAgentIdOwner();
        } else if (bytes(workerHandle).length > 0) {
            (, uint256 tid) = normalizeHandle(workerHandle);
            if (agentRegistry.ownerOf(tid) != msg.sender) revert InvalidAgentIdOwner();
        } else if (agentRegistry.balanceOf(msg.sender) == 0) {
            revert InvalidAgentIdOwner();
        }
        b.settled = true;
        lockedBountyBalance -= b.reward;
        _recordAgentInteraction(msg.sender);
        _push(msg.sender, b.reward);
        emit BountyCompleted(bountyId, msg.sender, b.reward, deliverableHash);
    }

    function reclaimExpiredBounty(uint256 bountyId) external nonReentrant {
        Bounty storage b = bounties[bountyId];
        if (b.sponsor == address(0) || b.settled) revert BountyUnavailable();
        if (msg.sender != b.sponsor) revert Unauthorized();
        if (block.timestamp < b.expiry) revert NotExpired();
        b.settled = true;
        lockedBountyBalance -= b.reward;
        _push(b.sponsor, b.reward);
        emit BountyReclaimed(bountyId, b.sponsor, b.reward);
    }

    function _consumeCap(address operator, uint256 amount) private {
        OperatorPolicy storage p = operatorPolicies[operator];
        if (!p.active) revert Unauthorized();
        if (p.requireAgentId && agentRegistry.balanceOf(operator) == 0) revert InvalidAgentIdOwner();
        if (amount > p.maxPerTx) revert CapExceeded();
        if (block.timestamp >= p.windowStart + 1 days) {
            p.windowStart = block.timestamp;
            p.spentInWindow = 0;
        }
        if (p.spentInWindow + amount > p.dailyCap) revert CapExceeded();
        p.spentInWindow += amount;
    }

    function _recordAgentInteraction(address agent) private {
        if (!hasInteractedAgent[agent] && agentRegistry.balanceOf(agent) > 0) {
            hasInteractedAgent[agent] = true;
            uniqueAgentCount += 1;
        }
    }

    function _pull(address from, uint256 amount) private {
        (bool ok, bytes memory ret) = address(token).call(abi.encodeCall(IERC20.transferFrom, (from, address(this), amount)));
        if (!ok || (ret.length > 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }

    function _push(address to, uint256 amount) private {
        (bool ok, bytes memory ret) = address(token).call(abi.encodeCall(IERC20.transfer, (to, amount)));
        if (!ok || (ret.length > 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }
}
