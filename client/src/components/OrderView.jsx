import { For, Show } from 'solid-js';
import { A } from '@solidjs/router';
import { money, dateTime, statusLabel } from '../lib/format.js';
import StatusBadge from './StatusBadge.jsx';

const STEPS = ['pending_payment', 'paid', 'assigned', 'out_for_delivery', 'delivered', 'installed'];

/** Horizontal progress tracker for an order. */
export function OrderProgress(props) {
  const steps = () => (props.order.needs_installation ? STEPS : STEPS.slice(0, -1));
  const current = () => steps().indexOf(props.order.status);
  return (
    <Show
      when={props.order.status !== 'cancelled'}
      fallback={<div class="notice notice-error">This order was cancelled.</div>}
    >
      <ol class="progress">
        <For each={steps()}>
          {(s, i) => (
            <li classList={{ done: i() < current(), current: i() === current() }}>
              <span class="dot" />
              <span class="label">{statusLabel(s)}</span>
            </li>
          )}
        </For>
      </ol>
    </Show>
  );
}

export function OrderItems(props) {
  return (
    <table class="table">
      <thead>
        <tr><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Installation</th><th class="num">Line total</th></tr>
      </thead>
      <tbody>
        <For each={props.order.items}>
          {(it) => (
            <tr>
              <td>
                <Show when={it.slug} fallback={it.product_name}>
                  <A href={`/product/${it.slug}`}>{it.product_name}</A>
                </Show>
              </td>
              <td class="num">{it.quantity}</td>
              <td class="num">{money(it.unit_price)}</td>
              <td class="num">{it.install_requested ? money(it.installation_fee * it.quantity) : '—'}</td>
              <td class="num">{money((it.unit_price + it.installation_fee) * it.quantity)}</td>
            </tr>
          )}
        </For>
      </tbody>
      <tfoot>
        <tr><td colspan="4">Products</td><td class="num">{money(props.order.subtotal)}</td></tr>
        <Show when={props.order.installation_total > 0}>
          <tr><td colspan="4">Installation</td><td class="num">{money(props.order.installation_total)}</td></tr>
        </Show>
        <tr class="grand"><td colspan="4">Total</td><td class="num">{money(props.order.total)}</td></tr>
      </tfoot>
    </table>
  );
}

export function DeliveryAddress(props) {
  const o = () => props.order;
  return (
    <address class="address-card">
      <strong>{o().delivery_name}</strong><br />
      {o().delivery_address}<br />
      {o().delivery_city}, {o().delivery_state}<br />
      <Show when={o().delivery_landmark}>Landmark: {o().delivery_landmark}<br /></Show>
      Phone: <a href={`tel:${o().delivery_phone}`}>{o().delivery_phone}</a>
    </address>
  );
}

export function OrderTimeline(props) {
  return (
    <ul class="timeline">
      <For each={props.order.events}>
        {(e) => (
          <li>
            <div class="timeline-head">
              <StatusBadge status={e.status} />
              <time>{dateTime(e.created_at)}</time>
            </div>
            <Show when={e.note}><p>{e.note}</p></Show>
            <Show when={e.actor_name}><small>by {e.actor_name} ({e.actor_role})</small></Show>
          </li>
        )}
      </For>
    </ul>
  );
}
