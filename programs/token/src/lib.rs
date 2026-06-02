use anchor_lang::prelude::*;

pub mod account;
pub mod admin;
pub mod beneficiary;
pub mod error;

pub use account::VestingSchedule;
use admin::*;
use beneficiary::*;

// Placeholder ID — run `anchor keys sync` to replace with the program keypair address.
declare_id!("63ReeXh1ds4RJvMjCTthcpCtdPAPciDPsegnYcY7GpGR");

#[program]
pub mod token {
    use super::*;

    // ── Admin ─────────────────────────────────────────────────────────────────

    pub fn create_vesting_schedule(
        ctx: Context<CreateVestingSchedule>,
        amount: u64,
        start_unix_timestamp: u64,
        cliff_duration_secs: u64,
        vesting_duration_secs: u64,
    ) -> Result<()> {
        admin::create_vesting_schedule(
            ctx,
            amount,
            start_unix_timestamp,
            cliff_duration_secs,
            vesting_duration_secs,
        )
    }

    pub fn cleanup_vesting_schedule(ctx: Context<CleanupVestingSchedule>) -> Result<()> {
        admin::cleanup_vesting_schedule(ctx)
    }

    // ── Beneficiary ───────────────────────────────────────────────────────────

    pub fn claim_vesting(ctx: Context<ClaimVesting>) -> Result<()> {
        beneficiary::claim_vesting(ctx)
    }
}
