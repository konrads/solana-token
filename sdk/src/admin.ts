import * as anchor from "@anchor-lang/core";
import type { BN } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { createProgram } from "./util";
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
    startUnixTimestamp: BN,
    cliffDurationSecs: BN,
    vestingDurationSecs: BN,
  ): Promise<TransactionSignature> {
    return {
      signature: await this.program.methods
        .createVestingSchedule(amount, startUnixTimestamp, cliffDurationSecs, vestingDurationSecs)
        .accounts({ admin: this.admin, beneficiary, mint, adminTokenAccount })
        .rpc(),
    };
  }
}
