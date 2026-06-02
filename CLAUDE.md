# CLAUDE.md

## Code style

**Comments and docs** — only when the WHY is non-obvious: a hidden constraint, a workaround, a subtle invariant. Never explain what the code does — names do that. One line max. No multi-paragraph docstrings.

**Variables** — no single-use intermediates. Inline them unless the name genuinely aids clarity or the value is reused.

**Functions** — no single-use helpers unless they remove meaningful repetition. Three similar lines is not a reason to extract.

**Naming** — prefer full words over abbreviations when clarity is at stake (`TransactionSignature` not `TxnSignature`). Suffix time durations with `_secs`. Name things by what they communicate, not what they do mechanically (`cleanup` not `close` when the operation is post-completion housekeeping).

**No redundant initialization** — don't explicitly set fields to their zero value on `init` accounts in Anchor. Don't add error handling for things the framework already guarantees.

**No extra complexity** — don't design for hypothetical futures. No premature abstractions. If a file split doesn't earn its place, merge it.

## Solana / Anchor program structure

Split the program by role, not by type:

```
src/
  lib.rs          ← declare_id!, mod declarations, thin #[program] delegation only
  admin.rs        ← admin instructions + their Anchor context structs
  beneficiary.rs  ← beneficiary instructions + their Anchor context structs
  account.rs      ← account structs (#[account]) + business logic as impl methods
  error.rs        ← error enum only
```

- `lib.rs` is wiring only — no logic, no validation.
- Business logic lives as `impl` methods on the account struct in `account.rs`, not in the instruction handlers. Keep it free of Anchor types so it's unit-testable in isolation.
- `#[derive(Accounts)]` context structs live in the same file as the instruction that uses them.
- Validation in `require!()` = business logic. Validation in `#[account(constraint = ...)]` = structural/account-level checks. Don't mix them.

**Known Anchor constraints:**
- `#[program]` cannot live in an external file — proc macro limitation, must be inline in `lib.rs`.
- Module named `accounts` conflicts with Anchor's `#[program]` macro internals — use `account.rs` instead.
- After splitting into modules, `lib.rs` needs private glob imports for the `#[program]` macro to find the generated account types.

`lib.rs` shape:
```rust
pub mod issuer;
pub mod holder;
pub mod account;
pub mod error;

use issuer::*;   // private glob — exposes generated __client_accounts_* to #[program]
use holder::*;
pub use account::VestingSchedule;

declare_id!("...");

#[program]
pub mod my_program {
    use super::*;

    pub fn create(ctx: Context<Create>, amount: u64) -> Result<()> {
        issuer::create(ctx, amount)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        holder::claim(ctx)
    }
}
```

Role file shape (instruction + context struct together):
```rust
pub fn create(ctx: Context<Create>, amount: u64) -> Result<()> {
    require!(amount > 0, MyError::InvalidAmount);
    ctx.accounts.schedule.amount = amount;
    ctx.accounts.schedule.bump = ctx.bumps.schedule;
    // ... transfer, etc.
    Ok(())
}

#[derive(Accounts)]
pub struct Create<'info> {
    #[account(init, payer = issuer, space = 8 + Schedule::INIT_SPACE,
              seeds = [b"schedule", issuer.key().as_ref()], bump)]
    pub schedule: Account<'info, Schedule>,
    #[account(mut)]
    pub issuer: Signer<'info>,
    pub system_program: Program<'info, System>,
}
```

## IDL and types (project-specific)

This project symlinks the Anchor-generated files into the SDK rather than copying them:

```
sdk/src/idl.json  →  target/idl/token.json      (symlink)
sdk/src/token.ts  →  target/types/token.ts       (symlink)
```

Run `anchor build` to regenerate; the SDK picks up changes automatically. This is a deliberate pattern for this repo — don't replace symlinks with copies.

## SDK conventions

Before implementing SDK changes, ask which role needs what. The SDK mirrors the program's role split:

- One client class per role, named after the role (e.g. `IssuerClient(issuer)`, `HolderClient(holder, issuer, mint)` — adapt to the domain)
- Store all stable context (role pubkey, mint, counterpart pubkeys) in the constructor

Client shape:
```typescript
export class IssuerClient {
  private readonly program: anchor.Program<Token>;
  private readonly issuer: PublicKey;

  constructor(issuer: PublicKey) {
    this.issuer = issuer;
    this.program = createProgram(); // reads current global provider
  }

  async create(holder: PublicKey, amount: number): Promise<TransactionSignature> {
    return {
      signature: await this.program.methods
        .create(toBN(amount))
        .accounts({ issuer: this.issuer, holder })
        .rpc(),
    };
  }
}
```

**Types:**
- Token amounts (`u64`/`i64` on-chain) → `BN` in return types
- Time values (timestamps, durations in seconds) → `number` in return types
- SDK method parameters → `number` throughout; wrap to `BN` internally via a single `toBN` helper in `util.ts` with a comment explaining the conversion

**Token accounts** — auto-derive ATAs internally; expose as an optional override parameter at the end of the signature.

**Barrel exports** — `index.ts` is re-exports only, no logic.

## Testing with LiteSVM

Use LiteSVM's clock control instead of waiting. Test suite initialisation:

```typescript
const svm = fromWorkspace(".").withDefaultPrograms(); // loads deployed .so + SPL programs
const issuerProvider = new LiteSVMProvider(svm);
anchor.setProvider(issuerProvider as any);
```

Key clock APIs:

```typescript
const clock = svm.getClock();
clock.unixTimestamp = BigInt(startTime) + BigInt(offsetSecs);
svm.setClock(clock);
```

Structure tests to showcase the program's behaviour — time jumps, vault balance changes, account closure and rent reclaim. Each describe group gets its own actor keypair (fresh PDAs, no state conflicts).

**Client construction timing** — clients must be constructed with the correct provider active. If the constructor needs args that are only available after async setup (e.g. `mint` from `beforeAll`), split into two steps:

```typescript
// At describe-scope (sync): create keypair + provider
const newActor = () => {
  const keypair = Keypair.generate();
  svm.airdrop(keypair.publicKey, BigInt(LAMPORTS_PER_SOL));
  const provider = new LiteSVMProvider(svm, new anchor.Wallet(keypair));
  return { keypair, provider };
};

// In beforeAll (async): create client once mint is available
const makeClient = (keypair: Keypair, provider: LiteSVMProvider) => {
  anchor.setProvider(provider as any);
  const client = new HolderClient(keypair.publicKey, issuerPubkey, mint);
  anchor.setProvider(issuerProvider as any);
  return client;
};
```

Extract repetition into helpers (`setTime`, `setupSchedule`, `getTokenBalance`) when a pattern appears three or more times. Keep helper scope local to the test file.

## Devcontainer

Use devcontainers. Ask about the platform before recommending tooling. On macOS with Apple Silicon, suggest OrbStack over Docker Desktop — it runs `linux/arm64` natively and avoids OOM-kills on long Rust compilations.
