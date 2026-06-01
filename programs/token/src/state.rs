use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct VestingSchedule {
    pub admin: Pubkey,
    pub beneficiary: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub start_unix_timestamp: i64,
    pub cliff_duration_secs: i64,
    pub vesting_duration_secs: i64,
    pub amount_claimed: u64,
    pub bump: u8,
}

pub fn vested_amount(schedule: &VestingSchedule, now: i64) -> u64 {
    let cliff_time = schedule.start_unix_timestamp + schedule.cliff_duration_secs;
    if now < cliff_time {
        return 0;
    }
    let end_time = schedule.start_unix_timestamp + schedule.vesting_duration_secs;
    if now >= end_time {
        return schedule.amount;
    }
    let elapsed = (now - schedule.start_unix_timestamp) as u64;
    let total = schedule.vesting_duration_secs as u64;
    schedule.amount * elapsed / total
}
