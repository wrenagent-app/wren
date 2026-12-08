// Writes deploy/WrenStaking.json (what the app deploys and checks live code against) and
// deploy/WrenStaking.input.json (the solc standard JSON input, for verifying the source on an explorer).
// CI runs this after a fresh compile and fails if either file changes, so the deployed bytecode is always
// the tested source. Run: npx hardhat compile && node scripts/export.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const art = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/src/WrenStaking.sol/WrenStaking.json'), 'utf8'));
// the build-info of this exact artifact (an older compile can leave others behind)
const dbgDir = path.join(root, 'artifacts/src/WrenStaking.sol');
const dbg = JSON.parse(fs.readFileSync(path.join(dbgDir, 'WrenStaking.dbg.json'), 'utf8'));
const info = JSON.parse(fs.readFileSync(path.resolve(dbgDir, dbg.buildInfo), 'utf8'));
const out = info.output.contracts['src/WrenStaking.sol'].WrenStaking;
const src = fs.readFileSync(path.join(root, 'src/WrenStaking.sol'));
const doc = {
  contractName: 'WrenStaking',
  source: 'contracts/src/WrenStaking.sol',
  sourceSha256: crypto.createHash('sha256').update(src).digest('hex'),
  compiler: { version: info.solcLongVersion, settings: info.input.settings },
  constructor: 'constructor(address token, address owner, uint256 rewardsDuration)',
  abi: art.abi,
  bytecode: art.bytecode,
  deployedBytecode: art.deployedBytecode,
  // byte ranges of the runtime code filled at deploy time (the token address): [start, length]
  immutableReferences: Object.values(out.evm.deployedBytecode.immutableReferences || {}).flat().map((r) => [r.start, r.length]),
};
fs.writeFileSync(path.join(root, 'deploy/WrenStaking.json'), JSON.stringify(doc, null, 1) + '\n');
const input = { ...info.input, settings: { ...info.input.settings, outputSelection: { '*': { '*': ['abi', 'evm.bytecode', 'evm.deployedBytecode'] } } } };
fs.writeFileSync(path.join(root, 'deploy/WrenStaking.input.json'), JSON.stringify(input) + '\n');
console.log('deploy/WrenStaking.json', (doc.deployedBytecode.length - 2) / 2, 'runtime bytes, immutables', JSON.stringify(doc.immutableReferences));
