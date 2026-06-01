import type { BN } from "@anchor-lang/core";

export type { Token } from "./token";

export type TxnSignature = {
  signature: string;
};

export type Count = {
  count: BN;
};
