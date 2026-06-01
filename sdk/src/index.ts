import * as anchor from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import IDL from "./idl.json";
import type { Token, TxnSignature, Count } from "./types";

export type { Token, TxnSignature as TransactionSignature, Count } from "./types";

export const PROGRAM_ID = new PublicKey(IDL.address);

export class TokenClient {
  private readonly program: anchor.Program<Token>;
  private readonly authority: PublicKey;
  readonly counterPda: PublicKey;

  constructor(authority: PublicKey) {
    this.authority = authority;
    this.program = new anchor.Program<Token>(IDL as unknown as Token);
    [this.counterPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("counter"), authority.toBuffer()],
      PROGRAM_ID
    );
  }

  async initialize(): Promise<TxnSignature> {
    return { signature: await this.program.methods.initialize().accounts({ authority: this.authority }).rpc() };
  }

  async increment(): Promise<TxnSignature> {
    return { signature: await this.program.methods.increment().accounts({ authority: this.authority }).rpc() };
  }

  async fetchCounter(): Promise<Count> {
    return this.program.account.counter.fetch(this.counterPda);
  }
}
