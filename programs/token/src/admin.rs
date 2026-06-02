use crate::account::VestingSchedule;
use crate::error::VestingError;
use anchor_lang::prelude::*;
use anchor_spl::token::{CloseAccount, Mint, Token, TokenAccount, Transfer};

pub fn create_vesting_schedule(
    ctx: Context<CreateVestingSchedule>,
    amount: u64,
    start_unix_timestamp: u64,
    cliff_duration_secs: u64,
    vesting_duration_secs: u64,
) -> Result<()> {
    require!(amount > 0, VestingError::InvalidAmount);
    require!(vesting_duration_secs > 0, VestingError::InvalidDuration);
    require!(
        cliff_duration_secs <= vesting_duration_secs,
        VestingError::CliffExceedsDuration
    );
    // cpi transfer will ensure amount <= admin_token_account's balance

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
    )
}

/// Reclaims rent from the vault and vesting schedule accounts once fully claimed.
pub fn cleanup_vesting_schedule(ctx: Context<CleanupVestingSchedule>) -> Result<()> {
    require!(ctx.accounts.vault.amount == 0, VestingError::VaultNotEmpty);

    anchor_spl::token::close_account(CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        CloseAccount {
            account: ctx.accounts.vault.to_account_info(),
            destination: ctx.accounts.admin.to_account_info(),
            authority: ctx.accounts.vault.to_account_info(),
        },
        &[&[
            b"vault",
            ctx.accounts.vesting_schedule.key().as_ref(),
            &[ctx.bumps.vault],
        ]],
    ))
}

#[derive(Accounts)]
pub struct CleanupVestingSchedule<'info> {
    #[account(
        mut,
        seeds = [b"vesting", admin.key().as_ref(), vesting_schedule.beneficiary.as_ref(), vesting_schedule.mint.as_ref()],
        bump = vesting_schedule.bump,
        has_one = admin,
        close = admin,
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
    #[account(mut)]
    pub admin: Signer<'info>,
    pub token_program: Program<'info, Token>,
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
