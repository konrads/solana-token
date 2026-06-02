import * as anchor from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createProgram, findVestingSchedulePda } from "./util";
import type { Token, TransactionSignature, VestingSchedule } from "./types";

export class BeneficiaryClient {
  private readonly program: anchor.Program<Token>;
  private readonly beneficiary: PublicKey;

  constructor(beneficiary: PublicKey) {
    this.beneficiary = beneficiary;
    this.program = createProgram();
  }

  async claimVesting(
    admin: PublicKey,
    mint: PublicKey,
    beneficiaryTokenAccount?: PublicKey,
  ): Promise<TransactionSignature> {
    const vestingSchedule = findVestingSchedulePda(admin, this.beneficiary, mint);
    const tokenAccount = beneficiaryTokenAccount ?? getAssociatedTokenAddressSync(mint, this.beneficiary);
    return {
      signature: await this.program.methods
        .claimVesting()
        .accountsPartial({ vestingSchedule, beneficiaryTokenAccount: tokenAccount })
        .rpc(),
    };
  }

  async fetchVestingSchedule(admin: PublicKey, mint: PublicKey): Promise<VestingSchedule> {
    const pda = findVestingSchedulePda(admin, this.beneficiary, mint);
    return this.program.account.vestingSchedule.fetch(pda);
  }
}
