import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  codeBlockHeight,
  countCodeLines,
  readCodeText,
} from "../src/board/code-text";

describe("code text", () => {
  it("preserves trailing blank lines", () => {
    const code = document.createElement("code");
    code.textContent = "one\n\ntwo\n";
    assert.equal(readCodeText(code), "one\n\ntwo\n");
  });

  it("turns block lines into newlines", () => {
    const code = document.createElement("code");
    code.innerHTML = "<div>one</div><div><br></div><div>two</div>";
    assert.equal(readCodeText(code), "one\n\ntwo");
  });

  it("counts an empty code block as one line", () => {
    assert.equal(countCodeLines(""), 1);
    assert.equal(countCodeLines("one\n"), 2);
    assert.equal(codeBlockHeight(1), 42);
  });
});
