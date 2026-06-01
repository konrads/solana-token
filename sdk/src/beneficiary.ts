import * as anchor from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { createProgram } from "./program";
import { findVestingSchedulePda } from "./pda";
import type { Token, TransactionSignature, VestingSchedule } from "./types";

export class BeneficiaryClient {
  private readonly program: anchor.Program<Token>;
  private readonly beneficiary: PublicKey;

  constructor(beneficiary: PublicKey) {
    this.beneficiary = beneficiary;
    this.program = createProgram();
  }

  async claim(
    admin: PublicKey,
    mint: PublicKey,
    beneficiaryTokenAccount: PublicKey,
  ): Promise<TransactionSignature> {
    const vestingSchedule = findVestingSchedulePda(admin, this.beneficiary, mint);
    return {
      signature: await this.program.methods
        .claim()
        .accountsPartial({ vestingSchedule, beneficiaryTokenAccount })
        .rpc(),
    };
  }

  async fetchVestingSchedule(admin: PublicKey, mint: PublicKey): Promise<VestingSchedule> {
    const pda = findVestingSchedulePda(admin, this.beneficiary, mint);
    return this.program.account.vestingSchedule.fetch(pda);
  }
}
