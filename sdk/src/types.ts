export type Token = {
  "address": "63ReeXh1ds4RJvMjCTthcpCtdPAPciDPsegnYcY7GpGR";
  "metadata": {
    "name": "token";
    "version": "0.1.0";
    "spec": "0.1.0";
    "description": "Solana counter program";
  };
  "instructions": [
    {
      "name": "increment";
      "discriminator": [11, 18, 104, 9, 104, 174, 59, 33];
      "accounts": [
        { "name": "counter"; "writable": true; "pda": { "seeds": [{ "kind": "const"; "value": [99, 111, 117, 110, 116, 101, 114] }, { "kind": "account"; "path": "authority" }] } },
        { "name": "authority"; "signer": true }
      ];
      "args": [];
    },
    {
      "name": "initialize";
      "discriminator": [175, 175, 109, 31, 13, 152, 155, 237];
      "accounts": [
        { "name": "counter"; "writable": true; "pda": { "seeds": [{ "kind": "const"; "value": [99, 111, 117, 110, 116, 101, 114] }, { "kind": "account"; "path": "authority" }] } },
        { "name": "authority"; "writable": true; "signer": true },
        { "name": "systemProgram"; "address": "11111111111111111111111111111111" }
      ];
      "args": [];
    }
  ];
  "accounts": [
    { "name": "counter"; "discriminator": [255, 176, 4, 245, 188, 253, 124, 25] }
  ];
  "errors": [
    { "code": 6000; "name": "overflow"; "msg": "Counter overflow" }
  ];
  "types": [
    {
      "name": "counter";
      "type": { "kind": "struct"; "fields": [{ "name": "count"; "type": "u64" }] };
    }
  ];
};
