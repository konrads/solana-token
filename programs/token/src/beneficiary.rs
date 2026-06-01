use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount, Transfer};
use crate::error::VestingError;
use crate::state::{VestingSchedule, vested_amount};

pub fn claim(ctx: Context<Claim>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;

    let (claimable, new_amount_claimed) = {
        let schedule = &ctx.accounts.vesting_schedule;
        let vested = vested_amount(schedule, now);
        let claimable = vested
            .checked_sub(schedule.amount_claimed)
            .ok_or(VestingError::NothingToClaim)?;
        let new_claimed = schedule.amount_claimed
            .checked_add(claimable)
            .ok_or(VestingError::Overflow)?;
        (claimable, new_claimed)
    };

    require!(claimable > 0, VestingError::NothingToClaim);

    ctx.accounts.vesting_schedule.amount_claimed = new_amount_claimed;

    let schedule_key = ctx.accounts.vesting_schedule.key();
    let vault_bump = ctx.bumps.vault;
    anchor_spl::token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.beneficiary_token_account.to_account_info(),
                authority: ctx.accounts.vault.to_account_info(),
            },
            &[&[b"vault", schedule_key.as_ref(), &[vault_bump]]],
        ),
        claimable,
    )?;

    Ok(())
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(
        mut,
        seeds = [b"vesting", vesting_schedule.admin.as_ref(), beneficiary.key().as_ref(), vesting_schedule.mint.as_ref()],
        bump = vesting_schedule.bump,
        has_one = beneficiary,
    )]
    pub vesting_schedule: Account<'info, VestingSchedule>,
    #[account(
        mut,
        seeds = [b"vault", vesting_schedule.key().as_ref()],
        bump,
        token::mint = vesting_schedule.mint,
        token::authority = vault,
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vesting_schedule.mint, token::authority = beneficiary)]
    pub beneficiary_token_account: Account<'info, TokenAccount>,
    pub beneficiary: Signer<'info>,
    pub token_program: Program<'info, Token>,
}
