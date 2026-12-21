'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/shared/components/atoms/Button';
import { Input } from '@/shared/components/atoms/Input';
import { mensajeDeError } from '@/shared/infrastructure/http/errores';
import { useLogin } from '../api/useLogin';
import { useSesionStore } from '../store/sesionStore';
import iconoAlerta from '@/shared/assets/icons/circle-alert.svg';
import iconoCargando from '@/shared/assets/icons/loader-circle.svg';
import { Icon } from '@/shared/components/atoms/Icon';

export function LoginForm() {
  const router = useRouter();
  const login = useLogin();
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    login.mutate(
      { user, password },
      // El admin no hace pedidos (la API lo impide): entra directo al historial de todas las farmacias.
      { onSuccess: () => router.replace(useSesionStore.getState().usuario?.rol === 'admin' ? '/pedidos/' : '/catalogo/') },
    );
  };

  return (
    <form onSubmit={enviar} className="space-y-5">
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Usuario</span>
        <Input
          className="h-12 text-[15px]"
          value={user}
          onChange={(e) => setUser(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoFocus
          required
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Contraseña</span>
        <Input
          className="h-12 text-[15px]"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </label>
      {login.isError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-error-soft px-3.5 py-3 text-sm text-error">
          <Icon src={iconoAlerta} className="mt-0.5" />
          {mensajeDeError(login.error)}
        </p>
      )}
      <Button type="submit" tamano="grande" className="mt-2 w-full" disabled={login.isPending}>
        {login.isPending && <Icon src={iconoCargando} className="animate-spin motion-reduce:animate-none" />}
        {login.isPending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  );
}
