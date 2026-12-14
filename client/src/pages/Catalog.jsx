import { createResource, createSignal, For, Show } from 'solid-js';
import { A, useSearchParams } from '@solidjs/router';
import { api } from '../lib/api.js';
import { cart } from '../lib/cart.js';
import { money } from '../lib/format.js';
import ProductImage from '../components/ProductImage.jsx';

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = createSignal(params.q || '');

  const [categories] = createResource(() => api('/products/categories').then((d) => d.categories));
  const [products] = createResource(
    () => ({ q: params.q || '', category: params.category || '', sort: params.sort || '' }),
    (p) => api(`/products?${new URLSearchParams(p)}`).then((d) => d.products)
  );

  const submitSearch = (e) => {
    e.preventDefault();
    setParams({ q: search() || undefined });
  };

  return (
    <div class="catalog">
      <section class="hero">
        <h1>See everything. Stay connected. Keep the power on.</h1>
        <p>Security cameras, networking and power equipment, delivered to your door and installed by our own technicians.</p>
        <form class="search" onSubmit={submitSearch} role="search">
          <input type="search" placeholder="Search cameras, routers, inverters…" value={search()}
                 onInput={(e) => setSearch(e.currentTarget.value)} aria-label="Search products" />
          <button class="btn" type="submit">Search</button>
        </form>
      </section>

      <div class="catalog-body">
        <aside class="filters">
          <h3>Categories</h3>
          <ul>
            <li>
              <button classList={{ active: !params.category }} onClick={() => setParams({ category: undefined })}>
                All products
              </button>
            </li>
            <For each={categories()}>
              {(c) => (
                <li>
                  <button classList={{ active: params.category === c.slug }} onClick={() => setParams({ category: c.slug })}>
                    {c.name} <span class="muted">({c.product_count})</span>
                  </button>
                </li>
              )}
            </For>
          </ul>
          <label class="sort">
            Sort by
            <select value={params.sort || ''} onChange={(e) => setParams({ sort: e.currentTarget.value || undefined })}>
              <option value="">Category</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="name">Name</option>
            </select>
          </label>
        </aside>

        <section>
          <Show when={params.q}>
            <p class="muted">
              Results for “{params.q}” · <button class="link" onClick={() => { setSearch(''); setParams({ q: undefined }); }}>clear</button>
            </p>
          </Show>
          <Show when={!products.error} fallback={<div class="notice notice-error">{products.error?.message}</div>}>
            <Show when={!products.loading || products()} fallback={<p class="muted">Loading products…</p>}>
              <Show when={products()?.length} fallback={<div class="empty"><p>No products match your search.</p></div>}>
                <div class="grid">
                  <For each={products()}>{(p) => <ProductCard product={p} />}</For>
                </div>
              </Show>
            </Show>
          </Show>
        </section>
      </div>
    </div>
  );
}

function ProductCard(props) {
  const p = () => props.product;
  const [added, setAdded] = createSignal(false);
  const add = () => {
    cart.add(p(), 1, false);
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };
  return (
    <article class="card product-card">
      <A href={`/product/${p().slug}`} class="product-card-link">
        <ProductImage src={p().image_url} category={p().category_slug} alt={p().name} />
        <div class="product-card-body">
          <small class="muted">{p().category_name}</small>
          <h3>{p().name}</h3>
          <div class="price">{money(p().price)}</div>
          <Show when={p().installable}><small class="tag">Installation available</small></Show>
        </div>
      </A>
      <div class="product-card-actions">
        <Show when={p().stock > 0} fallback={<button class="btn" disabled>Out of stock</button>}>
          <button class="btn" onClick={add}>{added() ? 'Added ✓' : 'Add to cart'}</button>
        </Show>
      </div>
    </article>
  );
}
