import * as anchor from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createProgram, findVestingSchedulePda, toBN } from "./util";
import type { Token, TransactionSignature, VestingSchedule } from "./types";

export class AdminClient {
  private readonly program: anchor.Program<Token>;
  private readonly admin: PublicKey;

  constructor(admin: PublicKey) {
    this.admin = admin;
    this.program = createProgram();
  }

  async createVestingSchedule(
    beneficiary: PublicKey,
    mint: PublicKey,
    amount: number,
    startUnixTimestamp: number,
    cliffDurationSecs: number,
    vestingDurationSecs: number,
    adminTokenAccount?: PublicKey,
  ): Promise<TransactionSignature> {
    const tokenAccount = adminTokenAccount ?? getAssociatedTokenAddressSync(mint, this.admin);
    return {
      signature: await this.program.methods
        .createVestingSchedule(toBN(amount), toBN(startUnixTimestamp), toBN(cliffDurationSecs), toBN(vestingDurationSecs))
        .accounts({ admin: this.admin, beneficiary, mint, adminTokenAccount: tokenAccount })
        .rpc(),
    };
  }

  async cleanupVestingSchedule(beneficiary: PublicKey, mint: PublicKey): Promise<TransactionSignature> {
    const vestingSchedule = findVestingSchedulePda(this.admin, beneficiary, mint);
    return {
      signature: await this.program.methods
        .cleanupVestingSchedule()
        .accountsPartial({ admin: this.admin, vestingSchedule })
        .rpc(),
    };
  }

  async fetchVestingSchedule(beneficiary: PublicKey, mint: PublicKey): Promise<VestingSchedule> {
    const pda = findVestingSchedulePda(this.admin, beneficiary, mint);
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
}
