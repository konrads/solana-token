import * as anchor from "@anchor-lang/core";
import { BN } from "@anchor-lang/core";
import { PublicKey, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { createProgram, createProgramWithProvider, findVestingSchedulePda, parseVestingSchedule } from "./util";
import type { Token, TransactionSignature, VestingSchedule, VestingState } from "./types";

export class BeneficiaryClient {
  private readonly program: anchor.Program<Token>;
  private readonly beneficiary: PublicKey;
  private readonly admin: PublicKey;
  private readonly mint: PublicKey;

  // provider: pass a wallet-adapter provider instead of relying on global anchor.setProvider
  constructor(beneficiary: PublicKey, admin: PublicKey, mint: PublicKey, provider?: anchor.Provider) {
    this.beneficiary = beneficiary;
    this.admin = admin;
    this.mint = mint;
    this.program = provider ? createProgramWithProvider(provider) : createProgram();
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

  // Phantom pattern: build unsigned tx, hand to useWallet().sendTransaction(tx, connection)
  async buildClaimVestingTx(beneficiaryTokenAccount?: PublicKey): Promise<Transaction> {
    const vestingSchedule = findVestingSchedulePda(this.admin, this.beneficiary, this.mint);
    const tokenAccount = beneficiaryTokenAccount ?? getAssociatedTokenAddressSync(this.mint, this.beneficiary);
    const tx = await this.program.methods
      .claimVesting()
      .accountsPartial({ vestingSchedule, beneficiaryTokenAccount: tokenAccount })
      .transaction();
    tx.feePayer = this.beneficiary;
    return tx;
  }

  async fetchVestingSchedule(): Promise<VestingSchedule> {
    const pda = findVestingSchedulePda(this.admin, this.beneficiary, this.mint);
    return parseVestingSchedule(await this.program.account.vestingSchedule.fetch(pda));
  }

  // beneficiary doesn't know their admin's pubkey; listing by memcmp avoids requiring it
  // beneficiary is second field after discriminator (past admin pubkey), offset 8+32=40
  async getSchedules(): Promise<VestingSchedule[]> {
    const accounts = await this.program.account.vestingSchedule.all([
      { memcmp: { offset: 40, bytes: this.beneficiary.toBase58() } },
    ]);
    return accounts.map(({ account }) => parseVestingSchedule(account));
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
