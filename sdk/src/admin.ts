import * as anchor from "@anchor-lang/core";
import type { BN } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { createProgram } from "./program";
import type { Token, TransactionSignature } from "./types";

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
    adminTokenAccount: PublicKey,
    amount: BN,
    startTime: BN,
    cliffDuration: BN,
    vestingDuration: BN,
  ): Promise<TransactionSignature> {
    return {
      signature: await this.program.methods
        .createVestingSchedule(amount, startTime, cliffDuration, vestingDuration)
        .accounts({ admin: this.admin, beneficiary, mint, adminTokenAccount })
        .rpc(),
    };
  }
}
