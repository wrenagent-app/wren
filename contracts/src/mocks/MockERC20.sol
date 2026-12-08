// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Test token: anyone can mint. Only used by the tests.
contract MockERC20 is ERC20 {
    constructor() ERC20("Mock WREN", "mWREN") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Test token that keeps 1% of every transfer between two holders. Only used by the tests.
contract MockFeeToken is ERC20 {
    constructor() ERC20("Fee Token", "FEE") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0xdead), fee);
            value -= fee;
        }
        super._update(from, to, value);
    }
}
