import { describe, it, expect } from "vitest";
import { translateAuthError } from "./authErrors";

describe("translateAuthError", () => {
  it("traduz a senha recusada por aparecer em vazamentos", () => {
    const msg = translateAuthError("Password is known to be weak and easy to guess, please choose a different one.");
    expect(msg).toMatch(/^Esta senha é muito comum/);
    expect(msg).not.toMatch(/Password/);
  });
  it("traduz e-mail já cadastrado", () => {
    expect(translateAuthError("A user with this email address has already been registered")).toBe("Este e-mail já está cadastrado.");
  });
  it("mantém mensagens desconhecidas", () => {
    expect(translateAuthError("Algo diferente")).toBe("Algo diferente");
  });
});
