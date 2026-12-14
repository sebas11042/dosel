import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { App } from "./App";
import { DoselBrand } from "./components/DoselBrand";
import { amplifyRepository } from "./services/amplifyRepository";
import type { Member, SharedState } from "./services/amplifyRepository";

export function AmplifyAccess() {
  const [session, setSession] = useState<{ member: Member; initial: SharedState } | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const member = await amplifyRepository.member();
        if (!member) return;
        const initial = await amplifyRepository.load(member);
        if (active) setSession({ member, initial });
      } catch (failure) {
        if (active) setError(message(failure));
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await amplifyRepository.signIn(String(data.get("email")).trim(), String(data.get("password")));
      form.reset();
      const member = await amplifyRepository.member();
      if (!member) throw new Error("No se pudo confirmar el inicio de sesión.");
      setSession({ member, initial: await amplifyRepository.load(member) });
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await amplifyRepository.signOut();
    setError("");
    setSession(null);
  }

  if (session) return <App connected={{ ...session, logout }} />;

  return (
    <main className="access">
      <form className="access-card" onSubmit={login} aria-labelledby="amplify-access">
        <DoselBrand tone="light" />
        <h1 id="amplify-access">Entra a DOSEL</h1>
        <p>Proyecto compartido · Osa</p>
        <p><label>Correo<br /><input required type="email" name="email" autoComplete="username" /></label></p>
        <p><label>Contraseña<br /><input required type="password" name="password" autoComplete="current-password" /></label></p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Conectando…" : "Entrar"}</button>
        <p><a href="?demo">Explorar el escenario de demostración</a></p>
      </form>
    </main>
  );
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo conectar con Amplify.";
}
