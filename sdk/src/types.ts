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
  startUnixTimestamp: BN;
  cliffDurationSecs: BN;
  vestingDurationSecs: BN;
  amountClaimed: BN;
  bump: number;
};
