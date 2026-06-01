import * as anchor from "@anchor-lang/core";
import { LiteSVMProvider, fromWorkspace } from "anchor-litesvm";
import { PublicKey } from "@solana/web3.js";
import { createProgram, findCounterPda } from "../sdk/src";

describe("counter", () => {
  const client = fromWorkspace(".");
  const provider = new LiteSVMProvider(client);
  anchor.setProvider(provider as any);

  const program = createProgram();
  let counterPda: PublicKey;

  beforeAll(() => {
    counterPda = findCounterPda(provider.wallet.publicKey);
  });

  beforeEach(() => {
    client.expireBlockhash();
  });

  it("initializes the counter at zero", async () => {
    await program.methods
      .initialize()
      .accounts({ authority: provider.wallet.publicKey })
      .rpc();

    const account = await program.account.counter.fetch(counterPda);
    expect(account.count.toNumber()).toBe(0);
  });

  it("increments to one", async () => {
    await program.methods
      .increment()
      .accounts({ authority: provider.wallet.publicKey })
      .rpc();

    const account = await program.account.counter.fetch(counterPda);
    expect(account.count.toNumber()).toBe(1);
  });

  it("increments to two", async () => {
    await program.methods
      .increment()
      .accounts({ authority: provider.wallet.publicKey })
      .rpc();

    const account = await program.account.counter.fetch(counterPda);
    expect(account.count.toNumber()).toBe(2);
  });
});
