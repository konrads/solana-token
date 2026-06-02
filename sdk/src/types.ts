import type { BN } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";

export type { Token } from "./token";

export type TransactionSignature = {
  signature: string;
};

export type VestingState = {
  totalAmount: BN;
  vestedAmount: BN;
  claimedAmount: BN;
  claimableAmount: BN;
  unvestedAmount: BN;
  isFullyVested: boolean;
};

export type VestingSchedule = {
  admin: PublicKey;
  beneficiary: PublicKey;
  mint: PublicKey;
  amount: BN;
  startUnixTimestamp: number;
  cliffDurationSecs: number;
  vestingDurationSecs: number;
  amountClaimed: BN;
};
