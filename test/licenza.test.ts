import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// RV-27: il codice è pubblicato con licenza MIT. Che il repository sia pubblico su GitHub si controlla fuori dai test.
function leggi(percorso: string): string {
  return readFileSync(new URL(percorso, import.meta.url), "utf8");
}

test("RV-27 LICENSE contiene la licenza MIT con il titolare SW2 Corporation", () => {
  const licenza = leggi("../LICENSE");
  assert.match(licenza, /^MIT License\r?\n/);
  assert.match(licenza, /^Copyright \(c\) \d{4} SW2 Corporation$/m);
  assert.match(licenza, /Permission is hereby granted, free of charge, to any person obtaining a copy/);
  assert.match(licenza, /THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND/);
});

test("RV-27 package.json dichiara la licenza MIT", () => {
  const pacchetto: { readonly license?: string } = JSON.parse(leggi("../package.json"));
  assert.equal(pacchetto.license, "MIT");
});
