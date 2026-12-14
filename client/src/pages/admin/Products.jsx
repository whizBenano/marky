import { createResource, createSignal, For, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { api } from '../../lib/api.js';
import { money } from '../../lib/format.js';
import Field from '../../components/Field.jsx';

// The form works in naira; the API stores kobo.
const toForm = (p) => ({
  id: p?.id ?? null,
  name: p?.name ?? '',
  category_id: p?.category_id ? String(p.category_id) : '',
  description: p?.description ?? '',
  specs: (p?.specs ?? []).join('\n'),
  price: p ? String(p.price / 100) : '',
  stock: p ? String(p.stock) : '0',
  installable: p?.installable ?? false,
  installation_fee: p ? String(p.installation_fee / 100) : '0',
  image_url: p?.image_url ?? '',
  is_active: p?.is_active ?? true,
});

const toKobo = (naira) => Math.round(Number(naira || 0) * 100);

export default function Products() {
  const [products, { refetch }] = createResource(() => api('/admin/products').then((d) => d.products));
  const [categories] = createResource(() => api('/products/categories').then((d) => d.categories));
  const [editing, setEditing] = createSignal(false);
  const [form, setForm] = createStore(toForm());
  const [errors, setErrors] = createSignal({});
  const [error, setError] = createSignal('');
  const bind = (name) => ({ name, value: form[name], onInput: (e) => setForm(name, e.currentTarget.value), error: errors()[name] });

  const open = (p) => {
    setForm(toForm(p));
    setErrors({});
    setError('');
    setEditing(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e) => {
    e.preventDefault();
    setErrors({});
    setError('');
    const body = {
      name: form.name,
      category_id: form.category_id ? Number(form.category_id) : null,
      description: form.description,
      specs: form.specs.split('\n'),
      price: toKobo(form.price),
      stock: Number(form.stock),
      installable: form.installable,
      installation_fee: form.installable ? toKobo(form.installation_fee) : 0,
      image_url: form.image_url,
      is_active: form.is_active,
    };
    try {
      await api(form.id ? `/admin/products/${form.id}` : '/admin/products', { method: form.id ? 'PUT' : 'POST', body });
      setEditing(false);
      refetch();
    } catch (err) {
      setErrors(err.fields || {});
      setError(err.message);
    }
  };

  return (
    <div>
      <div class="page-head">
        <h1>Products</h1>
        <button class="btn" onClick={() => open(null)}>Add product</button>
      </div>

      <Show when={editing()}>
        <section class="card">
          <h2>{form.id ? `Edit: ${form.name}` : 'New product'}</h2>
          <form onSubmit={save}>
            <div class="form-grid">
              <Field label="Name" class="span-2" required {...bind('name')} />
              <Field label="Category" as="select" {...bind('category_id')}>
                <option value="">Uncategorised</option>
                <For each={categories()}>{(c) => <option value={String(c.id)}>{c.name}</option>}</For>
              </Field>
              <Field label="Image URL (optional)" {...bind('image_url')} />
              <Field label="Price (₦)" type="number" min="0" step="1" required {...bind('price')} />
              <Field label="Stock" type="number" min="0" step="1" required {...bind('stock')} />
              <Field label="Description" as="textarea" rows="3" class="span-2" {...bind('description')} />
              <Field label="Specs (one per line)" as="textarea" rows="4" class="span-2" {...bind('specs')} />
              <label class="check">
                <input type="checkbox" checked={form.installable} onChange={(e) => setForm('installable', e.currentTarget.checked)} />
                Installation available
              </label>
              <Show when={form.installable}>
                <Field label="Installation fee per unit (₦)" type="number" min="0" step="1" {...bind('installation_fee')} />
              </Show>
              <label class="check">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm('is_active', e.currentTarget.checked)} />
                Visible in shop
              </label>
            </div>
            <Show when={error()}><div class="notice notice-error">{error()}</div></Show>
            <div class="actions">
              <button class="btn">Save</button>
              <button type="button" class="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </form>
        </section>
      </Show>

      <Show when={products()} fallback={<p class="muted">Loading…</p>}>
        <table class="table card">
          <thead><tr><th>Product</th><th>Category</th><th class="num">Price</th><th class="num">Install fee</th><th class="num">Stock</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <For each={products()}>
              {(p) => (
                <tr classList={{ inactive: !p.is_active }}>
                  <td>{p.name}</td>
                  <td>{p.category_name || '—'}</td>
                  <td class="num">{money(p.price)}</td>
                  <td class="num">{p.installable ? money(p.installation_fee) : '—'}</td>
                  <td class="num" classList={{ 'low-stock': p.stock <= 5 }}>{p.stock}</td>
                  <td>{p.is_active ? 'Visible' : 'Hidden'}</td>
                  <td><button class="btn btn-sm btn-ghost" onClick={() => open(p)}>Edit</button></td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </Show>
    </div>
  );
}
