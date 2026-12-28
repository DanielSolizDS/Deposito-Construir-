import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ConstruirLogo } from '../../components/BrandMark.tsx';

/** Entrada própria do caixa: sem menu nem links da loja. */
export function PdvLogin() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const u = await login(email, password);
      if (u.role === 'cliente') setError('Esta conta não tem acesso ao caixa.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'E-mail ou senha inválidos.');
    } finally {
      setLoading(false);
    }
  };

  const field = 'w-full h-12 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] text-base';
  return (
    <main className="min-h-screen bg-[var(--cor-grafite)] flex flex-col items-center justify-center gap-6 p-4">
      <div className="text-white"><ConstruirLogo centered /></div>
      <form onSubmit={submit} className="w-full max-w-sm bg-white text-[var(--cor-texto)] rounded-[12px] p-6 space-y-4">
        <h1 className="text-xl font-bold">Frente de Caixa</h1>
        {error && <p role="alert" className="text-sm font-medium text-[var(--cor-erro)]">{error}</p>}
        <label className="block text-xs font-semibold">E-mail
          <input type="email" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        </label>
        <label className="block text-xs font-semibold">Senha
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
        </label>
        <button type="submit" disabled={loading} className="w-full h-12 rounded-[8px] bg-[var(--cor-primaria)] text-[#1c2024] font-bold disabled:opacity-50 cursor-pointer">
          {loading ? 'Entrando...' : 'Entrar no caixa'}
        </button>
      </form>
    </main>
  );
}
