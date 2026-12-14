import { createResource, For, Show } from 'solid-js';
import { A, useSearchParams } from '@solidjs/router';
import { api } from '../../lib/api.js';
import { money, dateTime, STATUS_LABELS } from '../../lib/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';

export default function Dashboard() {
  const [params, setParams] = useSearchParams();
  const [stats] = createResource(() => api('/admin/stats'));
  const [orders] = createResource(() => params.status || '',
    (status) => api(`/admin/orders${status ? `?status=${status}` : ''}`).then((d) => d.orders));

  const count = (s) => stats()?.by_status[s] || 0;

  return (
    <div>
      <h1>Orders</h1>
      <Show when={stats()}>
        <div class="stats">
          <div class="stat card attention"><span>Paid, need an installer</span><strong>{count('paid')}</strong></div>
          <div class="stat card"><span>In progress</span><strong>{count('assigned') + count('out_for_delivery')}</strong></div>
          <div class="stat card"><span>Completed</span><strong>{count('delivered') + count('installed')}</strong></div>
          <div class="stat card"><span>Revenue (paid orders)</span><strong>{money(stats().revenue)}</strong></div>
        </div>
        <Show when={stats().low_stock.length}>
          <div class="notice">
            <strong>Low stock:</strong>{' '}
            {stats().low_stock.map((p) => `${p.name} (${p.stock})`).join(', ')} · <A href="/admin/products">Manage products</A>
          </div>
        </Show>
      </Show>

      <div class="tabs">
        <button classList={{ active: !params.status }} onClick={() => setParams({ status: undefined })}>All</button>
        <For each={Object.entries(STATUS_LABELS)}>
          {([key, label]) => (
            <button classList={{ active: params.status === key }} onClick={() => setParams({ status: key })}>
              {label} <Show when={count(key)}><span class="pill">{count(key)}</span></Show>
            </button>
          )}
        </For>
      </div>

      <Show when={orders()} fallback={<p class="muted">Loading…</p>}>
        <Show when={orders().length} fallback={<div class="empty"><p>No orders here.</p></div>}>
          <table class="table card">
            <thead>
              <tr><th>Order</th><th>Customer</th><th>Location</th><th>Placed</th><th>Status</th><th>Installer</th><th class="num">Total</th></tr>
            </thead>
            <tbody>
              <For each={orders()}>
                {(o) => (
                  <tr>
                    <td><A href={`/admin/orders/${o.id}`}>#{o.id}</A>{o.needs_installation ? ' 🔧' : ''}</td>
                    <td>{o.customer_name}</td>
                    <td>{o.delivery_city}, {o.delivery_state}</td>
                    <td>{dateTime(o.created_at)}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td>{o.installer_name || (o.status === 'paid' ? <A href={`/admin/orders/${o.id}`} class="btn btn-sm">Assign</A> : '—')}</td>
                    <td class="num">{money(o.total)}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <small class="muted">🔧 = installation requested</small>
        </Show>
      </Show>
    </div>
  );
}
