// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// Compiled with solc 0.8.26, optimizer on (200 runs), evmVersion paris, metadata bytecodeHash none, appendCBOR false;
/// the runtime bytecode is SELL_PROBE in live/safety.js.
/// Never deployed. Its runtime code is placed on a real holder's address with an eth_call state override,
/// so token.transfer(pool, amount) runs with msg.sender = that holder, exactly like the first leg of a sell.
/// Calldata: abi.encode(token, pool, amount). Returns abi.encode(poolBefore, poolAfter, holderBefore, holderAfter).
/// Reverts with the token's own revert data if the transfer reverts, and with "false" if it returns false.
contract SellProbe {
    function bal(address t, address who) private view returns (uint256 v) {
        (bool ok, bytes memory r) = t.staticcall(abi.encodeWithSelector(0x70a08231, who));
        require(ok && r.length >= 32, "balanceOf");
        v = abi.decode(r, (uint256));
    }

    fallback(bytes calldata d) external returns (bytes memory) {
        (address t, address pool, uint256 amt) = abi.decode(d, (address, address, uint256));
        uint256 p0 = bal(t, pool);
        uint256 h0 = bal(t, address(this));
        (bool ok, bytes memory r) = t.call(abi.encodeWithSelector(0xa9059cbb, pool, amt));
        if (!ok) {
            assembly { revert(add(r, 32), mload(r)) }
        }
        require(r.length == 0 || abi.decode(r, (bool)), "false");
        return abi.encode(p0, bal(t, pool), h0, bal(t, address(this)));
    }
}
