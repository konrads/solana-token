import * as anchor from "@anchor-lang/core";
import { BN } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createProgram, findVestingSchedulePda } from "./util";
import type { Token, TransactionSignature, VestingSchedule, VestingState } from "./types";

export class BeneficiaryClient {
  private readonly program: anchor.Program<Token>;
  private readonly beneficiary: PublicKey;
  private readonly admin: PublicKey;
  private readonly mint: PublicKey;

  constructor(beneficiary: PublicKey, admin: PublicKey, mint: PublicKey) {
    this.beneficiary = beneficiary;
    this.admin = admin;
    this.mint = mint;
    this.program = createProgram();
  }

  async claimVesting(beneficiaryTokenAccount?: PublicKey): Promise<TransactionSignature> {
    const vestingSchedule = findVestingSchedulePda(this.admin, this.beneficiary, this.mint);
    const tokenAccount = beneficiaryTokenAccount ?? getAssociatedTokenAddressSync(this.mint, this.beneficiary);
    return {
      signature: await this.program.methods
        .claimVesting()
        .accountsPartial({ vestingSchedule, beneficiaryTokenAccount: tokenAccount })
        .rpc(),
    };
  }

  async fetchVestingSchedule(): Promise<VestingSchedule> {
    const pda = findVestingSchedulePda(this.admin, this.beneficiary, this.mint);
    const raw = await this.program.account.vestingSchedule.fetch(pda);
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

  async fetchVestingState(nowSecs?: number): Promise<VestingState> {
    const schedule = await this.fetchVestingSchedule();
    const now = nowSecs ?? Math.floor(Date.now() / 1000);
    const { amount, amountClaimed, startUnixTimestamp: start, cliffDurationSecs: cliff, vestingDurationSecs: duration } = schedule;

    const cliffTime = start + cliff;
    const endTime = start + duration;

    let vested: BN;
    if (now < cliffTime) {
      vested = new BN(0);
    } else if (now >= endTime) {
      vested = amount;
    } else {
      vested = amount.muln(now - start).divn(duration);
    }

    return {
      totalAmount: amount,
      vestedAmount: vested,
      claimedAmount: amountClaimed,
      claimableAmount: vested.sub(amountClaimed),
      unvestedAmount: amount.sub(vested),
      isFullyVested: now >= endTime,
    };
  }
}
