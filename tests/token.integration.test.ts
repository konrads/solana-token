/**
 * Integration tests against solana-test-validator.
 * Unlike the LiteSVM tests, time advances in real seconds — clock manipulation
 * is not available, so vesting durations are kept short and tests use sleep.
 *
 * Prerequisites:
 *   solana-test-validator --reset &
 *   anchor deploy
 *
 * Run:
 *   ANCHOR_PROVIDER_URL=http://localhost:8899 ANCHOR_WALLET=./wallet.json pnpm jest token.integration
 */

import * as anchor from "@anchor-lang/core";
import { Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction } from "@solana/web3.js";
import {
  createInitializeMintInstruction,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { AdminClient, BeneficiaryClient } from "../sdk/src";

const TOTAL_TOKENS  = 1_000_000;
const CLIFF_SECS    = 0;
const DURATION_SECS = 5;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe("vesting integration", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const adminClient = new AdminClient(provider.wallet.publicKey);
  const beneficiaryKeypair = Keypair.generate();

  let mint: anchor.web3.PublicKey;
  let adminTokenAccount: anchor.web3.PublicKey;
  let beneficiaryClient: BeneficiaryClient;
  let startTime: number;

  beforeAll(async () => {
    const sig = await provider.connection.requestAirdrop(beneficiaryKeypair.publicKey, LAMPORTS_PER_SOL);
    await provider.connection.confirmTransaction(sig);

    const mintKeypair = Keypair.generate();
    const mintRent = await provider.connection.getMinimumBalanceForRentExemption(MINT_SIZE);
    await provider.sendAndConfirm(
      new Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: provider.wallet.publicKey,
          newAccountPubkey: mintKeypair.publicKey,
          lamports: mintRent,
          space: MINT_SIZE,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMintInstruction(mintKeypair.publicKey, 6, provider.wallet.publicKey, null)
      ),
      [mintKeypair]
    );
    mint = mintKeypair.publicKey;

    adminTokenAccount = getAssociatedTokenAddressSync(mint, provider.wallet.publicKey);
    await provider.sendAndConfirm(
      new Transaction().add(
        createAssociatedTokenAccountInstruction(
          provider.wallet.publicKey, adminTokenAccount, provider.wallet.publicKey, mint
        ),
        createMintToInstruction(mint, adminTokenAccount, provider.wallet.publicKey, TOTAL_TOKENS)
      ),
      []
    );

    await provider.sendAndConfirm(
      new Transaction().add(
        createAssociatedTokenAccountInstruction(
          provider.wallet.publicKey,
          getAssociatedTokenAddressSync(mint, beneficiaryKeypair.publicKey),
          beneficiaryKeypair.publicKey,
          mint
        )
      ),
      []
    );

    // Construct beneficiary client with beneficiary provider active
    anchor.setProvider(new anchor.AnchorProvider(
      provider.connection, new anchor.Wallet(beneficiaryKeypair), {}
    ));
    beneficiaryClient = new BeneficiaryClient(beneficiaryKeypair.publicKey, provider.wallet.publicKey, mint);
    anchor.setProvider(provider);

    startTime = Math.floor(Date.now() / 1000);
  }, 30_000);

  it("creates schedule and verifies on-chain state", async () => {
    await adminClient.createVestingSchedule(
      beneficiaryKeypair.publicKey, mint, TOTAL_TOKENS, startTime, CLIFF_SECS, DURATION_SECS,
    );

    const schedule = await beneficiaryClient.fetchVestingSchedule();
    expect(schedule.amount.toNumber()).toBe(TOTAL_TOKENS);
    expect(schedule.amountClaimed.toNumber()).toBe(0);
    expect(schedule.cliffDurationSecs).toBe(CLIFF_SECS);
    expect(schedule.vestingDurationSecs).toBe(DURATION_SECS);
  });

  it("AdminClient.getSchedules returns the schedule for this admin", async () => {
    const schedules = await adminClient.getSchedules();
    expect(schedules.length).toBeGreaterThanOrEqual(1);
    expect(
      schedules.some(s => s.beneficiary.toString() === beneficiaryKeypair.publicKey.toString())
    ).toBe(true);
  });

  it("BeneficiaryClient.getSchedules returns the schedule for this beneficiary", async () => {
    const schedules = await beneficiaryClient.getSchedules();
    expect(schedules.length).toBeGreaterThanOrEqual(1);
    expect(schedules.some(s => s.amount.toNumber() === TOTAL_TOKENS)).toBe(true);
  });

  it("claims after vesting duration elapses", async () => {
    await sleep((DURATION_SECS + 1) * 1000);

    await beneficiaryClient.claimVesting();

    const state = await beneficiaryClient.fetchVestingState();
    expect(state.claimedAmount.toNumber()).toBe(TOTAL_TOKENS);
    expect(state.isFullyVested).toBe(true);
  }, 15_000);
});
