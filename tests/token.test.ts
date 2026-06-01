import * as anchor from "@anchor-lang/core";
import { LiteSVMProvider, fromWorkspace } from "anchor-litesvm";
import { TokenClient } from "../sdk/src";

describe("counter", () => {
  const client = fromWorkspace(".");
  const provider = new LiteSVMProvider(client);
  anchor.setProvider(provider as any);

  let tokenClient: TokenClient;

  beforeAll(() => {
    tokenClient = new TokenClient(provider.wallet.publicKey);
  });

  beforeEach(() => {
    client.expireBlockhash();
  });

  it("initializes the counter at zero", async () => {
    await tokenClient.initialize();
    const { count } = await tokenClient.fetchCounter();
    expect(count.toNumber()).toBe(0);
  });

  it("increments to one", async () => {
    await tokenClient.increment();
    const { count } = await tokenClient.fetchCounter();
    expect(count.toNumber()).toBe(1);
  });

  it("increments to two", async () => {
    await tokenClient.increment();
    const { count } = await tokenClient.fetchCounter();
    expect(count.toNumber()).toBe(2);
  });
});
