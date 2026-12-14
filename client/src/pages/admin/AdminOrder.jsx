import { createResource, createSignal, For, Show } from 'solid-js';
import { A, useParams } from '@solidjs/router';
import { api } from '../../lib/api.js';
import { dateTime, money } from '../../lib/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { OrderProgress, OrderItems, DeliveryAddress, OrderTimeline } from '../../components/OrderView.jsx';

export default function AdminOrder() {
  const params = useParams();
  const [order, { mutate }] = createResource(() => params.id, (id) => api(`/admin/orders/${id}`).then((d) => d.order));
  const [installers] = createResource(() => api('/admin/installers').then((d) => d.installers.filter((i) => i.is_active)));
  const [installerId, setInstallerId] = createSignal('');
  const [note, setNote] = createSignal('');
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  const run = async (path, body) => {
    setBusy(true);
    setError('');
    try {
      const { order: updated } = await api(`/admin/orders/${params.id}/${path}`, { method: 'POST', body });
      mutate(updated);
      setNote('');
      setInstallerId('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const assign = (e) => {
    e.preventDefault();
    run('assign', { installer_id: Number(installerId()), note: note() || undefined });
  };
  const setStatus = (status) => {
    if (status === 'cancelled' && !confirm('Cancel this order? Stock will be returned. If it was paid, you must refund the customer.')) return;
    run('status', { status, note: note() || undefined });
  };

  return (
    <Show when={order()} fallback={<p class="muted">{order.error ? order.error.message : 'Loading…'}</p>}>
      {(o) => (
        <div class="order-detail">
          <A href="/admin">← All orders</A>
          <div class="page-head">
            <div>
              <h1>Order #{o().id}</h1>
              <p class="muted">Placed {dateTime(o().created_at)}{o().paid_at ? ` · Paid ${dateTime(o().paid_at)}` : ''}</p>
            </div>
            <StatusBadge status={o().status} />
          </div>
          <OrderProgress order={o()} />

          <Show when={!['installed', 'cancelled'].includes(o().status) && !(o().status === 'delivered' && !o().needs_installation)}>
            <section class="card actions-card">
              <h2>Next step</h2>
              <Show when={o().status === 'pending_payment'}>
                <p class="muted">Waiting for the customer to pay. Nothing to do yet.</p>
              </Show>

              <Show when={['paid', 'assigned'].includes(o().status)}>
                <form onSubmit={assign} class="assign-form">
                  <label>
                    {o().status === 'paid' ? 'Assign an installer to deliver' : 'Reassign installer'}
                    {o().needs_installation ? ' and install' : ''}
                    <select value={installerId()} onChange={(e) => setInstallerId(e.currentTarget.value)} required>
                      <option value="">Choose installer…</option>
                      <For each={installers()}>
                        {(i) => (
                          <option value={i.id} disabled={i.id === o().installer_id}>
                            {i.full_name}{i.service_area ? ` — ${i.service_area}` : ''} ({i.open_jobs} open jobs)
                          </option>
                        )}
                      </For>
                    </select>
                  </label>
                  <button class="btn" disabled={busy() || !installerId()}>
                    {o().status === 'paid' ? 'Assign' : 'Reassign'}
                  </button>
                </form>
                <Show when={installers() && !installers().length}>
                  <div class="notice">No active installers. <A href="/admin/installers">Add one</A>.</div>
                </Show>
              </Show>

              <label class="note-field">
                Note (optional, shown in the order history)
                <input value={note()} onInput={(e) => setNote(e.currentTarget.value)} maxlength="500" />
              </label>

              <div class="actions">
                <Show when={o().status === 'assigned'}>
                  <button class="btn btn-ghost" disabled={busy()} onClick={() => setStatus('out_for_delivery')}>Mark out for delivery</button>
                </Show>
                <Show when={o().status === 'out_for_delivery'}>
                  <button class="btn" disabled={busy()} onClick={() => setStatus('delivered')}>Mark delivered</button>
                </Show>
                <Show when={o().status === 'delivered' && o().needs_installation}>
                  <button class="btn" disabled={busy()} onClick={() => setStatus('installed')}>Mark installed</button>
                </Show>
                <Show when={['pending_payment', 'paid', 'assigned'].includes(o().status)}>
                  <button class="btn btn-danger" disabled={busy()} onClick={() => setStatus('cancelled')}>Cancel order</button>
                </Show>
              </div>
              <Show when={error()}><div class="notice notice-error">{error()}</div></Show>
            </section>
          </Show>

          <div class="two-col">
            <section class="card">
              <h2>Customer & delivery</h2>
              <p>{o().customer_name} · {o().customer_email}</p>
              <DeliveryAddress order={o()} />
              <Show when={o().installer_name}>
                <h3>Installer</h3>
                <p>{o().installer_name} · <a href={`tel:${o().installer_phone}`}>{o().installer_phone}</a></p>
              </Show>
              <h3>Payments</h3>
              <Show when={o().payments.length} fallback={<p class="muted">No payment attempts yet.</p>}>
                <ul class="plain">
                  <For each={o().payments}>
                    {(p) => <li><code>{p.reference}</code> · {p.provider} · {money(p.amount)} · <strong>{p.status}</strong></li>}
                  </For>
                </ul>
              </Show>
            </section>
            <section class="card"><h2>History</h2><OrderTimeline order={o()} /></section>
          </div>
          <section class="card"><h2>Items</h2><OrderItems order={o()} /></section>
        </div>
      )}
    </Show>
  );
}
