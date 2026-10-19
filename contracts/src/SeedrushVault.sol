// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title SeedrushVault
/// @notice One vault per game per UTC day. Every entrant pays the same fee into it and
///         gets one ranked run. After the day ends the operator posts the top three
///         verified wallets; they split the vault 60/25/15 after the platform fee.
/// @dev Testnet prototype, not audited. The constructor refuses any chain except Base
///      Sepolia and local Anvil. Every ETH exit is a pull by the recipient.
contract SeedrushVault is Ownable2Step, Pausable, ReentrancyGuard {
    enum Status {
        Open,
        Results,
        Cancelled
    }

    struct Vault {
        uint128 pool;
        uint128 entryFee;
        uint32 entries;
        uint16 feeBps;
        Status status;
        uint8 claimedMask;
        bool feeCollected;
        uint64 claimsOpenAt;
        uint128 fee;
        address[3] winners;
        uint128[3] prizes;
    }

    uint256 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 1_000;
    uint128 public constant MAX_ENTRY_FEE = 1 ether;
    uint32 public constant MIN_ENTRIES = 2;
    uint64 public constant MIN_CHALLENGE_DELAY = 10 minutes;
    uint64 public constant MAX_CHALLENGE_DELAY = 7 days;
    uint64 public constant RESULTS_DEADLINE = 7 days;
    uint64 public constant CLAIM_PERIOD = 90 days;

    /// @dev Shares of the payout for 1st, 2nd and 3rd. Places with no winner go to 1st.
    uint256 public constant SHARE_SECOND = 2_500;
    uint256 public constant SHARE_THIRD = 1_500;

    address public operator;
    uint16 public feeBps;
    uint64 public challengeDelay;

    /// @notice Total owed to entrants and winners. Invariant: balance >= totalLiabilities + accruedFees.
    uint256 public totalLiabilities;
    uint256 public accruedFees;

    mapping(uint32 game => uint128 fee) public entryFee;
    mapping(uint32 game => mapping(uint32 day => Vault)) private _vaults;
    mapping(uint32 game => mapping(uint32 day => mapping(address player => bool))) public hasEntered;
    mapping(uint32 game => mapping(uint32 day => mapping(address player => bool))) public refunded;

    event Entered(uint32 indexed game, uint32 indexed day, address indexed player, uint256 fee);
    event ResultsSubmitted(
        uint32 indexed game, uint32 indexed day, address[3] winners, uint128[3] prizes, uint64 claimsOpenAt
    );
    event ResultsRevoked(uint32 indexed game, uint32 indexed day);
    event Cancelled(uint32 indexed game, uint32 indexed day);
    event Claimed(uint32 indexed game, uint32 indexed day, address indexed winner, uint256 amount);
    event Refunded(uint32 indexed game, uint32 indexed day, address indexed player, uint256 amount);
    event FeeCollected(uint32 indexed game, uint32 indexed day, uint256 amount);
    event UnclaimedSwept(uint32 indexed game, uint32 indexed day, uint256 amount);
    event FeesWithdrawn(address indexed to, uint256 amount);
    event EntryFeeSet(uint32 indexed game, uint128 fee);
    event FeeBpsSet(uint16 feeBps);
    event OperatorSet(address operator);
    event ChallengeDelaySet(uint64 delay);

    error UnsupportedChain();
    error NotOperator();
    error GameClosed();
    error WrongFee();
    error AlreadyEntered();
    error DayNotOver();
    error WrongStatus();
    error TooFewEntries();
    error BadWinners();
    error ChallengeWindow();
    error ClaimsClosed();
    error NothingToClaim();
    error CannotCancel();
    error NotEntered();
    error AlreadyRefunded();
    error OutOfBounds();
    error TransferFailed();

    modifier onlyOperator() {
        if (msg.sender != operator) revert NotOperator();
        _;
    }

    constructor(address owner_, address operator_, uint16 feeBps_, uint64 challengeDelay_) Ownable(owner_) {
        if (block.chainid != 84532 && block.chainid != 31337) revert UnsupportedChain();
        _setOperator(operator_);
        _setFeeBps(feeBps_);
        _setChallengeDelay(challengeDelay_);
    }

    // ------------------------------------------------------------------ players

    /// @notice Pays today's entry for `game`. One entry per wallet per game per UTC day.
    function enter(uint32 game) external payable whenNotPaused {
        uint32 day = today();
        Vault storage v = _vaults[game][day];
        if (v.entries == 0) {
            uint128 fee = entryFee[game];
            if (fee == 0) revert GameClosed();
            v.entryFee = fee;
            v.feeBps = feeBps;
        }
        if (msg.value != v.entryFee) revert WrongFee();
        if (hasEntered[game][day][msg.sender]) revert AlreadyEntered();

        hasEntered[game][day][msg.sender] = true;
        v.entries += 1;
        v.pool += uint128(msg.value);
        totalLiabilities += msg.value;
        emit Entered(game, day, msg.sender, msg.value);
    }

    /// @notice Pulls a prize once claims are open.
    function claim(uint32 game, uint32 day) external nonReentrant whenNotPaused {
        Vault storage v = _vaults[game][day];
        if (v.status != Status.Results) revert WrongStatus();
        if (block.timestamp < v.claimsOpenAt) revert ChallengeWindow();
        if (block.timestamp >= uint256(v.claimsOpenAt) + CLAIM_PERIOD) revert ClaimsClosed();

        uint256 amount;
        for (uint8 i = 0; i < 3; i++) {
            if (v.winners[i] == msg.sender && v.claimedMask & (uint8(1) << i) == 0) {
                v.claimedMask |= uint8(1) << i;
                amount = v.prizes[i];
                break;
            }
        }
        if (amount == 0) revert NothingToClaim();

        totalLiabilities -= amount;
        emit Claimed(game, day, msg.sender, amount);
        _send(msg.sender, amount);
    }

    /// @notice Returns the entry fee from a cancelled vault. Works while paused.
    function refund(uint32 game, uint32 day) external nonReentrant {
        Vault storage v = _vaults[game][day];
        if (v.status != Status.Cancelled) revert WrongStatus();
        if (!hasEntered[game][day][msg.sender]) revert NotEntered();
        if (refunded[game][day][msg.sender]) revert AlreadyRefunded();

        refunded[game][day][msg.sender] = true;
        uint256 amount = v.entryFee;
        totalLiabilities -= amount;
        emit Refunded(game, day, msg.sender, amount);
        _send(msg.sender, amount);
    }

    /// @notice Cancels a vault so entrants can take their fee back.
    /// @dev Anyone may cancel once the day is over with too few entries, or once the
    ///      results deadline passes with no results. The owner or operator may cancel
    ///      an unfinished vault after its day, or revoke-and-cancel during the challenge window.
    function cancel(uint32 game, uint32 day) external {
        Vault storage v = _vaults[game][day];
        if (v.entries == 0) revert WrongStatus();
        if (day >= today()) revert DayNotOver();

        bool privileged = msg.sender == owner() || msg.sender == operator;
        uint256 dayEnd = (uint256(day) + 1) * 1 days;
        if (v.status == Status.Open) {
            bool tooFew = v.entries < MIN_ENTRIES;
            bool late = block.timestamp >= dayEnd + RESULTS_DEADLINE;
            if (!privileged && !tooFew && !late) revert CannotCancel();
        } else if (v.status == Status.Results) {
            if (msg.sender != owner() || block.timestamp >= v.claimsOpenAt) revert CannotCancel();
            _clearResults(v);
        } else {
            revert WrongStatus();
        }
        v.status = Status.Cancelled;
        emit Cancelled(game, day);
    }

    // ----------------------------------------------------------------- operator

    /// @notice Posts the ranked winners for a finished day, best first. Ties are broken
    ///         off-chain by the earliest verified run.
    function submitResults(uint32 game, uint32 day, address[] calldata winners) external onlyOperator whenNotPaused {
        Vault storage v = _vaults[game][day];
        if (v.status != Status.Open) revert WrongStatus();
        if (day >= today()) revert DayNotOver();
        if (block.timestamp >= (uint256(day) + 1) * 1 days + RESULTS_DEADLINE) revert ClaimsClosed();
        if (v.entries < MIN_ENTRIES) revert TooFewEntries();
        uint256 n = winners.length;
        if (n == 0 || n > 3 || n > v.entries) revert BadWinners();
        for (uint256 i = 0; i < n; i++) {
            address w = winners[i];
            if (w == address(0) || !hasEntered[game][day][w]) revert BadWinners();
            for (uint256 j = 0; j < i; j++) {
                if (winners[j] == w) revert BadWinners();
            }
            v.winners[i] = w;
        }

        uint128 fee = uint128((uint256(v.pool) * v.feeBps) / BPS);
        uint128 payout = v.pool - fee;
        uint128 second = n >= 2 ? uint128((uint256(payout) * SHARE_SECOND) / BPS) : 0;
        uint128 third = n == 3 ? uint128((uint256(payout) * SHARE_THIRD) / BPS) : 0;
        v.prizes[0] = payout - second - third;
        v.prizes[1] = second;
        v.prizes[2] = third;
        v.fee = fee;
        v.status = Status.Results;
        v.claimsOpenAt = uint64(block.timestamp) + challengeDelay;
        emit ResultsSubmitted(game, day, v.winners, v.prizes, v.claimsOpenAt);
    }

    // -------------------------------------------------------------------- owner

    /// @notice Withdraws posted results during the challenge window so the operator can resubmit.
    function revokeResults(uint32 game, uint32 day) external onlyOwner {
        Vault storage v = _vaults[game][day];
        if (v.status != Status.Results) revert WrongStatus();
        if (block.timestamp >= v.claimsOpenAt) revert ChallengeWindow();
        _clearResults(v);
        v.status = Status.Open;
        emit ResultsRevoked(game, day);
    }

    /// @notice Moves a settled vault's platform fee into withdrawable fees. Anyone may call.
    function collectFee(uint32 game, uint32 day) external {
        Vault storage v = _vaults[game][day];
        if (v.status != Status.Results || block.timestamp < v.claimsOpenAt) revert WrongStatus();
        if (v.feeCollected) revert NothingToClaim();
        v.feeCollected = true;
        totalLiabilities -= v.fee;
        accruedFees += v.fee;
        emit FeeCollected(game, day, v.fee);
    }

    /// @notice After the claim period, unclaimed prizes become platform fees.
    function sweepUnclaimed(uint32 game, uint32 day) external onlyOwner {
        Vault storage v = _vaults[game][day];
        if (v.status != Status.Results) revert WrongStatus();
        if (block.timestamp < uint256(v.claimsOpenAt) + CLAIM_PERIOD) revert ClaimsClosed();
        uint256 amount;
        for (uint8 i = 0; i < 3; i++) {
            if (v.prizes[i] != 0 && v.claimedMask & (uint8(1) << i) == 0) {
                v.claimedMask |= uint8(1) << i;
                amount += v.prizes[i];
            }
        }
        if (amount == 0) revert NothingToClaim();
        totalLiabilities -= amount;
        accruedFees += amount;
        emit UnclaimedSwept(game, day, amount);
    }

    function withdrawFees(address to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0) || amount == 0 || amount > accruedFees) revert OutOfBounds();
        accruedFees -= amount;
        emit FeesWithdrawn(to, amount);
        _send(to, amount);
    }

    /// @notice Sets the entry fee for `game`. Zero closes the game to new vaults.
    ///         A vault keeps the fee it opened with.
    function setEntryFee(uint32 game, uint128 fee) external onlyOwner {
        if (fee > MAX_ENTRY_FEE) revert OutOfBounds();
        entryFee[game] = fee;
        emit EntryFeeSet(game, fee);
    }

    function setFeeBps(uint16 feeBps_) external onlyOwner {
        _setFeeBps(feeBps_);
    }

    function setOperator(address operator_) external onlyOwner {
        _setOperator(operator_);
    }

    function setChallengeDelay(uint64 delay) external onlyOwner {
        _setChallengeDelay(delay);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    // --------------------------------------------------------------------- views

    function today() public view returns (uint32) {
        return uint32(block.timestamp / 1 days);
    }

    function getVault(uint32 game, uint32 day) external view returns (Vault memory) {
        return _vaults[game][day];
    }

    function isClaimed(uint32 game, uint32 day, uint8 place) external view returns (bool) {
        return _vaults[game][day].claimedMask & (uint8(1) << place) != 0;
    }

    // ------------------------------------------------------------------ internal

    function _clearResults(Vault storage v) private {
        delete v.winners;
        delete v.prizes;
        v.fee = 0;
        v.claimsOpenAt = 0;
    }

    function _setOperator(address operator_) private {
        if (operator_ == address(0)) revert OutOfBounds();
        operator = operator_;
        emit OperatorSet(operator_);
    }

    function _setFeeBps(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert OutOfBounds();
        feeBps = feeBps_;
        emit FeeBpsSet(feeBps_);
    }

    function _setChallengeDelay(uint64 delay) private {
        if (delay < MIN_CHALLENGE_DELAY || delay > MAX_CHALLENGE_DELAY) revert OutOfBounds();
        challengeDelay = delay;
        emit ChallengeDelaySet(delay);
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
