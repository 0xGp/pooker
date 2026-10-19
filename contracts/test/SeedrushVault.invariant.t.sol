// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {SeedrushVault} from "../src/SeedrushVault.sol";

contract VaultHandler is Test {
    SeedrushVault internal immutable vault;
    address internal immutable owner;
    address internal immutable operator;
    address[] internal players;
    uint32[] internal days_;

    uint32 internal constant GAME = 1;
    uint128 internal constant FEE = 0.01 ether;

    uint256 public paidIn;
    uint256 public paidOut;

    constructor(SeedrushVault vault_, address owner_, address operator_) {
        vault = vault_;
        owner = owner_;
        operator = operator_;
        for (uint256 i = 0; i < 5; i++) {
            address p = makeAddr(string(abi.encodePacked("inv", vm.toString(i))));
            vm.deal(p, 100 ether);
            players.push(p);
        }
    }

    function enter(uint256 who) external {
        address p = players[who % players.length];
        uint32 day = vault.today();
        if (vault.hasEntered(GAME, day, p)) return;
        vm.prank(p);
        vault.enter{value: FEE}(GAME);
        paidIn += FEE;
        if (days_.length == 0 || days_[days_.length - 1] != day) days_.push(day);
    }

    function warp(uint256 secondsRaw) external {
        vm.warp(block.timestamp + bound(secondsRaw, 1 minutes, 3 days));
    }

    function submit(uint256 dayIdx, uint256 count, uint256 rotate) external {
        if (days_.length == 0) return;
        uint32 day = days_[dayIdx % days_.length];
        SeedrushVault.Vault memory v = vault.getVault(GAME, day);
        if (v.status != SeedrushVault.Status.Open || day >= vault.today() || v.entries < 2) return;
        address[] memory entrants = new address[](players.length);
        uint256 n;
        for (uint256 i = 0; i < players.length; i++) {
            address p = players[(i + rotate) % players.length];
            if (vault.hasEntered(GAME, day, p)) entrants[n++] = p;
        }
        uint256 k = bound(count, 1, n < 3 ? n : 3);
        address[] memory winners = new address[](k);
        for (uint256 i = 0; i < k; i++) {
            winners[i] = entrants[i];
        }
        vm.prank(operator);
        try vault.submitResults(GAME, day, winners) {} catch {}
    }

    function claim(uint256 dayIdx, uint256 who) external {
        if (days_.length == 0) return;
        uint32 day = days_[dayIdx % days_.length];
        address p = players[who % players.length];
        uint256 before = p.balance;
        vm.prank(p);
        try vault.claim(GAME, day) {
            paidOut += p.balance - before;
        } catch {}
    }

    function cancel(uint256 dayIdx, bool asOwner) external {
        if (days_.length == 0) return;
        uint32 day = days_[dayIdx % days_.length];
        vm.prank(asOwner ? owner : players[0]);
        try vault.cancel(GAME, day) {} catch {}
    }

    function refund(uint256 dayIdx, uint256 who) external {
        if (days_.length == 0) return;
        uint32 day = days_[dayIdx % days_.length];
        address p = players[who % players.length];
        uint256 before = p.balance;
        vm.prank(p);
        try vault.refund(GAME, day) {
            paidOut += p.balance - before;
        } catch {}
    }

    function collectAndWithdraw(uint256 dayIdx) external {
        if (days_.length == 0) return;
        uint32 day = days_[dayIdx % days_.length];
        try vault.collectFee(GAME, day) {} catch {}
        uint256 fees = vault.accruedFees();
        if (fees == 0) return;
        vm.prank(owner);
        vault.withdrawFees(owner, fees);
        paidOut += fees;
    }
}

contract SeedrushVaultInvariantTest is Test {
    SeedrushVault internal vault;
    VaultHandler internal handler;

    function setUp() public {
        vm.warp(1_800_000_000);
        address owner = makeAddr("owner");
        address operator = makeAddr("operator");
        vault = new SeedrushVault(owner, operator, 700, 1 hours);
        vm.prank(owner);
        vault.setEntryFee(1, 0.01 ether);
        handler = new VaultHandler(vault, owner, operator);
        targetContract(address(handler));
    }

    function invariant_solvent() public view {
        assertGe(address(vault).balance, vault.totalLiabilities() + vault.accruedFees());
    }

    function invariant_conservesEther() public view {
        assertEq(address(vault).balance, handler.paidIn() - handler.paidOut());
        assertEq(address(vault).balance, vault.totalLiabilities() + vault.accruedFees());
    }
}
