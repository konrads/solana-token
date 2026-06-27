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

import { AdminClient, BeneficiaryClient, findVestingSchedulePda, findVaultPda } from "../sdk/src";

const TOTAL_TOKENS     = 1_000_000;
const CLIFF_SECONDS    = 90  * 24 * 3600;  // 90 days
const DURATION_SECONDS = 365 * 24 * 3600;  // 1 year

describe("vesting", () => {
  const svm = fromWorkspace(".").withDefaultPrograms();

  const adminProvider = new LiteSVMProvider(svm);
  anchor.setProvider(adminProvider as any);
  const adminClient = new AdminClient(adminProvider.wallet.publicKey);

  let mint: anchor.web3.PublicKey;
  let adminTokenAccount: anchor.web3.PublicKey;

  // at describe-scope so each block gets its own keypair and fresh PDAs
  const newBeneficiary = () => {
    const keypair = Keypair.generate();
    svm.airdrop(keypair.publicKey, BigInt(LAMPORTS_PER_SOL));
    const provider = new LiteSVMProvider(svm, new anchor.Wallet(keypair));
    return { keypair, provider };
  };

  // call from beforeAll — constructor needs mint, which isn't set at describe-scope
  const makeClient = (keypair: Keypair, provider: LiteSVMProvider): BeneficiaryClient => {
    anchor.setProvider(provider as any);
    const client = new BeneficiaryClient(keypair.publicKey, adminProvider.wallet.publicKey, mint);
    anchor.setProvider(adminProvider as any);
    return client;
  };

  // admin is fee payer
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

  const setTime = (startTime: number, offsetSecs: number): void => {
    const clock = svm.getClock();
    clock.unixTimestamp = BigInt(startTime) + BigInt(offsetSecs);
    svm.setClock(clock);
  };

  // returns startTime so tests can jump the clock relative to schedule start
  const setupSchedule = async (
    keypair: Keypair,
    cliffSecs: number = CLIFF_SECONDS,
    durationSecs: number = DURATION_SECONDS,
  ): Promise<{ startTime: number; tokenAccount: anchor.web3.PublicKey }> => {
    const startTime = Number(svm.getClock().unixTimestamp);
    const tokenAccount = await createAta(keypair.publicKey);
    await adminClient.createVestingSchedule(
      keypair.publicKey, mint, TOTAL_TOKENS, startTime, cliffSecs, durationSecs,
    );
    return { startTime, tokenAccount };
  };

  // returns amount as number, not BN
  const getTokenBalance = async (address: anchor.web3.PublicKey): Promise<number> => {
    return Number((await getAccount(adminProvider.connection, address)).amount);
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
          keypair.publicKey, mint, 0, startTime, CLIFF_SECONDS, DURATION_SECONDS,
        )
      ).rejects.toThrow(/InvalidAmount/);
    });

    it("fails when cliff exceeds vesting duration", async () => {
      await expect(
        adminClient.createVestingSchedule(
          keypair.publicKey, mint, TOTAL_TOKENS, startTime, DURATION_SECONDS, CLIFF_SECONDS,
        )
      ).rejects.toThrow(/CliffExceedsDuration/);
    });

    it("locks tokens in vault", async () => {
      await adminClient.createVestingSchedule(
        keypair.publicKey, mint, TOTAL_TOKENS, startTime, CLIFF_SECONDS, DURATION_SECONDS,
      );

      const vestingPda = findVestingSchedulePda(adminProvider.wallet.publicKey, keypair.publicKey, mint);
      expect(await getTokenBalance(findVaultPda(vestingPda))).toBe(TOTAL_TOKENS);
    });
  });

  // ── schedule state ────────────────────────────────────────────────────────

  describe("schedule state", () => {
    const { keypair, provider } = newBeneficiary();
    let client: BeneficiaryClient;
    let startTime: number;

    beforeAll(async () => {
      client = makeClient(keypair, provider);
      ({ startTime } = await setupSchedule(keypair));
    });

    it("stores correct fields on-chain", async () => {
      const schedule = await client.fetchVestingSchedule();
      expect(schedule.admin.toString()).toBe(adminProvider.wallet.publicKey.toString());
      expect(schedule.beneficiary.toString()).toBe(keypair.publicKey.toString());
      expect(schedule.amount.toNumber()).toBe(TOTAL_TOKENS);
      expect(schedule.startUnixTimestamp).toBe(startTime);
      expect(schedule.cliffDurationSecs).toBe(CLIFF_SECONDS);
      expect(schedule.vestingDurationSecs).toBe(DURATION_SECONDS);
      expect(schedule.amountClaimed.toNumber()).toBe(0);
    });
  });

  // ── basic claim ───────────────────────────────────────────────────────────

  describe("basic claim", () => {
    const { keypair, provider } = newBeneficiary();
    let client: BeneficiaryClient;
    let tokenAccount: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      client = makeClient(keypair, provider);
      ({ startTime, tokenAccount } = await setupSchedule(keypair));
    });

    it("fails to claim before cliff", async () => {
      await expect(
        client.claimVesting()
      ).rejects.toThrow(/NothingToClaim/);
    });

    it("claims partial amount just after cliff", async () => {
      setTime(startTime, CLIFF_SECONDS + 1);
      await client.claimVesting();
      expect(await getTokenBalance(tokenAccount)).toBe(Math.floor(TOTAL_TOKENS * (CLIFF_SECONDS + 1) / DURATION_SECONDS));
    });

    it("claims remaining tokens at full vesting", async () => {
      setTime(startTime, DURATION_SECONDS);
      await client.claimVesting();
      expect(await getTokenBalance(tokenAccount)).toBe(TOTAL_TOKENS);
    });

    it("fails when nothing left to claim", async () => {
      await expect(
        client.claimVesting()
      ).rejects.toThrow(/NothingToClaim/);
    });
  });

  // ── progressive vesting ───────────────────────────────────────────────────

  describe("progressive vesting", () => {
    const { keypair, provider } = newBeneficiary();
    let client: BeneficiaryClient;
    let tokenAccount: anchor.web3.PublicKey;
    let vestingPda: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      client = makeClient(keypair, provider);
      ({ startTime, tokenAccount } = await setupSchedule(keypair));
      vestingPda = findVestingSchedulePda(adminProvider.wallet.publicKey, keypair.publicKey, mint);
    });

    it("claims 25% at quarter vesting", async () => {
      setTime(startTime, DURATION_SECONDS / 4);
      await client.claimVesting();
      expect(await getTokenBalance(tokenAccount)).toBe(TOTAL_TOKENS / 4);
      expect(await getTokenBalance(findVaultPda(vestingPda))).toBe(TOTAL_TOKENS * 3 / 4);
    });

    it("claims next 25% at half vesting", async () => {
      setTime(startTime, DURATION_SECONDS / 2);
      await client.claimVesting();
      expect(await getTokenBalance(tokenAccount)).toBe(TOTAL_TOKENS / 2);
      expect(await getTokenBalance(findVaultPda(vestingPda))).toBe(TOTAL_TOKENS / 2);
    });

    it("claims next 25% at three-quarter vesting", async () => {
      setTime(startTime, DURATION_SECONDS * 3 / 4);
      await client.claimVesting();
      expect(await getTokenBalance(tokenAccount)).toBe(TOTAL_TOKENS * 3 / 4);
      expect(await getTokenBalance(findVaultPda(vestingPda))).toBe(TOTAL_TOKENS / 4);
    });

    it("claims final 25% at full vesting", async () => {
      setTime(startTime, DURATION_SECONDS);
      await client.claimVesting();
      expect(await getTokenBalance(tokenAccount)).toBe(TOTAL_TOKENS);
      expect(await getTokenBalance(findVaultPda(vestingPda))).toBe(0);
    });
  });

  // ── zero cliff ────────────────────────────────────────────────────────────

  describe("zero cliff", () => {
    const { keypair, provider } = newBeneficiary();
    let client: BeneficiaryClient;
    let tokenAccount: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      client = makeClient(keypair, provider);
      ({ startTime, tokenAccount } = await setupSchedule(keypair, 0));
    });

    it("begins vesting immediately from start time", async () => {
      const ONE_MONTH = 30 * 24 * 3600;
      setTime(startTime, ONE_MONTH);
      await client.claimVesting();
      const balance = await getTokenBalance(tokenAccount);
      expect(balance).toBe(Math.floor(TOTAL_TOKENS * ONE_MONTH / DURATION_SECONDS));
      expect(balance).toBeGreaterThan(0);
    });
  });

  // ── two beneficiaries ─────────────────────────────────────────────────────

  describe("two beneficiaries", () => {
    const { keypair: keypairA, provider: providerA } = newBeneficiary();
    const { keypair: keypairB, provider: providerB } = newBeneficiary();
    let clientA: BeneficiaryClient;
    let clientB: BeneficiaryClient;
    let tokenAccountA: anchor.web3.PublicKey;
    let tokenAccountB: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      clientA = makeClient(keypairA, providerA);
      clientB = makeClient(keypairB, providerB);
      ({ startTime, tokenAccount: tokenAccountA } = await setupSchedule(keypairA));
      ({ tokenAccount: tokenAccountB } = await setupSchedule(keypairB));
    });

    it("beneficiary A claims without affecting beneficiary B", async () => {
      setTime(startTime, DURATION_SECONDS);
      await clientA.claimVesting();
      expect(await getTokenBalance(tokenAccountA)).toBe(TOTAL_TOKENS);
      expect(await getTokenBalance(tokenAccountB)).toBe(0);
    });

    it("beneficiary B claims independently", async () => {
      await clientB.claimVesting();
      expect(await getTokenBalance(tokenAccountB)).toBe(TOTAL_TOKENS);
    });
  });

  // ── phantom-style tx builder ──────────────────────────────────────────────

  describe("buildClaimVestingTx", () => {
    const { keypair, provider } = newBeneficiary();
    let client: BeneficiaryClient;
    let tokenAccount: anchor.web3.PublicKey;
    let startTime: number;

    beforeAll(async () => {
      client = makeClient(keypair, provider);
      ({ startTime, tokenAccount } = await setupSchedule(keypair));
    });

    it("produces a sendable transaction that claims tokens", async () => {
      setTime(startTime, DURATION_SECONDS);
      const tx = await client.buildClaimVestingTx();
      await provider.sendAndConfirm!(tx, []);
      expect(await getTokenBalance(tokenAccount)).toBe(TOTAL_TOKENS);
    });
  });

  // ── getSchedules ──────────────────────────────────────────────────────────

  describe("getSchedules", () => {
    const { keypair, provider } = newBeneficiary();
    let client: BeneficiaryClient;

    beforeAll(async () => {
      client = makeClient(keypair, provider);
      await setupSchedule(keypair);
    });

    it("returns the schedule for this beneficiary", async () => {
      const pda = findVestingSchedulePda(adminProvider.wallet.publicKey, keypair.publicKey, mint);
      const raw = svm.getAccount(pda)!;
      // LiteSVM doesn't implement getProgramAccounts; inject it with real bytes from svm.getAccount.
      // Direct assignment instead of jest.spyOn — spyOn requires the property to already exist.
      (client["program"].provider.connection as any).getProgramAccounts = jest.fn()
        .mockResolvedValueOnce([{ pubkey: pda, account: { ...raw, data: Buffer.from(raw.data) } }]);

      const schedules = await client.getSchedules();
      expect(schedules).toHaveLength(1);
      expect(schedules[0].amount.toNumber()).toBe(TOTAL_TOKENS);
      expect(schedules[0].beneficiary.toString()).toBe(keypair.publicKey.toString());
    });
  });

  // ── cleanup schedule ────────────────────────────────────────────────────────

  describe("cleanup schedule", () => {
    const { keypair, provider } = newBeneficiary();
    let client: BeneficiaryClient;
    let startTime: number;

    beforeAll(async () => {
      client = makeClient(keypair, provider);
      ({ startTime } = await setupSchedule(keypair));
    });

    it("fails to close while vault still has tokens", async () => {
      await expect(
        adminClient.cleanupVestingSchedule(keypair.publicKey, mint)
      ).rejects.toThrow(/VaultNotEmpty/);
    });

    it("closes after full claim", async () => {
      setTime(startTime, DURATION_SECONDS);
      await client.claimVesting();

      const schedule = await adminClient.fetchVestingSchedule(keypair.publicKey, mint);
      expect(schedule.amountClaimed.toNumber()).toBe(TOTAL_TOKENS);

      const vestingPda = findVestingSchedulePda(adminProvider.wallet.publicKey, keypair.publicKey, mint);
      const adminBalanceBefore = svm.getBalance(adminProvider.wallet.publicKey);

      await adminClient.cleanupVestingSchedule(keypair.publicKey, mint);

      expect(svm.getAccount(vestingPda)).toBeNull();
      expect(svm.getAccount(findVaultPda(vestingPda))).toBeNull();
      expect(svm.getBalance(adminProvider.wallet.publicKey)).toBeGreaterThan(adminBalanceBefore!);
    });
  });
});
