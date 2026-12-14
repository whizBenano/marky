import { createResource, createSignal, Show } from 'solid-js';
import { A, Navigate, useNavigate, useParams } from '@solidjs/router';
import { api } from '../lib/api.js';
import { money } from '../lib/format.js';
import { OrderItems, DeliveryAddress } from '../components/OrderView.jsx';

export default function Pay() {
  const params = useParams();
  const navigate = useNavigate();
  const [order, { refetch }] = createResource(() => params.id, (id) => api(`/orders/${id}`).then((d) => d.order));
  const [payConfig] = createResource(() => api('/payments/config'));
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');

  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      const init = await api(`/payments/orders/${params.id}/initialize`, { method: 'POST' });
      if (init.mode === 'paystack') {
        window.location.href = init.authorization_url; // returns to /payment/callback
        return;
      }
      await api('/payments/mock/complete', { method: 'POST', body: { reference: init.reference } });
      navigate(`/orders/${params.id}?paid=1`, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!confirm('Cancel this order? Reserved items will be released.')) return;
    try {
      await api(`/orders/${params.id}/cancel`, { method: 'POST' });
      refetch();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Show when={!order.error} fallback={<div class="empty"><h2>Order not found</h2></div>}>
      <Show when={order()} fallback={<p class="muted">Loading…</p>}>
        {(o) => (
          <Show when={o().status === 'pending_payment'} fallback={<Navigate href={`/orders/${o().id}`} />}>
            <div class="pay-page">
              <h1>Payment</h1>
              <p class="muted">Order #{o().id}</p>
              <div class="cart-layout">
                <div>
                  <section class="card"><h2>Items</h2><OrderItems order={o()} /></section>
                  <section class="card"><h2>Delivering to</h2><DeliveryAddress order={o()} /></section>
                </div>
                <aside class="card summary">
                  <h3>Amount due</h3>
                  <div class="amount-due">{money(o().total)}</div>
                  <Show when={payConfig()?.mode === 'mock'}>
                    <div class="notice">
                      <strong>Test mode.</strong> No real money is charged. Set <code>PAYMENT_MODE=paystack</code> on the server to take real payments.
                    </div>
                  </Show>
                  <Show when={error()}><div class="notice notice-error">{error()}</div></Show>
                  <button class="btn btn-lg btn-block" onClick={pay} disabled={busy() || !payConfig()}>
                    {busy() ? 'Processing…' : `Pay ${money(o().total)}`}
                  </button>
                  <Show when={payConfig()?.mode === 'paystack'}>
                    <small class="muted">You'll be taken to Paystack to pay securely by card, bank transfer or USSD.</small>
                  </Show>
                  <button class="link danger" onClick={cancel}>Cancel order</button>
                </aside>
              </div>
            </div>
          </Show>
        )}
      </Show>
    </Show>
  );
}

/** Paystack redirects here with ?reference=… after payment. */
export function PaymentCallback() {
  const params = new URLSearchParams(window.location.search);
  const reference = params.get('reference') || params.get('trxref');
  const [result] = createResource(() => reference,
    (ref) => api('/payments/verify', { method: 'POST', body: { reference: ref } }).then((d) => d.order));

  return (
    <div class="empty">
      <Show when={!result.loading} fallback={<><h2>Confirming your payment…</h2><p class="muted">Please don't close this page.</p></>}>
        <Show
          when={result()}
          fallback={
            <>
              <h2>We couldn't confirm your payment</h2>
              <p>{result.error?.message || 'Missing payment reference.'}</p>
              <p class="muted">If you were charged, it will be confirmed automatically within a few minutes.</p>
              <A href="/orders" class="btn">View my orders</A>
            </>
          }
        >
          {(o) => <Navigate href={`/orders/${o().id}?paid=1`} />}
        </Show>
      </Show>
    </div>
  );
}
