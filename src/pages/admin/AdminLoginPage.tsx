import React, { useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ConstruirLogo, MascotWorker } from '../../components/BrandMark.tsx';

export function AdminLoginPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const testAccounts = import.meta.env.DEV ? [
    { role: 'Administrador', email: 'admin@depositoconstruir.com.br', pass: 'Admin@123' },
    { role: 'Gerente', email: 'gerente@depositoconstruir.com.br', pass: 'Gerente@123' },
    { role: 'Vendedor', email: 'vendedor@depositoconstruir.com.br', pass: 'Vendedor@123' },
    { role: 'Caixa (PDV)', email: 'caixa@depositoconstruir.com.br', pass: 'Caixa@123' },
    { role: 'Estoquista', email: 'estoquista@depositoconstruir.com.br', pass: 'Estoque@123' },
  ] : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      const u = await login(email, password);
      if (u.role === 'cliente') {
        setErr('Esta conta é de cliente. Acesse a Área do Cliente na loja.');
        return;
      }
      onNavigate('/admin');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'E-mail ou senha inválidos.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--cor-grafite)] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-[var(--cor-branco)] text-[var(--cor-texto)] rounded-[8px] overflow-hidden shadow-2xl border border-white/10">
        <div className="md:col-span-5 bg-[var(--cor-grafite-escuro)] text-[var(--cor-branco)] p-6 sm:p-8 flex flex-col items-center justify-between text-center gap-6 border-b md:border-b-0 md:border-r border-white/10">
          <div className="w-full flex flex-col items-center gap-6 my-auto">
            <div className="w-full pb-5 border-b border-white/10 flex justify-center">
              <ConstruirLogo centered />
            </div>

            <div className="p-3 rounded-[16px] bg-[var(--cor-grafite)]/70 border border-white/10 shadow-inner flex items-center justify-center">
              <MascotWorker size={144} />
            </div>

            <div className="space-y-2 max-w-[280px] mx-auto">
              <h1 className="font-display text-2xl sm:text-[26px] uppercase tracking-wide text-[var(--cor-amarelo)] leading-tight [text-wrap:balance]">
                PAINEL ERP & PDV INTEGRADO
              </h1>
              <p className="text-xs text-[#D0D5D9] leading-relaxed [text-wrap:pretty]">
                Controle completo de estoque em tempo real, vendas de balcão (PDV), pedidos da loja virtual, entregas e financeiro.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="w-full sm:w-auto h-10 px-4 rounded-[8px] border border-white/15 bg-white/5 hover:bg-white/10 hover:border-[var(--cor-primaria)] inline-flex items-center justify-center gap-2 text-xs font-medium text-[#D0D5D9] hover:text-[var(--cor-branco)] transicao-padrao cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar para a Loja Virtual
          </button>
        </div>

        <div className="md:col-span-7 bg-[var(--cor-branco)] text-[var(--cor-texto)] p-6 sm:p-8 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--cor-primaria)] mb-1">
            <Lock className="w-4 h-4" /> Acesso Restrito
          </div>
          <a href="/local/" className="mb-4 text-sm font-semibold underline">Usar loja e PDV neste navegador</a>
          <h2 className="text-xl font-bold text-[var(--cor-texto)] mb-5">Entrar no Painel Administrativo</h2>

          {err && (
            <div className="mb-4 p-3 rounded-[6px] bg-[var(--cor-erro)]/10 text-xs text-[var(--cor-erro)] font-medium">
              {err}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--cor-texto)] mb-1">E-mail corporativo</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@depositoconstruir.com.br"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-branco)] text-[var(--cor-texto)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--cor-texto)] mb-1">Senha</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] bg-[var(--cor-branco)] text-[var(--cor-texto)] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold text-sm cursor-pointer transicao-padrao"
            >
              {loading ? 'Autenticando...' : 'Entrar no Sistema'}
            </button>
          </form>

          {testAccounts.length>0 && <div className="mt-6 pt-5 border-t border-[var(--cor-borda)]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cor-texto-suave)] mb-2.5">
              <ShieldCheck className="w-4 h-4 text-[var(--cor-sucesso)]" />
              Perfis de Teste (clique para preencher):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {testAccounts.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    setErr('');
                  }}
                  className="px-2.5 py-2 rounded-[6px] bg-[var(--cor-fundo)] border border-[var(--cor-borda)] hover:border-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-suave)] text-left transicao-padrao cursor-pointer"
                >
                  <div className="text-[11px] font-bold text-[var(--cor-texto)]">{acc.role}</div>
                  <div className="text-[10px] text-[var(--cor-texto-suave)] truncate">{acc.email.split('@')[0]}</div>
                </button>
              ))}
            </div>
          </div>}
        </div>
      </div>
    </div>
  );
}
