import React, { useState } from "react";
import { FileClock, Lock, Mail, AlertCircle, Sparkles } from "lucide-react";

interface LoginProps {
  onLoginSuccess: (token: string, user: any) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Credenciais inválidas. Verifique seu e-mail e senha.");
      }

      // Store in parent
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setError(err.message || "Erro de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans antialiased text-slate-800" id="login-view">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Logo Icon container */}
        <div className="mx-auto h-12 w-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center shadow-md">
          <FileClock className="w-6 h-6 text-indigo-400" />
        </div>
        
        {/* Title branding */}
        <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-slate-900 uppercase">
          tipmp ponto eletrônico
        </h2>
        
        <p className="mt-1 text-xs font-semibold text-slate-400 font-mono uppercase tracking-widest">
          SISTEMA DE AUDITORIA TRABALHISTA
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 border border-slate-100 shadow-xl rounded-2xl sm:px-10">
          <form className="space-y-6" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3.5 bg-rose-50 border-l-2 border-rose-500 rounded-lg text-rose-700 text-xs font-semibold flex items-center gap-2 animate-shake">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Endereço de E-mail
              </label>
              <div className="mt-1.5 relative rounded-md shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Mail className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all font-mono"
                  placeholder="admin@tipmp.com.br"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Senha de Acesso
              </label>
              <div className="mt-1.5 relative rounded-md shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Lock className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all font-mono"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-xl shadow-xs text-xs font-extrabold uppercase text-white bg-slate-900 hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-slate-900 transition-all cursor-pointer disabled:opacity-50"
                id="btn-login-submit"
              >
                {loading ? "Autenticando..." : "Entrar no Sistema"}
              </button>
            </div>
          </form>

          {/* Seed account helper info card */}
          <div className="mt-6 p-3.5 bg-slate-50 rounded-xl border border-slate-100/50 text-[10px] text-slate-400 leading-relaxed font-medium">
            <span className="font-extrabold text-slate-500 flex items-center gap-1 mb-1">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              CONTA DE ACESSO INICIAL (PRODUÇÃO / TESTE)
            </span>
            As credenciais administrativas são pré-configuradas no banco de dados e obtidas do arquivo <strong className="font-mono text-slate-500">.env</strong>. Use <strong className="font-mono text-slate-600 bg-slate-200/50 px-1 py-0.5 rounded">admin@tipmp.com.br</strong> e <strong className="font-mono text-slate-600 bg-slate-200/50 px-1 py-0.5 rounded">admin123</strong> se o ambiente for default.
          </div>
        </div>
      </div>
    </div>
  );
}
