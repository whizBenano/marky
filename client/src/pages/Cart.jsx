import { For, Show } from 'solid-js';
import { A, useNavigate } from '@solidjs/router';
import { cart } from '../lib/cart.js';
import { auth } from '../lib/auth.js';
import { money } from '../lib/format.js';
import ProductImage from '../components/ProductImage.jsx';

export default function Cart() {
  const navigate = useNavigate();
  const checkout = () => navigate(auth.user() ? '/checkout' : '/login?next=%2Fcheckout');

  return (
    <div>
      <h1>Your cart</h1>
      <Show when={cart.items.length} fallback={<div class="empty"><p>Your cart is empty.</p><A href="/" class="btn">Browse products</A></div>}>
        <div class="cart-layout">
          <ul class="cart-list">
            <For each={cart.items}>
              {(it) => (
                <li class="cart-item card">
                  <ProductImage src={it.image_url} category={it.category_slug} alt={it.name} class="thumb" />
                  <div class="cart-item-info">
                    <A href={`/product/${it.slug}`}><strong>{it.name}</strong></A>
                    <div class="muted">{money(it.price)} each</div>
                    <Show when={it.installable}>
                      <label class="check">
                        <input type="checkbox" checked={it.install_requested}
                               onChange={(e) => cart.setInstall(it.product_id, e.currentTarget.checked)} />
                        Installation (+{money(it.installation_fee)} each)
                      </label>
                    </Show>
                  </div>
                  <div class="qty">
                    <button onClick={() => cart.setQuantity(it.product_id, it.quantity - 1)} aria-label="Decrease quantity">−</button>
                    <span>{it.quantity}</span>
                    <button onClick={() => cart.setQuantity(it.product_id, it.quantity + 1)} aria-label="Increase quantity"
                            disabled={it.quantity >= it.stock}>+</button>
                  </div>
                  <div class="cart-item-total">
                    {money((it.price + (it.install_requested ? it.installation_fee : 0)) * it.quantity)}
                    <button class="link danger" onClick={() => cart.remove(it.product_id)}>Remove</button>
                  </div>
                </li>
              )}
            </For>
          </ul>
          <aside class="card summary">
            <h3>Summary</h3>
            <div class="row"><span>Products</span><span>{money(cart.subtotal())}</span></div>
            <Show when={cart.installationTotal() > 0}>
              <div class="row"><span>Installation</span><span>{money(cart.installationTotal())}</span></div>
            </Show>
            <div class="row total"><span>Total</span><span>{money(cart.total())}</span></div>
            <button class="btn btn-lg btn-block" onClick={checkout}>Proceed to checkout</button>
            <Show when={!auth.user()}><small class="muted">You'll need to log in to check out.</small></Show>
          </aside>
        </div>
      </Show>
    </div>
  );
}
