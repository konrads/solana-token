import * as anchor from "@anchor-lang/core";
import { BN } from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";
import IDL from "./idl.json";
import type { Token, VestingSchedule } from "./types";

export const PROGRAM_ID = new PublicKey(IDL.address);

export function createProgram(): anchor.Program<Token> {
  return new anchor.Program<Token>(IDL as unknown as Token);
}

// wallet adapters supply their own provider per user; avoids mutating global state in React
export function createProgramWithProvider(provider: anchor.Provider): anchor.Program<Token> {
  return new anchor.Program<Token>(IDL as unknown as Token, provider);
}

// for pages that display vesting data before any wallet is connected
export function createReadonlyProgram(connection: Connection): anchor.Program<Token> {
  const provider = new anchor.AnchorProvider(connection, {} as anchor.Wallet, {});
  return new anchor.Program<Token>(IDL as unknown as Token, provider);
}

// Anchor requires BN for on-chain u64 values. SDK methods accept plain numbers;
// toBN wraps the conversion internally so consumers never touch BN directly.
export function toBN(n: number): BN {
  return new BN(n);
}

export function parseVestingSchedule(raw: any): VestingSchedule {
  return {
    admin: raw.admin,
    beneficiary: raw.beneficiary,
    mint: raw.mint,
    amount: raw.amount,
    startUnixTimestamp: raw.startUnixTimestamp.toNumber(),
    cliffDurationSecs: raw.cliffDurationSecs.toNumber(),
    vestingDurationSecs: raw.vestingDurationSecs.toNumber(),
    amountClaimed: raw.amountClaimed,
  };
}

export function findVestingSchedulePda(admin: PublicKey, beneficiary: PublicKey, mint: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("vesting"), admin.toBuffer(), beneficiary.toBuffer(), mint.toBuffer()],
    PROGRAM_ID
  );
  return pda;
}

export function findVaultPda(vestingSchedule: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), vestingSchedule.toBuffer()],
    PROGRAM_ID
  );
  return pda;
}
