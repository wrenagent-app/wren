// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title WrenStaking
/// @notice Stake $WREN and share a $WREN reward pool.
///
/// - No lock and no fee: a staker can withdraw their stake and claim their rewards at any time.
/// - Rewards only come from pools the owner funds with `notifyRewardAmount`. A pool is paid out evenly,
///   second by second, over `rewardsDuration`, and each second is split by each staker's share of the
///   total staked at that moment. There is no fixed rate: it follows the pool size and the total staked.
/// - The owner can never move staked tokens, rewards already earned, or rewards still scheduled in a
///   funded pool. The owner can only take back `unallocated`: rewards that fell due while nothing was
///   staked, plus the rounding remainder of each pool.
///
/// Based on Synthetix StakingRewards (MIT), with one token for both stake and reward. Stake amounts are
/// credited by the balance change, so a token that takes a fee on transfer is credited what arrived.
contract WrenStaking is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MIN_DURATION = 1 days;
    uint256 public constant MAX_DURATION = 365 days;

    /// @notice The token staked and paid out as reward ($WREN).
    IERC20 public immutable token;

    /// @notice Total staked, and each staker's stake.
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;

    /// @notice End of the current pool, its payout per second, and the length of the next pool.
    uint256 public periodFinish;
    uint256 public rewardRate;
    uint256 public rewardsDuration;

    uint256 public lastUpdateTime;
    uint256 public rewardPerTokenStored; // scaled by 1e18
    mapping(address => uint256) public userRewardPerTokenPaid;
    mapping(address => uint256) public rewards;

    /// @notice Rewards that fell due while nothing was staked, plus pool rounding: owed to no one.
    uint256 public unallocated;
    /// @notice Rewards that fell due to stakers so far, and rewards paid to them so far.
    uint256 public rewardsEmitted;
    uint256 public rewardsPaid;

    event Staked(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event RewardPaid(address indexed user, uint256 reward);
    event RewardAdded(uint256 funded, uint256 recycled, uint256 rewardRate, uint256 periodFinish);
    event RewardsDurationUpdated(uint256 newDuration);
    event UnallocatedWithdrawn(address indexed to, uint256 amount);
    event Recovered(address indexed tokenAddress, address indexed to, uint256 amount);

    error ZeroAmount();
    error InsufficientStake();
    error BadDuration();
    error PoolActive();
    error RewardTooSmall();
    error NotEnoughRewardTokens();
    error StakingToken();
    error RenounceDisabled();

    constructor(IERC20 token_, address owner_, uint256 duration_) Ownable(owner_) {
        if (duration_ < MIN_DURATION || duration_ > MAX_DURATION) revert BadDuration();
        token = token_;
        rewardsDuration = duration_;
        emit RewardsDurationUpdated(duration_);
    }

    // ---------------------------------------------------------------- views

    function lastTimeRewardApplicable() public view returns (uint256) {
        return block.timestamp < periodFinish ? block.timestamp : periodFinish;
    }

    function rewardPerToken() public view returns (uint256) {
        if (totalSupply == 0) return rewardPerTokenStored;
        return rewardPerTokenStored + (lastTimeRewardApplicable() - lastUpdateTime) * rewardRate * 1e18 / totalSupply;
    }

    /// @notice Rewards `account` can claim now.
    function earned(address account) public view returns (uint256) {
        return balanceOf[account] * (rewardPerToken() - userRewardPerTokenPaid[account]) / 1e18 + rewards[account];
    }

    /// @notice Rewards the current pool pays out in total, at the current rate.
    function getRewardForDuration() external view returns (uint256) {
        return rewardRate * rewardsDuration;
    }

    /// @notice Rewards still to be paid out by the current pool.
    function rewardsScheduled() public view returns (uint256) {
        return block.timestamp < periodFinish ? (periodFinish - block.timestamp) * rewardRate : 0;
    }

    /// @notice Rewards that fell due to stakers and are not claimed yet (an upper bound: rounding favours the contract).
    function rewardsOwed() public view returns (uint256) {
        uint256 due = rewardsEmitted;
        uint256 dt = lastTimeRewardApplicable() - lastUpdateTime;
        if (totalSupply > 0) due += dt * rewardRate;
        return due - rewardsPaid;
    }

    /// @notice Everything the app shows, in one call.
    function info(address account)
        external
        view
        returns (
            uint256 totalStaked,
            uint256 rate,
            uint256 finish,
            uint256 duration,
            uint256 staked,
            uint256 earnedNow,
            uint256 walletBalance,
            uint256 allowance
        )
    {
        totalStaked = totalSupply;
        rate = rewardRate;
        finish = periodFinish;
        duration = rewardsDuration;
        if (account != address(0)) {
            staked = balanceOf[account];
            earnedNow = earned(account);
            walletBalance = token.balanceOf(account);
            allowance = token.allowance(account, address(this));
        }
    }

    // ---------------------------------------------------------------- stakers

    function stake(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        _update(msg.sender);
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = token.balanceOf(address(this)) - before;
        if (received == 0) revert ZeroAmount();
        totalSupply += received;
        balanceOf[msg.sender] += received;
        emit Staked(msg.sender, received);
    }

    function withdraw(uint256 amount) external nonReentrant {
        _update(msg.sender);
        _withdraw(amount);
    }

    function getReward() external nonReentrant {
        _update(msg.sender);
        _payReward();
    }

    /// @notice Withdraw the whole stake and claim all rewards.
    function exit() external nonReentrant {
        _update(msg.sender);
        uint256 amount = balanceOf[msg.sender];
        if (amount > 0) _withdraw(amount);
        _payReward();
    }

    // ---------------------------------------------------------------- owner

    /// @notice Fund a pool: `amount` is pulled from the owner (approve it first) and paid out over
    /// `rewardsDuration` from now, together with whatever the current pool has not paid out yet and
    /// `unallocated`. `amount` may be 0 to restart with those alone.
    function notifyRewardAmount(uint256 amount) external onlyOwner nonReentrant {
        _update(address(0));
        uint256 funded;
        if (amount > 0) {
            uint256 before = token.balanceOf(address(this));
            token.safeTransferFrom(msg.sender, address(this), amount);
            funded = token.balanceOf(address(this)) - before;
        }
        uint256 recycled = unallocated;
        uint256 total = funded + recycled + rewardsScheduled();
        uint256 rate = total / rewardsDuration;
        if (rate == 0) revert RewardTooSmall();
        unallocated = total - rate * rewardsDuration;
        rewardRate = rate;
        lastUpdateTime = block.timestamp;
        periodFinish = block.timestamp + rewardsDuration;
        // every token the pool promises is already in the contract, on top of stakes and unclaimed rewards
        if (token.balanceOf(address(this)) < totalSupply + rewardsOwed() + unallocated + rate * rewardsDuration) {
            revert NotEnoughRewardTokens();
        }
        emit RewardAdded(funded, recycled, rate, periodFinish);
    }

    /// @notice Length of the next pool. Only between pools.
    function setRewardsDuration(uint256 duration_) external onlyOwner {
        if (block.timestamp < periodFinish) revert PoolActive();
        if (duration_ < MIN_DURATION || duration_ > MAX_DURATION) revert BadDuration();
        rewardsDuration = duration_;
        emit RewardsDurationUpdated(duration_);
    }

    /// @notice Take back rewards that are owed to no one (see `unallocated`).
    function withdrawUnallocated(address to) external onlyOwner nonReentrant {
        _update(address(0));
        uint256 amount = unallocated;
        if (amount == 0) revert ZeroAmount();
        unallocated = 0;
        token.safeTransfer(to, amount);
        emit UnallocatedWithdrawn(to, amount);
    }

    /// @notice Return another token sent here by mistake. Never the staking token.
    function recoverERC20(IERC20 other, address to, uint256 amount) external onlyOwner {
        if (address(other) == address(token)) revert StakingToken();
        other.safeTransfer(to, amount);
        emit Recovered(address(other), to, amount);
    }

    /// @notice Ownership can be handed over (two steps), not dropped.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    // ---------------------------------------------------------------- internal

    function _update(address account) internal {
        uint256 t = lastTimeRewardApplicable();
        if (t > lastUpdateTime) {
            uint256 due = (t - lastUpdateTime) * rewardRate;
            if (totalSupply == 0) unallocated += due;
            else {
                rewardPerTokenStored += due * 1e18 / totalSupply;
                rewardsEmitted += due;
            }
        }
        lastUpdateTime = t;
        if (account != address(0)) {
            rewards[account] = earned(account);
            userRewardPerTokenPaid[account] = rewardPerTokenStored;
        }
    }

    function _withdraw(uint256 amount) internal {
        if (amount == 0) revert ZeroAmount();
        if (amount > balanceOf[msg.sender]) revert InsufficientStake();
        totalSupply -= amount;
        balanceOf[msg.sender] -= amount;
        token.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function _payReward() internal {
        uint256 reward = rewards[msg.sender];
        if (reward > 0) {
            rewards[msg.sender] = 0;
            rewardsPaid += reward;
            token.safeTransfer(msg.sender, reward);
            emit RewardPaid(msg.sender, reward);
        }
    }
}
