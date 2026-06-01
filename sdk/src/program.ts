import * as anchor from "@anchor-lang/core";
import IDL from "./idl.json";
import type { Token } from "./types";

export function createProgram(): anchor.Program<Token> {
  return new anchor.Program<Token>(IDL as unknown as Token);
}
