// Teaching demo with the small keys used in the paper. Not secure.
(function () {
  const root = document.querySelector("[data-rsa]");
  if (!root) return;
  const N = 3233, PUBLIC = 17, PRIVATE = 2753;
  const form = root.querySelector(".rsa-form");
  const input = root.querySelector("input");
  const status = root.querySelector(".rsa-status");
  const rows = ["text", "ascii", "cipher", "plain"].map((c) => root.querySelector("tr." + c));

  function modPow(base, exp, mod) {
    let result = 1;
    base %= mod;
    while (exp > 0) {
      if (exp & 1) result = (result * base) % mod;
      base = (base * base) % mod;
      exp >>= 1;
    }
    return result;
  }

  function render() {
    const chars = [...input.value];
    const bad = [...new Set(chars.filter((c) => c.codePointAt(0) > 127))];
    if (bad.length) {
      status.textContent = `${bad.join(" ")} ${bad.length > 1 ? "are" : "is"} not in ASCII, so this example cannot encode ${bad.length > 1 ? "them" : "it"}. Try plain English letters, numbers, or symbols.`;
      input.setAttribute("aria-invalid", "true");
      return;
    }
    input.removeAttribute("aria-invalid");
    const codes = chars.map((c) => c.codePointAt(0));
    const cipher = codes.map((c) => modPow(c, PUBLIC, N));
    const plain = cipher.map((c) => String.fromCharCode(modPow(c, PRIVATE, N)));
    [chars, codes, cipher, plain].forEach((values, i) => {
      rows[i].querySelectorAll("td").forEach((td) => td.remove());
      values.forEach((v) => {
        const td = document.createElement("td");
        td.textContent = v === " " ? "␣" : v;
        rows[i].appendChild(td);
      });
    });
    status.textContent = chars.length
      ? `Sent: ${cipher.join(" ")}. The private key turns it back into “${plain.join("")}”.`
      : "Type something to encrypt it.";
  }

  form.hidden = false;
  form.addEventListener("submit", (e) => e.preventDefault());
  input.addEventListener("input", render);
  render();
})();
