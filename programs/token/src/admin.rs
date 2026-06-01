use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount, Transfer};
use crate::error::VestingError;
use crate::state::VestingSchedule;

pub fn create_vesting_schedule(
    ctx: Context<CreateVestingSchedule>,
    amount: u64,
    start_unix_timestamp: i64,
    cliff_duration_secs: i64,
    vesting_duration_secs: i64,
) -> Result<()> {
    require!(amount > 0, VestingError::InvalidAmount);
    require!(cliff_duration_secs >= 0, VestingError::InvalidCliff);
    require!(vesting_duration_secs > 0, VestingError::InvalidDuration);
    require!(cliff_duration_secs <= vesting_duration_secs, VestingError::CliffExceedsDuration);

    let schedule = &mut ctx.accounts.vesting_schedule;
    schedule.admin = ctx.accounts.admin.key();
    schedule.beneficiary = ctx.accounts.beneficiary.key();
    schedule.mint = ctx.accounts.mint.key();
    schedule.amount = amount;
    schedule.start_unix_timestamp = start_unix_timestamp;
    schedule.cliff_duration_secs = cliff_duration_secs;
    schedule.vesting_duration_secs = vesting_duration_secs;
    schedule.bump = ctx.bumps.vesting_schedule;

    anchor_spl::token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.admin_token_account.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.admin.to_account_info(),
            },
        ),
        amount,
    )?;

    Ok(())
}

#[derive(Accounts)]
pub struct CreateVestingSchedule<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + VestingSchedule::INIT_SPACE,
        seeds = [b"vesting", admin.key().as_ref(), beneficiary.key().as_ref(), mint.key().as_ref()],
        bump,
    )]
    pub vesting_schedule: Account<'info, VestingSchedule>,
    #[account(
        init,
        payer = admin,
        seeds = [b"vault", vesting_schedule.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = vault,
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, token::mint = mint, token::authority = admin)]
    pub admin_token_account: Account<'info, TokenAccount>,
    /// CHECK: only the public key is used as a PDA seed and stored in the schedule
    pub beneficiary: UncheckedAccount<'info>,
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
