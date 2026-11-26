'use client';

import { AlertCircle, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/shared/components/atoms/Button';
import { Input } from '@/shared/components/atoms/Input';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { useLogin } from '../api/useLogin';

export function LoginForm() {
  const router = useRouter();
  const login = useLogin();
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    login.mutate({ user, password }, { onSuccess: () => router.replace('/catalogo/') });
  };

  return (
    <form onSubmit={enviar} className="space-y-5">
      <label className="block space-y-1.5 text-sm">
        <span className="font-medium text-slate-700">Usuario</span>
        <Input
          className="min-h-11"
          value={user}
          onChange={(e) => setUser(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoFocus
          required
        />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className="font-medium text-slate-700">Contraseña</span>
        <Input
          className="min-h-11"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </label>
      {login.isError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {mensajeDeError(login.error)}
        </p>
      )}
      <Button type="submit" tamano="grande" className="w-full" disabled={login.isPending}>
        {login.isPending && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {login.isPending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  );
}
