import { createResource, For, Show } from 'solid-js';
import { A, useParams, useSearchParams } from '@solidjs/router';
import { api } from '../lib/api.js';
import { money, dateTime } from '../lib/format.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { OrderProgress, OrderItems, DeliveryAddress, OrderTimeline } from '../components/OrderView.jsx';

export default function Orders() {
  const [orders] = createResource(() => api('/orders').then((d) => d.orders));
  return (
    <div>
      <h1>My orders</h1>
      <Show when={orders()} fallback={<p class="muted">Loading…</p>}>
        <Show when={orders().length} fallback={<div class="empty"><p>You haven't placed any orders yet.</p><A href="/" class="btn">Start shopping</A></div>}>
          <table class="table card">
            <thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Status</th><th class="num">Total</th></tr></thead>
            <tbody>
              <For each={orders()}>
                {(o) => (
                  <tr>
                    <td><A href={`/orders/${o.id}`}>#{o.id}</A></td>
                    <td>{dateTime(o.created_at)}</td>
                    <td>{o.item_count}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td class="num">{money(o.total)}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </Show>
    </div>
  );
}

export function OrderDetail() {
  const params = useParams();
  const [search] = useSearchParams();
  const [order] = createResource(() => params.id, (id) => api(`/orders/${id}`).then((d) => d.order));

  return (
    <Show when={!order.error} fallback={<div class="empty"><h2>Order not found</h2></div>}>
      <Show when={order()} fallback={<p class="muted">Loading…</p>}>
        {(o) => (
          <div class="order-detail">
            <div class="page-head">
              <div>
                <h1>Order #{o().id}</h1>
                <p class="muted">Placed {dateTime(o().created_at)}</p>
              </div>
              <StatusBadge status={o().status} />
            </div>
            <Show when={search.paid && o().status !== 'pending_payment'}>
              <div class="notice notice-success">
                <strong>Payment received. Thank you!</strong> We'll assign an installer to deliver
                {o().needs_installation ? ' and install' : ''} your order, and you can follow its progress here.
              </div>
            </Show>
            <OrderProgress order={o()} />
            <Show when={o().status === 'pending_payment'}>
              <div class="notice">This order is awaiting payment. <A href={`/pay/${o().id}`} class="btn btn-sm">Pay now</A></div>
            </Show>
            <div class="two-col">
              <section class="card">
                <h2>Delivery</h2>
                <DeliveryAddress order={o()} />
                <Show when={o().installer_name}>
                  <h3>Your installer</h3>
                  <p>{o().installer_name} · <a href={`tel:${o().installer_phone}`}>{o().installer_phone}</a></p>
                </Show>
              </section>
              <section class="card">
                <h2>History</h2>
                <OrderTimeline order={o()} />
              </section>
            </div>
            <section class="card"><h2>Items</h2><OrderItems order={o()} /></section>
          </div>
        )}
      </Show>
    </Show>
  );
}
