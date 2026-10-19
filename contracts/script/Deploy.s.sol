// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script, console} from "forge-std/Script.sol";
import {SeedrushVault} from "../src/SeedrushVault.sol";

/// @notice Deploys SeedrushVault and opens all four games.
/// @dev Env: DEPLOYER_PRIVATE_KEY, OPERATOR_ADDRESS, optional OWNER_ADDRESS (defaults to
///      the deployer), ENTRY_FEE_WEI (default 0.001 ether), FEE_BPS (default 700),
///      CHALLENGE_DELAY (seconds, default 3600). Only Base Sepolia and Anvil are allowed.
contract Deploy is Script {
    uint32 internal constant BLOCKFALL = 1;
    uint32 internal constant PADDLE = 2;
    uint32 internal constant SUDOKU = 3;
    uint32 internal constant SNAKE = 4;

    function run() external returns (SeedrushVault vault) {
        require(block.chainid == 84532 || block.chainid == 31337, "Seedrush: testnet only");
        uint256 key = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(key);
        address owner = vm.envOr("OWNER_ADDRESS", deployer);
        address operator = vm.envAddress("OPERATOR_ADDRESS");
        uint128 fee = uint128(vm.envOr("ENTRY_FEE_WEI", uint256(0.001 ether)));
        uint16 feeBps = uint16(vm.envOr("FEE_BPS", uint256(700)));
        uint64 delay = uint64(vm.envOr("CHALLENGE_DELAY", uint256(1 hours)));

        vm.startBroadcast(key);
        vault = new SeedrushVault(deployer, operator, feeBps, delay);
        vault.setEntryFee(BLOCKFALL, fee);
        vault.setEntryFee(PADDLE, fee);
        vault.setEntryFee(SUDOKU, fee);
        vault.setEntryFee(SNAKE, fee);
        if (owner != deployer) vault.transferOwnership(owner);
        vm.stopBroadcast();

        console.log("SeedrushVault", address(vault));
        if (owner != deployer) console.log("Owner must call acceptOwnership():", owner);
    }
}
