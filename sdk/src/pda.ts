import { PublicKey } from "@solana/web3.js";

export const PROGRAM_ID = new PublicKey("63ReeXh1ds4RJvMjCTthcpCtdPAPciDPsegnYcY7GpGR");

export function findVestingSchedulePda(admin: PublicKey, beneficiary: PublicKey, mint: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("vesting"), admin.toBuffer(), beneficiary.toBuffer(), mint.toBuffer()],
    PROGRAM_ID
  );
  return pda;
}

export function findVaultPda(vestingSchedule: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), vestingSchedule.toBuffer()],
    PROGRAM_ID
  );
  return pda;
}
