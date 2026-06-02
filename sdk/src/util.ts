import * as anchor from "@anchor-lang/core";
import { BN } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import IDL from "./idl.json";
import type { Token } from "./types";

export const PROGRAM_ID = new PublicKey(IDL.address);

export function createProgram(): anchor.Program<Token> {
  return new anchor.Program<Token>(IDL as unknown as Token);
}

// Anchor requires BN for on-chain u64 values. SDK methods accept plain numbers;
// toBN wraps the conversion internally so consumers never touch BN directly.
export function toBN(n: number): BN {
  return new BN(n);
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
