import { createSignal, For, onMount, Show } from 'solid-js';
import { A, Navigate, useNavigate } from '@solidjs/router';
import { api } from '../lib/api.js';
import { auth } from '../lib/auth.js';
import { cart } from '../lib/cart.js';
import { money } from '../lib/format.js';

export default function Checkout() {
  const navigate = useNavigate();
  const [confirmed, setConfirmed] = createSignal(null); // null | 'yes' | 'no'
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  // Make sure we show the latest saved address (it may have been changed in another tab).
  onMount(() => auth.refresh().catch(() => {}));

  const user = () => auth.user();
  const hasAddress = () => user()?.address_line && user()?.city && user()?.state;

  const placeOrder = async () => {
    setBusy(true);
    setError('');
    try {
      const { order } = await api('/orders', {
        method: 'POST',
        body: {
          items: cart.items.map((i) => ({
            product_id: i.product_id, quantity: i.quantity, install_requested: i.install_requested,
          })),
          address_confirmed: confirmed() === 'yes',
          address_version: user().address_updated_at,
        },
      });
      cart.clear();
      navigate(`/pay/${order.id}`, { replace: true });
    } catch (err) {
      if (err.code === 'ADDRESS_CHANGED') {
        await auth.refresh().catch(() => {});
        setConfirmed(null);
      }
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Show when={cart.items.length} fallback={<Navigate href="/cart" />}>
      <div class="checkout">
        <h1>Checkout</h1>
        <div class="cart-layout">
          <div>
            <section class="card">
              <h2>1. Delivery address</h2>
              <Show
                when={hasAddress()}
                fallback={
                  <div class="notice notice-error">
                    You don't have a delivery address yet. <A href="/profile?next=%2Fcheckout#address">Add one in your profile</A>.
                  </div>
                }
              >
                <address class="address-card">
                  <strong>{user().full_name}</strong><br />
                  {user().address_line}<br />
                  {user().city}, {user().state}<br />
                  <Show when={user().landmark}>Landmark: {user().landmark}<br /></Show>
                  Phone: {user().phone}
                </address>
                <fieldset class="confirm-address">
                  <legend>Should we deliver your order to this address?</legend>
                  <label class="radio">
                    <input type="radio" name="addr" checked={confirmed() === 'yes'} onChange={() => setConfirmed('yes')} />
                    Yes, deliver (and install) at this address
                  </label>
                  <label class="radio">
                    <input type="radio" name="addr" checked={confirmed() === 'no'} onChange={() => setConfirmed('no')} />
                    No, I need to use a different address
                  </label>
                </fieldset>
                <Show when={confirmed() === 'no'}>
                  <div class="notice">
                    Please update your address in your profile, then come back to finish checking out. Your cart is saved.
                    <div class="actions">
                      <A href="/profile?next=%2Fcheckout#address" class="btn">Update my address</A>
                    </div>
                  </div>
                </Show>
              </Show>
            </section>

            <section class="card">
              <h2>2. Review items</h2>
              <ul class="review-list">
                <For each={cart.items}>
                  {(it) => (
                    <li>
                      <span>{it.quantity} × {it.name}{it.install_requested ? ' (with installation)' : ''}</span>
                      <span>{money((it.price + (it.install_requested ? it.installation_fee : 0)) * it.quantity)}</span>
                    </li>
                  )}
                </For>
              </ul>
              <A href="/cart">Edit cart</A>
            </section>
          </div>

          <aside class="card summary">
            <h3>Order total</h3>
            <div class="row"><span>Products</span><span>{money(cart.subtotal())}</span></div>
            <Show when={cart.installationTotal() > 0}>
              <div class="row"><span>Installation</span><span>{money(cart.installationTotal())}</span></div>
            </Show>
            <div class="row"><span>Delivery</span><span>Free</span></div>
            <div class="row total"><span>Total</span><span>{money(cart.total())}</span></div>
            <Show when={error()}><div class="notice notice-error">{error()}</div></Show>
            <button class="btn btn-lg btn-block" disabled={confirmed() !== 'yes' || busy()} onClick={placeOrder}>
              {busy() ? 'Placing order…' : 'Continue to payment'}
            </button>
            <Show when={confirmed() !== 'yes'}>
              <small class="muted">Confirm your delivery address to continue.</small>
            </Show>
          </aside>
        </div>
      </div>
    </Show>
  );
}
