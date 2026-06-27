import * as anchor from "@anchor-lang/core";
import { PublicKey, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createProgram, createProgramWithProvider, findVestingSchedulePda, parseVestingSchedule, toBN } from "./util";
import type { Token, TransactionSignature, VestingSchedule } from "./types";

export class AdminClient {
  private readonly program: anchor.Program<Token>;
  private readonly admin: PublicKey;

  // provider: pass a wallet-adapter provider instead of relying on global anchor.setProvider
  constructor(admin: PublicKey, provider?: anchor.Provider) {
    this.admin = admin;
    this.program = provider ? createProgramWithProvider(provider) : createProgram();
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

  // Phantom pattern: build unsigned tx, hand to useWallet().sendTransaction(tx, connection)
  async buildCreateVestingScheduleTx(
    beneficiary: PublicKey,
    mint: PublicKey,
    amount: number,
    startUnixTimestamp: number,
    cliffDurationSecs: number,
    vestingDurationSecs: number,
    adminTokenAccount?: PublicKey,
  ): Promise<Transaction> {
    const tokenAccount = adminTokenAccount ?? getAssociatedTokenAddressSync(mint, this.admin);
    const tx = await this.program.methods
      .createVestingSchedule(toBN(amount), toBN(startUnixTimestamp), toBN(cliffDurationSecs), toBN(vestingDurationSecs))
      .accounts({ admin: this.admin, beneficiary, mint, adminTokenAccount: tokenAccount })
      .transaction();
    tx.feePayer = this.admin;
    return tx;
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

  // Phantom pattern: build unsigned tx, hand to useWallet().sendTransaction(tx, connection)
  async buildCleanupVestingScheduleTx(beneficiary: PublicKey, mint: PublicKey): Promise<Transaction> {
    const vestingSchedule = findVestingSchedulePda(this.admin, beneficiary, mint);
    const tx = await this.program.methods
      .cleanupVestingSchedule()
      .accountsPartial({ admin: this.admin, vestingSchedule })
      .transaction();
    tx.feePayer = this.admin;
    return tx;
  }

  async fetchVestingSchedule(beneficiary: PublicKey, mint: PublicKey): Promise<VestingSchedule> {
    const pda = findVestingSchedulePda(this.admin, beneficiary, mint);
    return parseVestingSchedule(await this.program.account.vestingSchedule.fetch(pda));
  }

  // admin is first field after discriminator, offset 8
  async getSchedules(): Promise<VestingSchedule[]> {
    const accounts = await this.program.account.vestingSchedule.all([
      { memcmp: { offset: 8, bytes: this.admin.toBase58() } },
    ]);
    return accounts.map(({ account }) => parseVestingSchedule(account));
  }
}
