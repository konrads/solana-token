use anchor_lang::prelude::*;

#[account]
#[cfg_attr(test, derive(Default))]
#[derive(InitSpace)]
pub struct VestingSchedule {
    pub admin: Pubkey,
    pub beneficiary: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub start_unix_timestamp: u64,
    pub cliff_duration_secs: u64,
    pub vesting_duration_secs: u64,
    pub amount_claimed: u64,
    pub bump: u8,
}

impl VestingSchedule {
    /// Returns the total tokens vested at `now` (unix timestamp, seconds).
    ///
    /// Assumes `vesting_duration_secs > 0` and `cliff_duration_secs <= vesting_duration_secs`,
    /// both enforced at schedule creation. Vesting is linear from `start_unix_timestamp`.
    pub fn vested_amount(&self, now: u64) -> u64 {
        let cliff_time = self.start_unix_timestamp + self.cliff_duration_secs;
        if now < cliff_time {
            return 0;
        }
        let end_time = self.start_unix_timestamp + self.vesting_duration_secs;
        if now >= end_time {
            return self.amount;
        }
        let elapsed = now - self.start_unix_timestamp;
        self.amount * elapsed / self.vesting_duration_secs
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_vesting_schedule_with_cliff() {
        let s = VestingSchedule {
            amount: 1_000,
            cliff_duration_secs: 100,
            vesting_duration_secs: 400,
            ..Default::default()
        };
        assert_eq!(s.vested_amount(99), 0);
        assert_eq!(s.vested_amount(100), 250);
        assert_eq!(s.vested_amount(400), 1_000);
        assert_eq!(s.vested_amount(9_999), 1_000);
    }

    #[test]
    fn test_vesting_schedule_without_cliff() {
        let s = VestingSchedule {
            amount: 1_000,
            vesting_duration_secs: 400,
            ..Default::default()
        };
        assert_eq!(s.vested_amount(200), 500);
        assert!(s.vested_amount(1) > 0);
    }
}
