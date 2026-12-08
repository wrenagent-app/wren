const { expect } = require('chai');
const { ethers } = require('hardhat');
const { time } = require('@nomicfoundation/hardhat-network-helpers');

const E = (n) => ethers.parseEther(String(n));
const DAY = 86400n;
const DUR = 30n * DAY;

async function setup({ fee = false } = {}) {
  const [owner, a, b, c, other] = await ethers.getSigners();
  const T = await ethers.getContractFactory(fee ? 'MockFeeToken' : 'MockERC20');
  const token = await T.deploy();
  const S = await ethers.getContractFactory('WrenStaking');
  const st = await S.deploy(await token.getAddress(), owner.address, DUR);
  const addr = await st.getAddress();
  for (const s of [owner, a, b, c]) {
    await token.mint(s.address, E(1_000_000));
    await token.connect(s).approve(addr, ethers.MaxUint256);
  }
  return { st, token, owner, a, b, c, other, addr };
}
const near = (x, y, tol = E('0.001')) => expect(x > y ? x - y : y - x).to.be.lte(tol, `${x} vs ${y}`);

describe('WrenStaking', () => {
  it('stake and withdraw give back exactly what went in, with no lock', async () => {
    const { st, token, a } = await setup();
    const b0 = await token.balanceOf(a.address);
    await st.connect(a).stake(E(1000));
    expect(await st.balanceOf(a.address)).to.equal(E(1000));
    expect(await st.totalSupply()).to.equal(E(1000));
    await st.connect(a).withdraw(E(400)); // same block range, no waiting
    await st.connect(a).withdraw(E(600));
    expect(await token.balanceOf(a.address)).to.equal(b0);
    expect(await st.totalSupply()).to.equal(0n);
  });

  it('one staker receives the whole pool over the period', async () => {
    const { st, token, owner, a } = await setup();
    await st.connect(a).stake(E(1000));
    await st.connect(owner).notifyRewardAmount(E(30_000));
    await time.increase(DUR + 10n);
    const b0 = await token.balanceOf(a.address);
    await st.connect(a).getReward();
    const got = (await token.balanceOf(a.address)) - b0;
    near(got, E(30_000), E('0.01'));
    expect(got).to.be.lte(E(30_000));
  });

  it('splits each second by share of the total staked', async () => {
    const { st, owner, a, b } = await setup();
    await st.connect(a).stake(E(1000));
    await st.connect(b).stake(E(3000));
    await st.connect(owner).notifyRewardAmount(E(40_000));
    await time.increase(DUR);
    const ea = await st.earned(a.address), eb = await st.earned(b.address);
    near(ea * 3n, eb, E('0.01'));
    near(ea + eb, E(40_000), E('0.01'));
  });

  it('a late staker earns only from the moment they stake', async () => {
    const { st, owner, a, b } = await setup();
    await st.connect(a).stake(E(1000));
    await st.connect(owner).notifyRewardAmount(E(30_000)); // 1000 a day
    await time.increase(10n * DAY);
    await st.connect(b).stake(E(1000));
    await time.increase(20n * DAY);
    near(await st.earned(a.address), E(10_000 + 10_000), E(2));
    near(await st.earned(b.address), E(10_000), E(2));
  });

  it('withdrawing keeps rewards already earned, and exit pays both', async () => {
    const { st, token, owner, a } = await setup();
    await st.connect(a).stake(E(1000));
    await st.connect(owner).notifyRewardAmount(E(30_000));
    await time.increase(15n * DAY);
    await st.connect(a).withdraw(E(1000));
    const kept = await st.earned(a.address);
    near(kept, E(15_000), E(2));
    await time.increase(5n * DAY);
    expect(await st.earned(a.address)).to.equal(kept); // nothing staked, nothing more earned
    await st.connect(a).stake(E(500));
    await time.increase(DAY);
    const b0 = await token.balanceOf(a.address);
    await st.connect(a).exit();
    expect(await st.balanceOf(a.address)).to.equal(0n);
    const back = (await token.balanceOf(a.address)) - b0;
    near(back, E(500) + kept + E(1000), E(2));
  });

  it('rewards due while nothing is staked are unallocated: recycled or withdrawn, never lost', async () => {
    const { st, token, owner, a, other } = await setup();
    await st.connect(owner).notifyRewardAmount(E(30_000));
    await time.increase(10n * DAY);
    await st.connect(a).stake(E(1000));
    near(await st.unallocated(), E(10_000), E(2));
    await time.increase(25n * DAY);
    // only the unallocated part can leave through the owner
    await st.connect(owner).withdrawUnallocated(other.address);
    near(await token.balanceOf(other.address), E(10_000), E(2));
    expect(await st.unallocated()).to.equal(0n);
    await st.connect(a).exit();
    near(await token.balanceOf(a.address), E(1_000_000 + 20_000), E(2));
  });

  it('recycles unallocated rewards into the next pool', async () => {
    const { st, owner, a } = await setup();
    await st.connect(owner).notifyRewardAmount(E(30_000));
    await time.increase(DUR + 1n);
    await st.connect(a).stake(E(1000));
    near(await st.unallocated(), E(30_000), E(1));
    await st.connect(owner).notifyRewardAmount(0); // restart with the unallocated rewards alone
    await time.increase(DUR + 1n);
    near(await st.earned(a.address), E(30_000), E(1));
  });

  it('a new pool during a running one keeps what is not paid out yet', async () => {
    const { st, owner, a } = await setup();
    await st.connect(a).stake(E(1000));
    await st.connect(owner).notifyRewardAmount(E(30_000));
    await time.increase(10n * DAY);
    await st.connect(owner).notifyRewardAmount(E(30_000)); // 20,000 left + 30,000 new, over a fresh 30 days
    await time.increase(DUR + 1n);
    near(await st.earned(a.address), E(60_000), E(2));
  });

  it('the owner cannot touch stakes or earned rewards', async () => {
    const { st, token, owner, a, other } = await setup();
    await st.connect(a).stake(E(1000));
    await st.connect(owner).notifyRewardAmount(E(30_000));
    await time.increase(DAY);
    await expect(st.connect(owner).recoverERC20(await token.getAddress(), other.address, 1)).to.be.revertedWithCustomError(st, 'StakingToken');
    // while someone is staked, unallocated is only the pool's rounding remainder: less than 1 wei per second of the pool
    await st.connect(owner).withdrawUnallocated(other.address);
    expect(await token.balanceOf(other.address)).to.be.lt(DUR);
    await expect(st.connect(owner).withdrawUnallocated(other.address)).to.be.revertedWithCustomError(st, 'ZeroAmount');
    await expect(st.connect(owner).renounceOwnership()).to.be.revertedWithCustomError(st, 'RenounceDisabled');
    await expect(st.connect(owner).setRewardsDuration(7n * DAY)).to.be.revertedWithCustomError(st, 'PoolActive');
    await time.increase(DUR);
    const b0 = await token.balanceOf(a.address);
    await st.connect(a).exit();
    near((await token.balanceOf(a.address)) - b0, E(1000 + 30_000), E('0.01'));
  });

  it('only the owner funds pools and changes settings; ownership moves in two steps', async () => {
    const { st, owner, a, b, other } = await setup();
    await expect(st.connect(a).notifyRewardAmount(E(1))).to.be.revertedWithCustomError(st, 'OwnableUnauthorizedAccount');
    await expect(st.connect(a).setRewardsDuration(7n * DAY)).to.be.revertedWithCustomError(st, 'OwnableUnauthorizedAccount');
    await expect(st.connect(a).withdrawUnallocated(a.address)).to.be.revertedWithCustomError(st, 'OwnableUnauthorizedAccount');
    await expect(st.connect(a).recoverERC20(other.address, a.address, 1)).to.be.revertedWithCustomError(st, 'OwnableUnauthorizedAccount');
    await st.connect(owner).transferOwnership(b.address);
    expect(await st.owner()).to.equal(owner.address);
    await st.connect(b).acceptOwnership();
    expect(await st.owner()).to.equal(b.address);
    await expect(st.connect(b).setRewardsDuration(12n * 3600n)).to.be.revertedWithCustomError(st, 'BadDuration');
    await st.connect(b).setRewardsDuration(7n * DAY);
    expect(await st.rewardsDuration()).to.equal(7n * DAY);
  });

  it('rejects empty actions and pools too small to pay anything', async () => {
    const { st, owner, a } = await setup();
    await expect(st.connect(a).stake(0)).to.be.revertedWithCustomError(st, 'ZeroAmount');
    await expect(st.connect(a).withdraw(0)).to.be.revertedWithCustomError(st, 'ZeroAmount');
    await expect(st.connect(a).withdraw(1)).to.be.revertedWithCustomError(st, 'InsufficientStake');
    await expect(st.connect(owner).notifyRewardAmount(1000)).to.be.revertedWithCustomError(st, 'RewardTooSmall');
    await st.connect(a).getReward(); // nothing to claim is not an error
    await st.connect(a).exit();
  });

  it('credits what arrived for a token with a transfer fee', async () => {
    const { st, a } = await setup({ fee: true });
    await st.connect(a).stake(E(1000));
    expect(await st.balanceOf(a.address)).to.equal(E(990));
    expect(await st.totalSupply()).to.equal(E(990));
  });

  it('info returns the numbers the app shows in one call', async () => {
    const { st, owner, a, addr, token } = await setup();
    await st.connect(a).stake(E(1000));
    await st.connect(owner).notifyRewardAmount(E(30_000));
    await time.increase(DAY);
    const i = await st.info(a.address);
    expect(i.totalStaked).to.equal(E(1000));
    expect(i.rate).to.equal(await st.rewardRate());
    expect(i.finish).to.equal(await st.periodFinish());
    expect(i.duration).to.equal(DUR);
    expect(i.staked).to.equal(E(1000));
    expect(i.earnedNow).to.equal(await st.earned(a.address));
    expect(i.walletBalance).to.equal(await token.balanceOf(a.address));
    expect(i.allowance).to.equal(await token.allowance(a.address, addr));
    const z = await st.info(ethers.ZeroAddress);
    expect(z.staked).to.equal(0n);
  });

  it('stays solvent through a random mix of stakes, withdrawals, claims and pools', async () => {
    const { st, token, owner, a, b, c, addr } = await setup();
    const users = [a, b, c];
    let funded = 0n;
    let seed = 7;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let i = 0; i < 120; i++) {
      const u = users[rnd(3)];
      const k = rnd(10);
      if (k < 3) await st.connect(u).stake(E(1 + rnd(5000)));
      else if (k < 5) { const s = await st.balanceOf(u.address); if (s > 0n) await st.connect(u).withdraw(s / BigInt(1 + rnd(3))); }
      else if (k < 7) await st.connect(u).getReward();
      else if (k < 8) await st.connect(u).exit();
      else if (k < 9) { const amt = E(1000 + rnd(50_000)); await st.connect(owner).notifyRewardAmount(amt); funded += amt; }
      await time.increase(BigInt(rnd(5 * 86400)));
      // tokens held always cover stakes, rewards owed, unallocated rewards and the rest of the pool
      const bal = await token.balanceOf(addr);
      const need = (await st.totalSupply()) + (await st.rewardsOwed()) + (await st.unallocated()) + (await st.rewardsScheduled());
      expect(bal).to.be.gte(need);
    }
    await time.increase(DUR * 2n);
    for (const u of users) await st.connect(u).exit();
    expect(await st.totalSupply()).to.equal(0n);
    const left = await token.balanceOf(addr);
    // what is left is the unallocated part and rounding dust, never a staker's tokens
    expect(left).to.be.gte(await st.unallocated());
    expect(left - (await st.unallocated())).to.be.lt(E('0.000001'));
    expect(await st.rewardsPaid()).to.be.lte(funded);
    if ((await st.unallocated()) > 0n) await st.connect(owner).withdrawUnallocated(owner.address);
  });
});
