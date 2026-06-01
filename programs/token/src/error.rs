use anchor_lang::prelude::*;

#[error_code]
pub enum VestingError {
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Cliff duration cannot be negative")]
    InvalidCliff,
    #[msg("Vesting duration must be greater than zero")]
    InvalidDuration,
    #[msg("Cliff duration cannot exceed vesting duration")]
    CliffExceedsDuration,
    #[msg("Nothing to claim")]
    NothingToClaim,
    #[msg("Arithmetic overflow")]
    Overflow,
}
