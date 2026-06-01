import type { BN } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";

export type { Token } from "./token";

export type TransactionSignature = {
  signature: string;
};

export type VestingSchedule = {
  admin: PublicKey;
  beneficiary: PublicKey;
  mint: PublicKey;
  amount: BN;
  startTime: BN;
  cliffDuration: BN;
  vestingDuration: BN;
  amountClaimed: BN;
  bump: number;
};
