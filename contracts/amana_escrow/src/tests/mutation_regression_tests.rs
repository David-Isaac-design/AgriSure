//! Focused lifecycle regressions for contract behavior that is easy to miss
//! when tests only cover successful calls at a high level.

extern crate std;

use crate::{
    DEFAULT_QUORUM_FALLBACK_MIN_WEIGHT, DEFAULT_QUORUM_VOTE_WINDOW_SECS, MediatorVote,
    PARTIAL_DELIVERY_ACCEPT_WINDOW_SECS, TimelockOpPayload, TradeStatus,
    test_fixture::AdminSignerFixture,
};
use soroban_sdk::{
    Address, BytesN, Env, String, Vec,
    testutils::{Address as _, Ledger as _},
};

#[test]
fn policy_constants_are_expressed_in_seconds_and_expected_bounds() {
    assert_eq!(DEFAULT_QUORUM_VOTE_WINDOW_SECS, 7 * 24 * 60 * 60);
    assert_eq!(PARTIAL_DELIVERY_ACCEPT_WINDOW_SECS, 3 * 24 * 60 * 60);
    assert_eq!(DEFAULT_QUORUM_FALLBACK_MIN_WEIGHT, 2);
}

fn vote(env: &Env, seller_gets_bps: u32, weight: u32) -> MediatorVote {
    MediatorVote {
        mediator: Address::generate(env),
        seller_gets_bps,
        weight,
        rationale_hash: String::from_str(env, "QmMutationRegressionVote"),
        voted_at: 1,
    }
}

#[test]
fn plurality_sums_weights_and_breaks_ties_for_the_buyer() {
    let env = Env::default();
    let mut votes = Vec::new(&env);
    votes.push_back(vote(&env, 8_000, 2));
    votes.push_back(vote(&env, 2_000, 2));
    votes.push_back(vote(&env, 8_000, 1));

    assert_eq!(crate::EscrowContract::plurality_outcome(&votes), (8_000, 3));

    let mut tied = Vec::new(&env);
    tied.push_back(vote(&env, 8_000, 2));
    tied.push_back(vote(&env, 2_000, 2));
    assert_eq!(crate::EscrowContract::plurality_outcome(&tied), (2_000, 2));
}

#[test]
fn guardian_pause_and_asset_registry_round_trip() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let guardian = Address::generate(&h.env);
    let asset = Address::generate(&h.env);

    assert!(!client.is_guardian(&guardian));
    client.add_guardian(&guardian);
    assert!(client.is_guardian(&guardian));
    client.pause(&guardian);
    assert!(client.is_paused());
    client.unpause(&guardian);
    assert!(!client.is_paused());
    client.remove_guardian(&guardian);
    assert!(!client.is_guardian(&guardian));

    assert!(!client.is_asset_allowed(&asset));
    assert_eq!(client.get_asset_decimals(&asset), None);
    client.allow_asset(&asset, &6);
    assert!(client.is_asset_allowed(&asset));
    assert_eq!(client.get_asset_decimals(&asset), Some(6));
    client.disallow_asset(&asset);
    assert!(!client.is_asset_allowed(&asset));
    assert_eq!(client.get_asset_decimals(&asset), None);
}

#[test]
#[should_panic(expected = "contract is paused")]
fn pause_blocks_trade_creation() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let guardian = Address::generate(&h.env);
    client.add_guardian(&guardian);
    client.pause(&guardian);

    client.create_trade(&h.buyer, &h.seller, &100, &5_000, &5_000, &None);
}

#[test]
fn lock_funds_transfers_the_amount_and_records_funding() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let amount = 12_345_i128;
    h.mint(&h.buyer, amount);
    let trade_id = client.create_trade(&h.buyer, &h.seller, &amount, &5_000, &5_000, &None);

    client.lock_funds(&trade_id);

    let trade = client.get_trade(&trade_id);
    assert!(matches!(trade.status, TradeStatus::Funded));
    assert!(trade.funded_at.is_some());
    assert_eq!(h.token().balance(&h.contract_id), amount);
    assert_eq!(h.token().balance(&h.buyer), 0);
}

#[test]
fn trade_id_uses_ledger_sequence_in_the_high_bits() {
    let h = AdminSignerFixture::new();
    h.env
        .ledger()
        .with_mut(|ledger| ledger.sequence_number = 123);
    let amount = 1_000_i128;
    h.mint(&h.buyer, amount);

    let trade_id = h
        .client()
        .create_trade(&h.buyer, &h.seller, &amount, &5_000, &5_000, &None);

    assert_eq!(trade_id, (123_u64 << 32) | 1);
}

#[test]
fn deadline_extension_reports_the_exact_used_budget() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let now = h.env.ledger().timestamp();
    let deadline = now + 3_600;
    h.mint(&h.buyer, 2_000);
    let trade_id =
        client.create_trade(&h.buyer, &h.seller, &2_000, &5_000, &5_000, &Some(deadline));
    client.deposit(&trade_id);
    client.extend_deadline(&trade_id, &(deadline + 7_200));

    let status = client.get_extension_status(&trade_id);
    assert_eq!(status.original_deadline, Some(deadline));
    assert_eq!(status.extended_by_secs, 7_200);
    assert_eq!(status.extension_secs_remaining, 30 * 24 * 60 * 60 - 7_200);
    assert_eq!(status.extensions_used, 1);
}

#[test]
fn queued_clawback_tracks_delay_ids_state_and_full_settlement() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let amount = 10_000_i128;
    let trade_id = h.funded_trade(amount);
    let now = h.env.ledger().timestamp();

    let first_id = client.queue_clawback(&trade_id, &3_000, &h.treasury);
    let first = client.get_queued_operation(&first_id).unwrap();
    assert_eq!(first.operation_id, first_id);
    assert_eq!(first.queued_at, now);
    assert_eq!(first.execute_after, now + 86_400);
    assert!(!first.executed);
    assert!(!first.cancelled);
    assert_eq!(first.admin, h.admin);
    match first.payload {
        TimelockOpPayload::Clawback(payload) => {
            assert_eq!(payload.trade_id, trade_id);
            assert_eq!(payload.clawback_amount, 3_000);
            assert_eq!(payload.destination, h.treasury);
        }
        _ => panic!("queued operation must contain the clawback payload"),
    }
    assert_eq!(client.get_queued_operation(&999), None);

    h.env
        .ledger()
        .with_mut(|ledger| ledger.timestamp = now + 86_400);
    client.execute_clawback(&first_id);
    assert_eq!(client.get_trade(&trade_id).amount, 7_000);
    assert_eq!(client.get_clawback_total(&trade_id), 3_000);
    assert!(client.get_queued_operation(&first_id).unwrap().executed);
    assert_eq!(h.token().balance(&h.treasury), 3_000);

    let second_id = client.queue_clawback(&trade_id, &7_000, &h.treasury);
    assert_eq!(second_id, first_id + 1);
    let second = client.get_queued_operation(&second_id).unwrap();
    assert_eq!(second.execute_after, now + 2 * 86_400);
    h.env
        .ledger()
        .with_mut(|ledger| ledger.timestamp = now + 2 * 86_400);
    client.execute_clawback(&second_id);

    let trade = client.get_trade(&trade_id);
    assert_eq!(trade.amount, 0);
    assert!(matches!(trade.status, TradeStatus::Cancelled));
    assert_eq!(client.get_clawback_total(&trade_id), amount);
    assert_eq!(h.token().balance(&h.treasury), amount);
    assert!(client.get_queued_operation(&second_id).unwrap().executed);
}

#[test]
fn cancelling_a_queued_operation_is_visible() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let trade_id = h.funded_trade(2_000);
    let operation_id = client.queue_clawback(&trade_id, &1_000, &h.treasury);

    client.cancel_queued_operation(&operation_id);

    let queued = client.get_queued_operation(&operation_id).unwrap();
    assert!(queued.cancelled);
    assert!(!queued.executed);
}

#[test]
#[should_panic(expected = "operation already cancelled")]
fn queued_operation_cannot_be_cancelled_twice() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let trade_id = h.funded_trade(2_000);
    let operation_id = client.queue_clawback(&trade_id, &1_000, &h.treasury);
    client.cancel_queued_operation(&operation_id);
    client.cancel_queued_operation(&operation_id);
}

#[test]
fn queued_upgrade_preserves_hash_and_advances_operation_id() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let wasm_hash = BytesN::from_array(&h.env, &[7; 32]);

    let operation_id = client.queue_upgrade(&wasm_hash);
    let queued = client.get_queued_operation(&operation_id).unwrap();
    assert_eq!(operation_id, 0);
    assert_eq!(queued.operation_id, operation_id);
    assert_eq!(queued.execute_after, queued.queued_at + 7 * 24 * 60 * 60);
    match queued.payload {
        TimelockOpPayload::Upgrade(payload) => assert_eq!(payload.new_wasm_hash, wasm_hash),
        _ => panic!("queued operation must contain the upgrade payload"),
    }

    let next_id = client.queue_upgrade(&BytesN::from_array(&h.env, &[8; 32]));
    assert_eq!(next_id, operation_id + 1);
}

#[test]
#[should_panic(expected = "operation not ready for execution")]
fn queued_upgrade_cannot_execute_before_its_delay() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let operation_id = client.queue_upgrade(&BytesN::from_array(&h.env, &[9; 32]));
    client.execute_upgrade(&operation_id);
}

#[test]
fn completed_trade_reports_the_remaining_amount_as_claimed() {
    let h = AdminSignerFixture::new();
    let client = h.client();
    let trade_id = h.funded_trade(8_000);
    client.admin_clawback(&trade_id, &3_000, &h.treasury);
    client.confirm_delivery(&trade_id);
    client.release_funds(&trade_id, &h.buyer);

    assert_eq!(client.get_claimed_amount(&trade_id), 5_000);
    assert_eq!(client.get_claimed_amount(&999), 0);
}
