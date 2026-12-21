import iconoOk from '@/shared/assets/icons/circle-check.svg';
import iconoError from '@/shared/assets/icons/circle-x.svg';
import iconoInfo from '@/shared/assets/icons/info.svg';
import iconoAviso from '@/shared/assets/icons/triangle-alert.svg';
import { Icon } from '@/shared/components/atoms/Icon';
import { cn, euros } from '@/shared/lib/utils';
import type { PedidoRespuesta } from '../infrastructure/pedidosRepositoryHttp';

/** Cifras del pedido: lo pedido, lo servido y lo que falta. */
export function resumenPedido(pedido: PedidoRespuesta) {
  let pedidas = 0;
  let servidas = 0;
  let importe = 0;
  for (const l of pedido.lineas) {
    const s = l.cantidad - (l.cantidadFalta ?? 0);
    pedidas += l.cantidad;
    servidas += s;
    importe += s * (l.precio ?? 0);
  }
  const lineasConFalta = pedido.lineas.filter((l) => (l.cantidadFalta ?? 0) > 0).length;
  return { pedidas, servidas, importe, lineasConFalta };
}

/** Resultado de un pedido recién enviado: qué se sirve y qué falta (con la incidencia FEDICOM). */
export function ResultadoPedido({ pedido, recienEnviado = false }: { pedido: PedidoRespuesta; recienEnviado?: boolean }) {
  const { servidas, importe, lineasConFalta } = resumenPedido(pedido);
  const codigos = new Set(pedido.incidencias?.map((i) => i.codigo));

  const nada = servidas === 0;
  const icono = nada ? iconoError : lineasConFalta ? iconoAviso : iconoOk;
  const titulo = nada ? 'No se ha podido servir nada' : lineasConFalta ? 'Pedido enviado con faltas' : 'Pedido enviado';

  return (
    <div className="space-y-3">
      {recienEnviado && (
        <div className={cn('flex items-start gap-3 rounded-lg px-3 py-3', nada ? 'bg-error-soft' : lineasConFalta ? 'bg-aviso-soft' : 'bg-ok-soft')}>
          <Icon src={icono} className={cn('size-6', nada ? 'text-error' : lineasConFalta ? 'text-aviso' : 'text-ok')} />
          <div>
            <p role="status" className="font-bold text-ink">
              {titulo}
            </p>
            <p className="cifras text-xs text-ink-2">
              {pedido.numeroPedido} · {pedido.fechaPedido}
            </p>
          </div>
        </div>
      )}

      {codigos.has('PED-ERR-008') && (
        <Aviso tono="ambar">Este pedido ya se había recibido antes. Se muestra el pedido original; no se ha enviado otra vez.</Aviso>
      )}
      {codigos.has('PED-WARN-001') && (
        <Aviso tono="gris">Pedido recibido. Falta confirmar que ha llegado al almacén: lo verás en el historial en unos minutos.</Aviso>
      )}

      <LineasPedido pedido={pedido} />

      <p className="flex items-baseline justify-between border-t border-hairline pt-2.5 text-[13px]">
        <span className="text-muted">
          Importe servido{lineasConFalta > 0 && ` · ${lineasConFalta} ${lineasConFalta === 1 ? 'línea' : 'líneas'} con faltas`}
        </span>
        <span className="cifras text-base font-semibold text-ink">{euros(importe)}</span>
      </p>
    </div>
  );
}

function Aviso({ tono, children }: { tono: 'ambar' | 'gris'; children: string }) {
  return (
    <p className={cn('flex items-start gap-2 rounded-lg px-3 py-2 text-[13px]', tono === 'ambar' ? 'bg-aviso-soft text-aviso' : 'bg-surface-sunken text-ink-2')}>
      <Icon src={iconoInfo} className="mt-0.5" />
      {children}
    </p>
  );
}

/** Líneas del pedido como tabla compacta: servidas / pedidas y, si falta algo, el motivo. */
export function LineasPedido({ pedido }: { pedido: PedidoRespuesta }) {
  return (
    <table className="w-full border-collapse text-[13px]">
      <caption className="sr-only">Líneas del pedido {pedido.numeroPedido}</caption>
      <thead className="text-left text-xs text-muted">
        <tr className="border-b border-hairline">
          <th scope="col" className="py-1.5 pr-3 font-semibold">
            Artículo
          </th>
          <th scope="col" className="w-24 py-1.5 text-right font-semibold">
            Servidas
          </th>
        </tr>
      </thead>
      <tbody>
        {pedido.lineas.map((l) => {
          const servidas = l.cantidad - (l.cantidadFalta ?? 0);
          const falta = servidas < l.cantidad;
          return (
            <tr key={`${l.orden}-${l.codigoArticulo}`} className="border-b border-hairline last:border-0">
              <td className="py-2 pr-3 align-top">
                <p className="font-semibold leading-snug text-ink">{l.descripcionArticulo ?? l.codigoArticulo}</p>
                <p className="font-mono text-xs text-muted">{l.codigoArticulo}</p>
                {!!l.incidencias?.length && (
                  <p className="mt-0.5 text-xs font-semibold text-aviso">{l.incidencias.map((i) => i.descripcion.trim()).join(' · ')}</p>
                )}
              </td>
              <td className="py-2 text-right align-top">
                <span className={cn('cifras font-semibold', falta ? 'text-aviso' : 'text-ink')}>{servidas}</span>
                <span className="cifras text-muted"> / {l.cantidad}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
