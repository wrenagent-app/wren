// Compiler settings are fixed so the bytecode the app deploys (src/../artifacts → deploy/WrenStaking.json)
// can be rebuilt and checked by anyone: solc 0.8.26, optimizer 200 runs, EVM "paris" (no PUSH0), no metadata hash.
require('@nomicfoundation/hardhat-ethers');
require('@nomicfoundation/hardhat-chai-matchers');
module.exports = {
  solidity: {
    version: '0.8.26',
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'paris', metadata: { bytecodeHash: 'none' } },
  },
  paths: { sources: './src', tests: './test', cache: './cache', artifacts: './artifacts' },
};
