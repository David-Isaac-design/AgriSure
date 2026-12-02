/// Per-token minimum trade amount tests (README backlog #1002).
#[cfg(test)]
mod min_trade_tests {
    use crate::{
        DEFAULT_MIN_TRADE_AMOUNT, MAX_TRADE_VALUE, TradeStatus,
        test_fixture::AdminSignerFixture,
    };

    #[test]
    fn minimum_defaults_to_one_smallest_token_unit() {
        let fixture = AdminSignerFixture::new();
        let client = fixture.client();

        assert_eq!(
            client.get_min_trade_amount(&fixture.token_id),
            DEFAULT_MIN_TRADE_AMOUNT
        );
    }

    #[test]
    fn admin_minimum_is_applied_to_trade_creation() {
        let fixture = AdminSignerFixture::new();
        let client = fixture.client();
        let minimum = 100_i128;

        client.set_min_trade_amount(&fixture.token_id, &minimum);
        assert_eq!(client.get_min_trade_amount(&fixture.token_id), minimum);

        let trade_id = client.create_trade(
            &fixture.buyer,
            &fixture.seller,
            &minimum,
            &5_000_u32,
            &5_000_u32,
            &None,
        );
        assert_eq!(client.get_trade(&trade_id).status, TradeStatus::Created);
    }

    #[test]
    #[should_panic(expected = "TradeAmountTooSmall")]
    fn rejects_trade_below_configured_minimum() {
        let fixture = AdminSignerFixture::new();
        let client = fixture.client();
        client.set_min_trade_amount(&fixture.token_id, &100_i128);

        client.create_trade(
            &fixture.buyer,
            &fixture.seller,
            &99_i128,
            &5_000_u32,
            &5_000_u32,
            &None,
        );
    }

    #[test]
    #[should_panic(expected = "min_amount must be greater than zero")]
    fn rejects_zero_minimum() {
        let fixture = AdminSignerFixture::new();
        fixture
            .client()
            .set_min_trade_amount(&fixture.token_id, &0_i128);
    }

    #[test]
    #[should_panic(expected = "min_amount cannot exceed the maximum trade amount")]
    fn rejects_minimum_above_trade_ceiling() {
        let fixture = AdminSignerFixture::new();
        fixture
            .client()
            .set_min_trade_amount(&fixture.token_id, &(MAX_TRADE_VALUE + 1));
    }

    #[test]
    #[should_panic(expected = "max_amount cannot be below the configured minimum")]
    fn maximum_cannot_be_lowered_below_configured_minimum() {
        let fixture = AdminSignerFixture::new();
        let client = fixture.client();
        client.set_min_trade_amount(&fixture.token_id, &100_i128);
        client.set_max_trade_amount(&99_i128);
    }
}
