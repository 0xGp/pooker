// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {SeedrushVault} from "../src/SeedrushVault.sol";

contract Reenterer {
    SeedrushVault internal immutable vault;
    uint32 internal game;
    uint32 internal day;
    bool internal claiming;
    uint256 public reentries;

    constructor(SeedrushVault vault_) {
        vault = vault_;
    }

    function enter(uint32 game_) external payable {
        game = game_;
        day = vault.today();
        vault.enter{value: msg.value}(game_);
    }

    function claim() external {
        claiming = true;
        vault.claim(game, day);
    }

    function refund() external {
        claiming = false;
        vault.refund(game, day);
    }

    receive() external payable {
        reentries++;
        if (reentries > 1) return;
        if (claiming) vault.claim(game, day);
        else vault.refund(game, day);
    }
}

contract Rejecter {
    function enter(SeedrushVault vault, uint32 game) external payable {
        vault.enter{value: msg.value}(game);
    }

    function claim(SeedrushVault vault, uint32 game, uint32 day) external {
        vault.claim(game, day);
    }
}

contract SeedrushVaultTest is Test {
    SeedrushVault internal vault;
    address internal owner = makeAddr("owner");
    address internal operator = makeAddr("operator");
    address[] internal players;

    uint32 internal constant GAME = 1;
    uint128 internal constant FEE = 0.001 ether;
    uint64 internal constant DELAY = 1 hours;

    function setUp() public {
        vm.warp(1_800_000_000);
        vault = new SeedrushVault(owner, operator, 700, DELAY);
        vm.prank(owner);
        vault.setEntryFee(GAME, FEE);
        for (uint256 i = 0; i < 6; i++) {
            address p = makeAddr(string(abi.encodePacked("player", vm.toString(i))));
            vm.deal(p, 1 ether);
            players.push(p);
        }
    }

    function _enter(uint256 count) internal returns (uint32 day) {
        day = vault.today();
        for (uint256 i = 0; i < count; i++) {
            vm.prank(players[i]);
            vault.enter{value: FEE}(GAME);
        }
    }

    function _nextDay() internal {
        vm.warp((uint256(vault.today()) + 1) * 1 days + 1);
    }

    function _winners(uint256 n) internal view returns (address[] memory w) {
        w = new address[](n);
        for (uint256 i = 0; i < n; i++) {
            w[i] = players[i];
        }
    }

    function _settle(uint256 entrants, uint256 winners) internal returns (uint32 day) {
        day = _enter(entrants);
        _nextDay();
        vm.prank(operator);
        vault.submitResults(GAME, day, _winners(winners));
        vm.warp(block.timestamp + DELAY);
    }

    // ------------------------------------------------------------------ entry

    function test_refusesOtherChains() public {
        vm.chainId(1);
        vm.expectRevert(SeedrushVault.UnsupportedChain.selector);
        new SeedrushVault(owner, operator, 700, DELAY);
    }

    function test_enterRecordsPoolAndLiability() public {
        uint32 day = _enter(3);
        SeedrushVault.Vault memory v = vault.getVault(GAME, day);
        assertEq(v.entries, 3);
        assertEq(v.pool, 3 * FEE);
        assertEq(v.entryFee, FEE);
        assertEq(v.feeBps, 700);
        assertEq(vault.totalLiabilities(), 3 * FEE);
        assertTrue(vault.hasEntered(GAME, day, players[0]));
    }

    function test_enterOncePerDay() public {
        _enter(1);
        vm.prank(players[0]);
        vm.expectRevert(SeedrushVault.AlreadyEntered.selector);
        vault.enter{value: FEE}(GAME);
    }

    function test_enterAgainNextDay() public {
        _enter(1);
        _nextDay();
        vm.prank(players[0]);
        vault.enter{value: FEE}(GAME);
        assertEq(vault.getVault(GAME, vault.today()).entries, 1);
    }

    function test_enterRejectsWrongFeeAndClosedGame() public {
        vm.prank(players[0]);
        vm.expectRevert(SeedrushVault.WrongFee.selector);
        vault.enter{value: FEE - 1}(GAME);

        vm.prank(players[0]);
        vm.expectRevert(SeedrushVault.GameClosed.selector);
        vault.enter{value: FEE}(99);
    }

    function test_vaultKeepsItsOpeningFee() public {
        uint32 day = _enter(1);
        vm.prank(owner);
        vault.setEntryFee(GAME, 2 * FEE);
        vm.prank(players[1]);
        vm.expectRevert(SeedrushVault.WrongFee.selector);
        vault.enter{value: 2 * FEE}(GAME);
        vm.prank(players[1]);
        vault.enter{value: FEE}(GAME);
        assertEq(vault.getVault(GAME, day).pool, 2 * FEE);
    }

    function test_pauseBlocksEntry() public {
        vm.prank(owner);
        vault.pause();
        vm.prank(players[0]);
        vm.expectRevert();
        vault.enter{value: FEE}(GAME);
    }

    // ---------------------------------------------------------------- results

    function test_topThreeSplit() public {
        uint32 day = _settle(5, 3);
        SeedrushVault.Vault memory v = vault.getVault(GAME, day);
        uint256 pool = 5 * FEE;
        uint256 fee = (pool * 700) / 10_000;
        uint256 payout = pool - fee;
        assertEq(v.fee, fee);
        assertEq(v.prizes[1], (payout * 2_500) / 10_000);
        assertEq(v.prizes[2], (payout * 1_500) / 10_000);
        assertEq(uint256(v.prizes[0]) + v.prizes[1] + v.prizes[2], payout);

        uint256 before = players[0].balance;
        vm.prank(players[0]);
        vault.claim(GAME, day);
        assertEq(players[0].balance - before, v.prizes[0]);
    }

    function test_missingPlacesGoToFirst() public {
        uint32 day = _settle(2, 1);
        SeedrushVault.Vault memory v = vault.getVault(GAME, day);
        uint256 payout = 2 * FEE - (2 * FEE * 700) / 10_000;
        assertEq(v.prizes[0], payout);
        assertEq(v.prizes[1], 0);
        assertEq(v.prizes[2], 0);
    }

    function test_submitRequiresFinishedDay() public {
        uint32 day = _enter(3);
        vm.prank(operator);
        vm.expectRevert(SeedrushVault.DayNotOver.selector);
        vault.submitResults(GAME, day, _winners(3));
    }

    function test_submitOnlyOperator() public {
        uint32 day = _enter(3);
        _nextDay();
        vm.prank(players[0]);
        vm.expectRevert(SeedrushVault.NotOperator.selector);
        vault.submitResults(GAME, day, _winners(3));
    }

    function test_submitRejectsBadWinners() public {
        uint32 day = _enter(3);
        _nextDay();
        address[] memory dup = new address[](2);
        dup[0] = players[0];
        dup[1] = players[0];
        vm.startPrank(operator);
        vm.expectRevert(SeedrushVault.BadWinners.selector);
        vault.submitResults(GAME, day, dup);

        address[] memory outsider = new address[](1);
        outsider[0] = players[5];
        vm.expectRevert(SeedrushVault.BadWinners.selector);
        vault.submitResults(GAME, day, outsider);

        vm.expectRevert(SeedrushVault.BadWinners.selector);
        vault.submitResults(GAME, day, new address[](0));
        vm.stopPrank();
    }

    function test_submitRejectsTooFewEntries() public {
        uint32 day = _enter(1);
        _nextDay();
        vm.prank(operator);
        vm.expectRevert(SeedrushVault.TooFewEntries.selector);
        vault.submitResults(GAME, day, _winners(1));
    }

    function test_submitRejectsAfterDeadline() public {
        uint32 day = _enter(3);
        vm.warp((uint256(day) + 1) * 1 days + 7 days);
        vm.prank(operator);
        vm.expectRevert(SeedrushVault.ClaimsClosed.selector);
        vault.submitResults(GAME, day, _winners(3));
    }

    // ----------------------------------------------------------------- claims

    function test_claimWaitsForChallengeWindow() public {
        uint32 day = _enter(3);
        _nextDay();
        vm.prank(operator);
        vault.submitResults(GAME, day, _winners(3));
        vm.prank(players[0]);
        vm.expectRevert(SeedrushVault.ChallengeWindow.selector);
        vault.claim(GAME, day);
    }

    function test_claimOnceAndOnlyWinners() public {
        uint32 day = _settle(4, 3);
        vm.prank(players[1]);
        vault.claim(GAME, day);
        vm.prank(players[1]);
        vm.expectRevert(SeedrushVault.NothingToClaim.selector);
        vault.claim(GAME, day);
        vm.prank(players[3]);
        vm.expectRevert(SeedrushVault.NothingToClaim.selector);
        vault.claim(GAME, day);
        assertTrue(vault.isClaimed(GAME, day, 1));
    }

    function test_revokeThenResubmit() public {
        uint32 day = _enter(3);
        _nextDay();
        vm.prank(operator);
        vault.submitResults(GAME, day, _winners(3));
        vm.prank(owner);
        vault.revokeResults(GAME, day);
        assertEq(uint8(vault.getVault(GAME, day).status), uint8(SeedrushVault.Status.Open));

        address[] memory fixedOrder = new address[](3);
        fixedOrder[0] = players[2];
        fixedOrder[1] = players[0];
        fixedOrder[2] = players[1];
        vm.prank(operator);
        vault.submitResults(GAME, day, fixedOrder);
        assertEq(vault.getVault(GAME, day).winners[0], players[2]);
    }

    function test_revokeClosedAfterWindow() public {
        uint32 day = _settle(3, 3);
        vm.prank(owner);
        vm.expectRevert(SeedrushVault.ChallengeWindow.selector);
        vault.revokeResults(GAME, day);
    }

    function test_feeCollectionAndWithdraw() public {
        uint32 day = _settle(3, 3);
        vault.collectFee(GAME, day);
        uint256 fee = (3 * FEE * 700) / 10_000;
        assertEq(vault.accruedFees(), fee);
        vm.expectRevert(SeedrushVault.NothingToClaim.selector);
        vault.collectFee(GAME, day);

        address treasury = makeAddr("treasury");
        vm.prank(owner);
        vault.withdrawFees(treasury, fee);
        assertEq(treasury.balance, fee);
        assertEq(vault.accruedFees(), 0);
    }

    function test_sweepAfterClaimPeriod() public {
        uint32 day = _settle(3, 3);
        vm.prank(players[0]);
        vault.claim(GAME, day);
        vm.prank(owner);
        vm.expectRevert(SeedrushVault.ClaimsClosed.selector);
        vault.sweepUnclaimed(GAME, day);

        vm.warp(block.timestamp + 90 days);
        SeedrushVault.Vault memory v = vault.getVault(GAME, day);
        vm.prank(owner);
        vault.sweepUnclaimed(GAME, day);
        assertEq(vault.accruedFees(), uint256(v.prizes[1]) + v.prizes[2]);
        vm.prank(players[1]);
        vm.expectRevert(SeedrushVault.ClaimsClosed.selector);
        vault.claim(GAME, day);
    }

    // ---------------------------------------------------------------- refunds

    function test_anyoneCancelsUnderfilledDay() public {
        uint32 day = _enter(1);
        vm.expectRevert(SeedrushVault.DayNotOver.selector);
        vault.cancel(GAME, day);
        _nextDay();
        vault.cancel(GAME, day);
        uint256 before = players[0].balance;
        vm.prank(players[0]);
        vault.refund(GAME, day);
        assertEq(players[0].balance - before, FEE);
        vm.prank(players[0]);
        vm.expectRevert(SeedrushVault.AlreadyRefunded.selector);
        vault.refund(GAME, day);
    }

    function test_anyoneCancelsAfterResultsDeadline() public {
        uint32 day = _enter(3);
        _nextDay();
        vm.expectRevert(SeedrushVault.CannotCancel.selector);
        vault.cancel(GAME, day);
        vm.warp((uint256(day) + 1) * 1 days + 7 days);
        vault.cancel(GAME, day);
    }

    function test_ownerCancelsDuringChallengeWindow() public {
        uint32 day = _enter(3);
        _nextDay();
        vm.prank(operator);
        vault.submitResults(GAME, day, _winners(3));
        vm.prank(operator);
        vm.expectRevert(SeedrushVault.CannotCancel.selector);
        vault.cancel(GAME, day);
        vm.prank(owner);
        vault.cancel(GAME, day);
        vm.prank(players[2]);
        vault.refund(GAME, day);
        assertEq(vault.totalLiabilities(), 2 * FEE);
    }

    function test_refundWorksWhilePaused() public {
        uint32 day = _enter(1);
        _nextDay();
        vault.cancel(GAME, day);
        vm.prank(owner);
        vault.pause();
        vm.prank(players[0]);
        vault.refund(GAME, day);
    }

    function test_refundRequiresEntry() public {
        uint32 day = _enter(1);
        _nextDay();
        vault.cancel(GAME, day);
        vm.prank(players[4]);
        vm.expectRevert(SeedrushVault.NotEntered.selector);
        vault.refund(GAME, day);
    }

    // ---------------------------------------------------------------- attacks

    function test_reentrantClaimPaysOnce() public {
        Reenterer attacker = new Reenterer(vault);
        vm.deal(address(attacker), 1 ether);
        attacker.enter{value: FEE}(GAME);
        uint32 day = _enter(2);
        _nextDay();
        address[] memory w = new address[](1);
        w[0] = address(attacker);
        vm.prank(operator);
        vault.submitResults(GAME, day, w);
        vm.warp(block.timestamp + DELAY);
        vm.expectRevert(SeedrushVault.TransferFailed.selector);
        attacker.claim();
    }

    function test_reentrantRefundPaysOnce() public {
        Reenterer attacker = new Reenterer(vault);
        attacker.enter{value: FEE}(GAME);
        uint32 day = vault.today();
        _nextDay();
        vault.cancel(GAME, day);
        vm.expectRevert(SeedrushVault.TransferFailed.selector);
        attacker.refund();
    }

    function test_rejectingWinnerOnlyBlocksItself() public {
        Rejecter bad = new Rejecter();
        vm.deal(address(bad), 1 ether);
        bad.enter{value: FEE}(vault, GAME);
        uint32 day = _enter(2);
        _nextDay();
        address[] memory w = new address[](2);
        w[0] = address(bad);
        w[1] = players[0];
        vm.prank(operator);
        vault.submitResults(GAME, day, w);
        vm.warp(block.timestamp + DELAY);
        vm.expectRevert(SeedrushVault.TransferFailed.selector);
        bad.claim(vault, GAME, day);
        vm.prank(players[0]);
        vault.claim(GAME, day);
    }

    // ------------------------------------------------------------------ admin

    function test_adminBounds() public {
        vm.startPrank(owner);
        vm.expectRevert(SeedrushVault.OutOfBounds.selector);
        vault.setFeeBps(1_001);
        vm.expectRevert(SeedrushVault.OutOfBounds.selector);
        vault.setEntryFee(GAME, 1 ether + 1);
        vm.expectRevert(SeedrushVault.OutOfBounds.selector);
        vault.setChallengeDelay(5 minutes);
        vm.expectRevert(SeedrushVault.OutOfBounds.selector);
        vault.setOperator(address(0));
        vm.stopPrank();

        vm.prank(players[0]);
        vm.expectRevert();
        vault.setFeeBps(0);
    }

    // ------------------------------------------------------------------- fuzz

    function testFuzz_splitAlwaysSumsToPool(uint8 entrantsRaw, uint8 winnersRaw, uint16 bpsRaw, uint64 feeRaw) public {
        uint256 entrants = bound(entrantsRaw, 2, 6);
        uint256 winners = bound(winnersRaw, 1, entrants < 3 ? entrants : 3);
        uint16 bps = uint16(bound(bpsRaw, 0, 1_000));
        uint128 fee = uint128(bound(feeRaw, 1, 1 ether));

        vm.startPrank(owner);
        vault.setFeeBps(bps);
        vault.setEntryFee(GAME, fee);
        vm.stopPrank();
        _nextDay();

        uint32 day = vault.today();
        for (uint256 i = 0; i < entrants; i++) {
            vm.deal(players[i], fee);
            vm.prank(players[i]);
            vault.enter{value: fee}(GAME);
        }
        _nextDay();
        vm.prank(operator);
        vault.submitResults(GAME, day, _winners(winners));
        SeedrushVault.Vault memory v = vault.getVault(GAME, day);
        assertEq(uint256(v.prizes[0]) + v.prizes[1] + v.prizes[2] + v.fee, uint256(fee) * entrants);
        assertGe(v.prizes[0], v.prizes[1]);
        assertGe(v.prizes[1], v.prizes[2]);
    }
}
