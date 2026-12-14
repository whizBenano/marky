import { createResource, createSignal, For, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { api } from '../../lib/api.js';
import Field from '../../components/Field.jsx';

const EMPTY = { full_name: '', email: '', phone: '', password: '', service_area: '' };

export default function Installers() {
  const [installers, { refetch }] = createResource(() => api('/admin/installers').then((d) => d.installers));
  const [form, setForm] = createStore({ ...EMPTY });
  const [errors, setErrors] = createSignal({});
  const [message, setMessage] = createSignal(null);
  const bind = (name) => ({ name, value: form[name], onInput: (e) => setForm(name, e.currentTarget.value), error: errors()[name] });

  const create = async (e) => {
    e.preventDefault();
    setErrors({});
    setMessage(null);
    try {
      await api('/admin/installers', { method: 'POST', body: { ...form } });
      setMessage({ ok: true, text: `Installer account created. They can log in with ${form.email}.` });
      setForm({ ...EMPTY });
      refetch();
    } catch (err) {
      setErrors(err.fields || {});
      setMessage({ ok: false, text: err.message });
    }
  };

  const toggle = async (inst) => {
    await api(`/admin/installers/${inst.id}`, { method: 'PATCH', body: { is_active: !inst.is_active } });
    refetch();
  };

  return (
    <div>
      <h1>Installers</h1>
      <p class="muted">Installers deliver orders and install equipment. Each has their own login to see their jobs and update progress.</p>
      <Show when={installers()} fallback={<p class="muted">Loading…</p>}>
        <table class="table card">
          <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Service area</th><th class="num">Open jobs</th><th class="num">Completed</th><th></th></tr></thead>
          <tbody>
            <For each={installers()} fallback={<tr><td colspan="7" class="muted">No installers yet.</td></tr>}>
              {(i) => (
                <tr classList={{ inactive: !i.is_active }}>
                  <td>{i.full_name}</td>
                  <td><a href={`tel:${i.phone}`}>{i.phone}</a></td>
                  <td>{i.email}</td>
                  <td>{i.service_area || '—'}</td>
                  <td class="num">{i.open_jobs}</td>
                  <td class="num">{i.completed_jobs}</td>
                  <td><button class="btn btn-sm btn-ghost" onClick={() => toggle(i)}>{i.is_active ? 'Deactivate' : 'Activate'}</button></td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </Show>

      <section class="card">
        <h2>Add installer</h2>
        <form onSubmit={create}>
          <div class="form-grid">
            <Field label="Full name" required {...bind('full_name')} />
            <Field label="Phone" type="tel" required {...bind('phone')} />
            <Field label="Email (login)" type="email" required {...bind('email')} />
            <Field label="Temporary password" type="text" required minlength="8" hint="Share it with them; they can change it in their profile" {...bind('password')} />
            <Field label="Service area" class="span-2" placeholder="e.g. Lekki, Ajah, Victoria Island" {...bind('service_area')} />
          </div>
          <Show when={message()}>
            {(m) => <div class={`notice ${m().ok ? 'notice-success' : 'notice-error'}`}>{m().text}</div>}
          </Show>
          <button class="btn">Create installer</button>
        </form>
      </section>
    </div>
  );
}
