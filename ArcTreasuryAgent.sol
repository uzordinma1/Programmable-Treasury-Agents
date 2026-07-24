// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/// @notice Policy-enforced treasury for Arc native USDC.
/// @dev The off-chain agent can propose actions, but this contract enforces
/// allowlists, spend limits, reserve requirements, and human approvals.
contract ArcTreasuryAgent {
    struct Policy {
        uint256 singlePaymentLimit;
        uint256 dailySpendLimit;
        uint256 minReserve;
        uint256 autoApprovalLimit;
    }

    struct Proposal {
        address proposer;
        address target;
        uint256 amount;
        bytes data;
        bytes32 memoHash;
        uint64 createdAt;
        bool approved;
        bool executed;
        bool canceled;
    }

    address public immutable owner;
    address public agent;
    Policy public policy;

    uint256 public proposalCount;
    uint256 public spendWindowStart;
    uint256 public spentInWindow;

    mapping(address => bool) public allowedTargets;
    mapping(uint256 => Proposal) private proposals;

    bool private locked;

    event AgentUpdated(address indexed oldAgent, address indexed newAgent);
    event PolicyUpdated(
        uint256 singlePaymentLimit,
        uint256 dailySpendLimit,
        uint256 minReserve,
        uint256 autoApprovalLimit
    );
    event TargetAllowed(address indexed target, bool allowed);
    event TreasuryFunded(address indexed from, uint256 amount);
    event ProposalCreated(
        uint256 indexed proposalId,
        address indexed proposer,
        address indexed target,
        uint256 amount,
        bytes32 memoHash,
        bool needsApproval
    );
    event ProposalApproved(uint256 indexed proposalId, address indexed approver);
    event ProposalCanceled(uint256 indexed proposalId, address indexed canceler);
    event ProposalExecuted(uint256 indexed proposalId, address indexed target, uint256 amount);
    event OwnerWithdrawal(address indexed to, uint256 amount);

    error OnlyOwner();
    error OnlyAgentOrOwner();
    error InvalidAddress();
    error InvalidAmount();
    error InvalidPolicy();
    error TargetNotAllowed();
    error ProposalMissing();
    error ProposalUnavailable();
    error ApprovalRequired();
    error SinglePaymentLimitExceeded();
    error DailySpendLimitExceeded();
    error ReserveRequirementFailed();
    error TransferFailed();
    error ReentrantCall();

    constructor(
        address _owner,
        address _agent,
        uint256 _singlePaymentLimit,
        uint256 _dailySpendLimit,
        uint256 _minReserve,
        uint256 _autoApprovalLimit
    ) payable {
        if (_owner == address(0)) revert InvalidAddress();
        if (_agent == address(0)) revert InvalidAddress();

        owner = _owner;
        agent = _agent;
        spendWindowStart = block.timestamp;

        _setPolicy(_singlePaymentLimit, _dailySpendLimit, _minReserve, _autoApprovalLimit);

        if (msg.value > 0) {
            emit TreasuryFunded(msg.sender, msg.value);
        }
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    modifier onlyAgentOrOwner() {
        if (msg.sender != agent && msg.sender != owner) revert OnlyAgentOrOwner();
        _;
    }

    modifier nonReentrant() {
        if (locked) revert ReentrantCall();
        locked = true;
        _;
        locked = false;
    }

    receive() external payable {
        emit TreasuryFunded(msg.sender, msg.value);
    }

    function fundTreasury() external payable {
        if (msg.value == 0) revert InvalidAmount();
        emit TreasuryFunded(msg.sender, msg.value);
    }

    function setAgent(address newAgent) external onlyOwner {
        if (newAgent == address(0)) revert InvalidAddress();
        address oldAgent = agent;
        agent = newAgent;
        emit AgentUpdated(oldAgent, newAgent);
    }

    function setPolicy(
        uint256 singlePaymentLimit,
        uint256 dailySpendLimit,
        uint256 minReserve,
        uint256 autoApprovalLimit
    ) external onlyOwner {
        _setPolicy(singlePaymentLimit, dailySpendLimit, minReserve, autoApprovalLimit);
    }

    function setTargetAllowed(address target, bool allowed) external onlyOwner {
        if (target == address(0)) revert InvalidAddress();
        allowedTargets[target] = allowed;
        emit TargetAllowed(target, allowed);
    }

    function proposeAction(
        address target,
        uint256 amount,
        bytes calldata data,
        bytes32 memoHash
    ) external onlyAgentOrOwner returns (uint256 proposalId) {
        _validateAction(target, amount);

        proposalId = ++proposalCount;
        Proposal storage proposal = proposals[proposalId];
        proposal.proposer = msg.sender;
        proposal.target = target;
        proposal.amount = amount;
        proposal.data = data;
        proposal.memoHash = memoHash;
        proposal.createdAt = uint64(block.timestamp);

        bool needsApproval = amount > policy.autoApprovalLimit;
        emit ProposalCreated(proposalId, msg.sender, target, amount, memoHash, needsApproval);
    }

    function approveProposal(uint256 proposalId) external onlyOwner {
        Proposal storage proposal = _availableProposal(proposalId);
        proposal.approved = true;
        emit ProposalApproved(proposalId, msg.sender);
    }

    function cancelProposal(uint256 proposalId) external onlyAgentOrOwner {
        Proposal storage proposal = _availableProposal(proposalId);
        if (msg.sender != owner && msg.sender != proposal.proposer) revert OnlyAgentOrOwner();

        proposal.canceled = true;
        emit ProposalCanceled(proposalId, msg.sender);
    }

    function executeProposal(uint256 proposalId) external onlyAgentOrOwner nonReentrant {
        Proposal storage proposal = _availableProposal(proposalId);
        if (!proposal.approved && proposal.amount > policy.autoApprovalLimit) {
            revert ApprovalRequired();
        }
        if (!allowedTargets[proposal.target]) revert TargetNotAllowed();

        _validateSpend(proposal.amount);
        proposal.executed = true;
        _recordSpend(proposal.amount);

        bytes memory data = proposal.data;
        (bool ok,) = proposal.target.call{value: proposal.amount}(data);
        if (!ok) revert TransferFailed();

        emit ProposalExecuted(proposalId, proposal.target, proposal.amount);
    }

    function withdraw(uint256 amount, address payable to) external onlyOwner nonReentrant {
        if (to == address(0)) revert InvalidAddress();
        if (amount == 0) revert InvalidAmount();
        if (amount > address(this).balance) revert InvalidAmount();

        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit OwnerWithdrawal(to, amount);
    }

    function getProposal(uint256 proposalId)
        external
        view
        returns (
            address proposer,
            address target,
            uint256 amount,
            bytes memory data,
            bytes32 memoHash,
            uint64 createdAt,
            bool approved,
            bool executed,
            bool canceled,
            bool needsApproval
        )
    {
        Proposal storage proposal = proposals[proposalId];
        if (proposal.createdAt == 0) revert ProposalMissing();

        return (
            proposal.proposer,
            proposal.target,
            proposal.amount,
            proposal.data,
            proposal.memoHash,
            proposal.createdAt,
            proposal.approved,
            proposal.executed,
            proposal.canceled,
            proposal.amount > policy.autoApprovalLimit
        );
    }

    function treasuryBalance() external view returns (uint256) {
        return address(this).balance;
    }

    function currentWindowSpend() external view returns (uint256 windowStart, uint256 spent) {
        if (block.timestamp >= spendWindowStart + 1 days) {
            return (block.timestamp, 0);
        }

        return (spendWindowStart, spentInWindow);
    }

    function canExecute(uint256 proposalId) external view returns (bool executable, string memory reason) {
        Proposal storage proposal = proposals[proposalId];
        if (proposal.createdAt == 0) return (false, "proposal missing");
        if (proposal.executed || proposal.canceled) return (false, "proposal unavailable");
        if (!proposal.approved && proposal.amount > policy.autoApprovalLimit) return (false, "approval required");
        if (!allowedTargets[proposal.target]) return (false, "target not allowed");
        if (proposal.amount == 0) return (false, "invalid amount");
        if (proposal.amount > policy.singlePaymentLimit) return (false, "single payment limit exceeded");
        if (address(this).balance < proposal.amount + policy.minReserve) {
            return (false, "reserve requirement failed");
        }

        uint256 spent = block.timestamp >= spendWindowStart + 1 days ? 0 : spentInWindow;
        if (spent + proposal.amount > policy.dailySpendLimit) return (false, "daily spend limit exceeded");

        return (true, "");
    }

    function _setPolicy(
        uint256 singlePaymentLimit,
        uint256 dailySpendLimit,
        uint256 minReserve,
        uint256 autoApprovalLimit
    ) private {
        if (singlePaymentLimit == 0 || dailySpendLimit == 0) revert InvalidPolicy();
        if (dailySpendLimit < singlePaymentLimit) revert InvalidPolicy();
        if (autoApprovalLimit > singlePaymentLimit) revert InvalidPolicy();

        policy = Policy({
            singlePaymentLimit: singlePaymentLimit,
            dailySpendLimit: dailySpendLimit,
            minReserve: minReserve,
            autoApprovalLimit: autoApprovalLimit
        });

        emit PolicyUpdated(singlePaymentLimit, dailySpendLimit, minReserve, autoApprovalLimit);
    }

    function _validateAction(address target, uint256 amount) private view {
        if (target == address(0)) revert InvalidAddress();
        if (amount == 0) revert InvalidAmount();
        if (!allowedTargets[target]) revert TargetNotAllowed();
        if (amount > policy.singlePaymentLimit) revert SinglePaymentLimitExceeded();
    }

    function _validateSpend(uint256 amount) private view {
        if (amount > policy.singlePaymentLimit) revert SinglePaymentLimitExceeded();
        if (address(this).balance < amount + policy.minReserve) revert ReserveRequirementFailed();

        uint256 spent = block.timestamp >= spendWindowStart + 1 days ? 0 : spentInWindow;
        if (spent + amount > policy.dailySpendLimit) revert DailySpendLimitExceeded();
    }

    function _recordSpend(uint256 amount) private {
        if (block.timestamp >= spendWindowStart + 1 days) {
            spendWindowStart = block.timestamp;
            spentInWindow = 0;
        }

        spentInWindow += amount;
    }

    function _availableProposal(uint256 proposalId) private view returns (Proposal storage proposal) {
        proposal = proposals[proposalId];
        if (proposal.createdAt == 0) revert ProposalMissing();
        if (proposal.executed || proposal.canceled) revert ProposalUnavailable();
    }
}
