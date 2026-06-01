use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct VestingSchedule {
    pub admin: Pubkey,
    pub beneficiary: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub start_time: i64,
    pub cliff_duration: i64,
    pub vesting_duration: i64,
    pub amount_claimed: u64,
    pub bump: u8,
}

pub fn vested_amount(schedule: &VestingSchedule, now: i64) -> u64 {
    let cliff_time = schedule.start_time + schedule.cliff_duration;
    if now < cliff_time {
        return 0;
    }
    let end_time = schedule.start_time + schedule.vesting_duration;
    if now >= end_time {
        return schedule.amount;
    }
    let elapsed = (now - schedule.start_time) as u64;
    let total = schedule.vesting_duration as u64;
    schedule.amount * elapsed / total
}
