import assert from "node:assert/strict";
import test from "node:test";
import { passwordStrength } from "../../src/pages/auth/passwordStrength.js";

test("an empty password has no strength rating", () => {
  assert.deepEqual(passwordStrength(""), { score: 0, label: "" });
});

for (const [description, value] of [
  ["eight characters, even with every character type", "Ab7!cD2x"],
  ["no capital letter", "long-lowercase-phrase92!"],
  ["no number", "Long-Uppercase-Phrase!"],
  ["no special character", "LongUppercasePhrase92"],
  ["spaces instead of a special character", "Long Uppercase Phrase92"],
  ["an accented lowercase letter instead of a special character", "A7éjklmno"],
]) {
  test(`Strong is unavailable with ${description}`, () => {
    assert.notEqual(passwordStrength(value).label, "Strong");
    assert.ok(passwordStrength(value).score < 4);
  });
}

for (const value of ["Ab7!cD2xy", "R7#NEBULA9", "É7#jklmno", "Copper!lake-92-cloud"]) {
  test(`a varied password meeting all four requirements is Strong: ${value}`, () => {
    assert.deepEqual(passwordStrength(value), { score: 4, label: "Strong" });
  });
}

for (const value of ["Ab7!cD2", "P@ssw0rd!123456", "Xy7!Xy7!Xy7!"]) {
  test(`short or predictable passwords remain Weak: ${value}`, () => {
    assert.deepEqual(passwordStrength(value), { score: 1, label: "Weak" });
  });
}
