import { createResource, createSignal, For, Show } from 'solid-js';
import { A, useParams } from '@solidjs/router';
import { api } from '../lib/api.js';
import { cart } from '../lib/cart.js';
import { money } from '../lib/format.js';
import ProductImage from '../components/ProductImage.jsx';

export default function Product() {
  const params = useParams();
  const [product] = createResource(() => params.slug, (slug) => api(`/products/${slug}`).then((d) => d.product));
  const [qty, setQty] = createSignal(1);
  const [install, setInstall] = createSignal(true);
  const [added, setAdded] = createSignal(false);

  const add = () => {
    cart.add(product(), qty(), install());
    setAdded(true);
  };

  return (
    <Show when={!product.error} fallback={<div class="empty"><h2>Product not found</h2><A href="/">Back to shop</A></div>}>
      <Show when={product()} fallback={<p class="muted">Loading…</p>}>
        {(p) => (
          <div class="product-detail">
            <ProductImage src={p().image_url} category={p().category_slug} alt={p().name} class="large" />
            <div>
              <A href={`/?category=${p().category_slug}`} class="muted">{p().category_name}</A>
              <h1>{p().name}</h1>
              <div class="price big">{money(p().price)}</div>
              <p>{p().description}</p>
              <Show when={p().specs?.length}>
                <ul class="specs"><For each={p().specs}>{(s) => <li>{s}</li>}</For></ul>
              </Show>

              <Show when={p().stock > 0} fallback={<div class="notice notice-error">Out of stock</div>}>
                <p class="muted">{p().stock <= 5 ? `Only ${p().stock} left` : 'In stock'}</p>
                <Show when={p().installable}>
                  <label class="check">
                    <input type="checkbox" checked={install()} onChange={(e) => setInstall(e.currentTarget.checked)} />
                    Professional installation (+{money(p().installation_fee)} per unit)
                  </label>
                </Show>
                <div class="buy-row">
                  <div class="qty">
                    <button onClick={() => setQty(Math.max(1, qty() - 1))} aria-label="Decrease quantity">−</button>
                    <span>{qty()}</span>
                    <button onClick={() => setQty(Math.min(p().stock, qty() + 1))} aria-label="Increase quantity">+</button>
                  </div>
                  <button class="btn btn-lg" onClick={add}>Add to cart</button>
                </div>
                <Show when={added()}>
                  <div class="notice notice-success">
                    Added to your cart. <A href="/cart">View cart</A> or <A href="/">keep shopping</A>.
                  </div>
                </Show>
              </Show>
            </div>
          </div>
        )}
      </Show>
    </Show>
  );
}
