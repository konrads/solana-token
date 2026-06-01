use anchor_lang::prelude::*;

pub mod admin;
pub mod beneficiary;
pub mod error;
pub mod state;

use admin::*;
use beneficiary::*;
pub use state::VestingSchedule;

// Placeholder ID — run `anchor keys sync` to replace with the program keypair address.
declare_id!("63ReeXh1ds4RJvMjCTthcpCtdPAPciDPsegnYcY7GpGR");

#[program]
pub mod token {
    use super::*;

    pub fn create_vesting_schedule(
        ctx: Context<CreateVestingSchedule>,
        amount: u64,
        start_time: i64,
        cliff_duration: i64,
        vesting_duration: i64,
    ) -> Result<()> {
        admin::create_vesting_schedule(ctx, amount, start_time, cliff_duration, vesting_duration)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        beneficiary::claim(ctx)
    }
}
