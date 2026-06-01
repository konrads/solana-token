import * as anchor from "@anchor-lang/core";
import { LiteSVMProvider, fromWorkspace } from "anchor-litesvm";
import { Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction } from "@solana/web3.js";
import {
  createInitializeMintInstruction,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  getAccount,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { BN } from "@anchor-lang/core";
import { AdminClient, BeneficiaryClient, findVestingSchedulePda, findVaultPda } from "../sdk/src";

const TOTAL_TOKENS  = 1_000_000;
const CLIFF_SECONDS = 90  * 24 * 3600;  // 90 days
const DURATION_SECONDS = 365 * 24 * 3600;  // 1 year

describe("vesting", () => {
  const svm = fromWorkspace(".").withDefaultPrograms();

  const adminProvider = new LiteSVMProvider(svm);
  anchor.setProvider(adminProvider as any);
  const adminClient = new AdminClient(adminProvider.wallet.publicKey);

  let mint: anchor.web3.PublicKey;
  let adminTokenAccount: anchor.web3.PublicKey;

  // Creates a funded beneficiary keypair + provider + client.
  // Called at describe-scope so the client captures the correct provider.
  const newBeneficiary = () => {
    const keypair = Keypair.generate();
    svm.airdrop(keypair.publicKey, BigInt(LAMPORTS_PER_SOL));
    const provider = new LiteSVMProvider(svm, new anchor.Wallet(keypair));
    anchor.setProvider(provider as any);
    const client = new BeneficiaryClient(keypair.publicKey);
    anchor.setProvider(adminProvider as any);
    return { keypair, provider, client };
  };

  // Creates an ATA for `owner`, funded by the admin.
  const createAta = async (owner: anchor.web3.PublicKey): Promise<anchor.web3.PublicKey> => {
    const ata = getAssociatedTokenAddressSync(mint, owner);
    await adminProvider.sendAndConfirm!(
      new Transaction().add(
        createAssociatedTokenAccountInstruction(adminProvider.wallet.publicKey, ata, owner, mint)
      ),
      []
    );
    return ata;
  };

  beforeAll(async () => {
    const mintKeypair = Keypair.generate();
    const mintRent = await adminProvider.connection.getMinimumBalanceForRentExemption(MINT_SIZE);
    await adminProvider.sendAndConfirm!(
      new Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: adminProvider.wallet.publicKey,
          newAccountPubkey: mintKeypair.publicKey,
          lamports: mintRent,
          space: MINT_SIZE,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMintInstruction(mintKeypair.publicKey, 6, adminProvider.wallet.publicKey, null)
      ),
      [mintKeypair]
    );
    mint = mintKeypair.publicKey;

    adminTokenAccount = getAssociatedTokenAddressSync(mint, adminProvider.wallet.publicKey);
    await adminProvider.sendAndConfirm!(
      new Transaction().add(
        createAssociatedTokenAccountInstruction(
          adminProvider.wallet.publicKey, adminTokenAccount, adminProvider.wallet.publicKey, mint
        ),
        createMintToInstruction(mint, adminTokenAccount, adminProvider.wallet.publicKey, 10 * TOTAL_TOKENS)
      ),
      []
    );
  });

  beforeEach(() => {
    svm.expireBlockhash();
  });

  // ── createVestingSchedule ─────────────────────────────────────────────────

  describe("createVestingSchedule", () => {
    const { keypair } = newBeneficiary();
    let startTime: number;

    beforeAll(async () => {
      startTime = Number(svm.getClock().unixTimestamp);
    });

    it("fails with amount = 0", async () => {
      await expect(
        adminClient.createVestingSchedule(
          keypair.publicKey, mint, adminTokenAccount,
          new BN(0), new BN(startTime), new BN(CLIFF_SECONDS), new BN(DURATION_SECONDS),
        )
      ).rejects.toThrow(/InvalidAmount/);
    });

    it("fails when cliff exceeds vesting duration", async () => {
      await expect(
        adminClient.createVestingSchedule(
          keypair.publicKey, mint, adminTokenAccount,
          new BN(TOTAL_TOKENS), new BN(startTime), new BN(DURATION_SECONDS), new BN(CLIFF_SECONDS),
        )
      ).rejects.toThrow(/CliffExceedsDuration/);
    });

    it("locks tokens in vault", async () => {
      await adminClient.createVestingSchedule(
        keypair.publicKey, mint, adminTokenAccount,
        new BN(TOTAL_TOKENS), new BN(startTime), new BN(CLIFF_SECONDS), new BN(DURATION_SECONDS),
      );

      const vestingPda = findVestingSchedulePda(adminProvider.wallet.publicKey, keypair.publicKey, mint);
      const vault = await getAccount(adminProvider.connection, findVaultPda(vestingPda));
      expect(Number(vault.amount)).toBe(TOTAL_TOKENS);
    });
  });

  // ── schedule state ────────────────────────────────────────────────────────

  describe("schedule state", () => {
    const { keypair, client } = newBeneficiary();
    let startTime: number;

    beforeAll(async () => {
      startTime = Number(svm.getClock().unixTimestamp);
      await createAta(keypair.publicKey);
      await adminClient.createVestingSchedule(
        keypair.publicKey, mint, adminTokenAccount,
        new BN(TOTAL_TOKENS), new BN(startTime), new BN(CLIFF_SECONDS), new BN(DURATION_SECONDS),
      );
    });

    it("stores correct fields on-chain", async () => {
      const schedule = await client.fetchVestingSchedule(adminProvider.wallet.publicKey, mint);
      expect(schedule.admin.toString()).toBe(adminProvider.wallet.publicKey.toString());
      expect(schedule.beneficiary.toString()).toBe(keypair.publicKey.toString());
      expect(schedule.amount.toNumber()).toBe(TOTAL_TOKENS);
      expect(schedule.startUnixTimestamp.toNumber()).toBe(startTime);
      expect(schedule.cliffDurationSecs.toNumber()).toBe(CLIFF_SECONDS);
      expect(schedule.vestingDurationSecs.toNumber()).toBe(DURATION_SECONDS);
      expect(schedule.amountClaimed.toNumber()).toBe(0);
    });
  });

  // ── basic claim ───────────────────────────────────────────────────────────

  describe("basic claim", () => {
    const { keypair, client } = newBeneficiary();
    let beneficiaryTokenAccount: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      startTime = Number(svm.getClock().unixTimestamp);
      beneficiaryTokenAccount = await createAta(keypair.publicKey);
      await adminClient.createVestingSchedule(
        keypair.publicKey, mint, adminTokenAccount,
        new BN(TOTAL_TOKENS), new BN(startTime), new BN(CLIFF_SECONDS), new BN(DURATION_SECONDS),
      );
    });

    it("fails to claim before cliff", async () => {
      await expect(
        client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount)
      ).rejects.toThrow(/NothingToClaim/);
    });

    it("claims partial amount just after cliff", async () => {
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(CLIFF_SECONDS) + 1n;
      svm.setClock(clock);

      await client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount);

      const elapsed = CLIFF_SECONDS + 1;
      const expected = Math.floor(TOTAL_TOKENS * elapsed / DURATION_SECONDS);
      const account = await getAccount(adminProvider.connection, beneficiaryTokenAccount);
      expect(Number(account.amount)).toBe(expected);
    });

    it("claims remaining tokens at full vesting", async () => {
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(DURATION_SECONDS);
      svm.setClock(clock);

      await client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount);

      const account = await getAccount(adminProvider.connection, beneficiaryTokenAccount);
      expect(Number(account.amount)).toBe(TOTAL_TOKENS);
    });

    it("fails when nothing left to claim", async () => {
      await expect(
        client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount)
      ).rejects.toThrow(/NothingToClaim/);
    });
  });

  // ── progressive vesting ───────────────────────────────────────────────────

  describe("progressive vesting", () => {
    const { keypair, client } = newBeneficiary();
    let beneficiaryTokenAccount: anchor.web3.PublicKey;
    let vestingPda: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      startTime = Number(svm.getClock().unixTimestamp);
      beneficiaryTokenAccount = await createAta(keypair.publicKey);
      await adminClient.createVestingSchedule(
        keypair.publicKey, mint, adminTokenAccount,
        new BN(TOTAL_TOKENS), new BN(startTime), new BN(CLIFF_SECONDS), new BN(DURATION_SECONDS),
      );
      vestingPda = findVestingSchedulePda(adminProvider.wallet.publicKey, keypair.publicKey, mint);
    });

    it("claims 25% at quarter vesting", async () => {
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(DURATION_SECONDS / 4);
      svm.setClock(clock);

      await client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount);

      const account = await getAccount(adminProvider.connection, beneficiaryTokenAccount);
      const vault = await getAccount(adminProvider.connection, findVaultPda(vestingPda));
      expect(Number(account.amount)).toBe(TOTAL_TOKENS / 4);
      expect(Number(vault.amount)).toBe(TOTAL_TOKENS * 3 / 4);
    });

    it("claims next 25% at half vesting", async () => {
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(DURATION_SECONDS / 2);
      svm.setClock(clock);

      await client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount);

      const account = await getAccount(adminProvider.connection, beneficiaryTokenAccount);
      const vault = await getAccount(adminProvider.connection, findVaultPda(vestingPda));
      expect(Number(account.amount)).toBe(TOTAL_TOKENS / 2);
      expect(Number(vault.amount)).toBe(TOTAL_TOKENS / 2);
    });

    it("claims next 25% at three-quarter vesting", async () => {
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(DURATION_SECONDS * 3 / 4);
      svm.setClock(clock);

      await client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount);

      const account = await getAccount(adminProvider.connection, beneficiaryTokenAccount);
      const vault = await getAccount(adminProvider.connection, findVaultPda(vestingPda));
      expect(Number(account.amount)).toBe(TOTAL_TOKENS * 3 / 4);
      expect(Number(vault.amount)).toBe(TOTAL_TOKENS / 4);
    });

    it("claims final 25% at full vesting", async () => {
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(DURATION_SECONDS);
      svm.setClock(clock);

      await client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount);

      const account = await getAccount(adminProvider.connection, beneficiaryTokenAccount);
      const vault = await getAccount(adminProvider.connection, findVaultPda(vestingPda));
      expect(Number(account.amount)).toBe(TOTAL_TOKENS);
      expect(Number(vault.amount)).toBe(0);
    });
  });

  // ── zero cliff ────────────────────────────────────────────────────────────

  describe("zero cliff", () => {
    const { keypair, client } = newBeneficiary();
    let beneficiaryTokenAccount: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      startTime = Number(svm.getClock().unixTimestamp);
      beneficiaryTokenAccount = await createAta(keypair.publicKey);
      await adminClient.createVestingSchedule(
        keypair.publicKey, mint, adminTokenAccount,
        new BN(TOTAL_TOKENS), new BN(startTime), new BN(0), new BN(DURATION_SECONDS),
      );
    });

    it("begins vesting immediately from start time", async () => {
      const ONE_MONTH = 30 * 24 * 3600;
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(ONE_MONTH);
      svm.setClock(clock);

      await client.claim(adminProvider.wallet.publicKey, mint, beneficiaryTokenAccount);

      const expected = Math.floor(TOTAL_TOKENS * ONE_MONTH / DURATION_SECONDS);
      const account = await getAccount(adminProvider.connection, beneficiaryTokenAccount);
      expect(Number(account.amount)).toBe(expected);
      expect(Number(account.amount)).toBeGreaterThan(0);
    });
  });

  // ── two beneficiaries ─────────────────────────────────────────────────────

  describe("two beneficiaries", () => {
    const { keypair: keypairA, client: clientA } = newBeneficiary();
    const { keypair: keypairB, client: clientB } = newBeneficiary();
    let tokenAccountA: anchor.web3.PublicKey;
    let tokenAccountB: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      startTime = Number(svm.getClock().unixTimestamp);
      tokenAccountA = await createAta(keypairA.publicKey);
      tokenAccountB = await createAta(keypairB.publicKey);
      await adminClient.createVestingSchedule(
        keypairA.publicKey, mint, adminTokenAccount,
        new BN(TOTAL_TOKENS), new BN(startTime), new BN(CLIFF_SECONDS), new BN(DURATION_SECONDS),
      );
      await adminClient.createVestingSchedule(
        keypairB.publicKey, mint, adminTokenAccount,
        new BN(TOTAL_TOKENS), new BN(startTime), new BN(CLIFF_SECONDS), new BN(DURATION_SECONDS),
      );
    });

    it("beneficiary A claims without affecting beneficiary B", async () => {
      const clock = svm.getClock();
      clock.unixTimestamp = BigInt(startTime) + BigInt(DURATION_SECONDS);
      svm.setClock(clock);

      await clientA.claim(adminProvider.wallet.publicKey, mint, tokenAccountA);

      const accountA = await getAccount(adminProvider.connection, tokenAccountA);
      const accountB = await getAccount(adminProvider.connection, tokenAccountB);
      expect(Number(accountA.amount)).toBe(TOTAL_TOKENS);
      expect(Number(accountB.amount)).toBe(0);
    });

    it("beneficiary B claims independently", async () => {
      await clientB.claim(adminProvider.wallet.publicKey, mint, tokenAccountB);

      const accountB = await getAccount(adminProvider.connection, tokenAccountB);
      expect(Number(accountB.amount)).toBe(TOTAL_TOKENS);
    });
  });
});
