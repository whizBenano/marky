import { createSignal, For, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { A, useSearchParams } from '@solidjs/router';
import { api } from '../lib/api.js';
import { auth } from '../lib/auth.js';
import { safeNext } from './Login.jsx';
import Field from '../components/Field.jsx';

const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River',
  'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT (Abuja)', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina',
  'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers',
  'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

/** Address inputs shared by signup and profile. `bind(name)` returns field props. */
export function AddressFields(props) {
  return (
    <div class="form-grid">
      <Field label="Street address" class="span-2" autocomplete="street-address" required {...props.bind('address_line')} />
      <Field label="City / Town" autocomplete="address-level2" required {...props.bind('city')} />
      <Field label="State" as="select" required {...props.bind('state')}>
        <option value="">Select state…</option>
        <For each={STATES}>{(s) => <option value={s}>{s}</option>}</For>
      </Field>
      <Field label="Nearest landmark (optional)" class="span-2" hint="Helps our installer find you" {...props.bind('landmark')} />
    </div>
  );
}

/** Small helper for a form section that saves to the API. */
function useForm(initial, save) {
  const [form, setForm] = createStore(initial);
  const [errors, setErrors] = createSignal({});
  const [message, setMessage] = createSignal(null);
  const [busy, setBusy] = createSignal(false);
  const bind = (name) => ({ name, value: form[name] ?? '', onInput: (e) => setForm(name, e.currentTarget.value), error: errors()[name] });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setErrors({});
    try {
      await save({ ...form }, setForm);
      setMessage({ ok: true, text: 'Saved.' });
    } catch (err) {
      setErrors(err.fields || {});
      setMessage({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  return { form, bind, submit, message, busy };
}

function FormMessage(props) {
  return (
    <Show when={props.message()}>
      {(m) => <div class={`notice ${m().ok ? 'notice-success' : 'notice-error'}`}>{m().text}</div>}
    </Show>
  );
}

export default function Profile() {
  const [params] = useSearchParams();
  const u = auth.user();
  const backTo = () => safeNext(params.next);

  const details = useForm({ full_name: u.full_name, phone: u.phone }, async (data) => {
    const { user } = await api('/profile', { method: 'PUT', body: data });
    auth.setUser(user);
  });
  const address = useForm(
    { address_line: u.address_line, city: u.city, state: u.state, landmark: u.landmark },
    async (data) => {
      const { user } = await api('/profile/address', { method: 'PUT', body: data });
      auth.setUser(user);
    }
  );
  const password = useForm({ current_password: '', new_password: '' }, async (data, setForm) => {
    await api('/profile/password', { method: 'PUT', body: data });
    setForm({ current_password: '', new_password: '' });
  });

  return (
    <div class="profile">
      <h1>My profile</h1>
      <p class="muted">{u.email}</p>

      <Show when={u.role === 'customer'}>
        <section class="card" id="address">
          <h2>Delivery address</h2>
          <p class="muted">Your orders are delivered and installed here. You must confirm this address at checkout.</p>
          <form onSubmit={address.submit}>
            <AddressFields bind={address.bind} />
            <FormMessage message={address.message} />
            <div class="actions">
              <button class="btn" disabled={address.busy()}>Save address</button>
              <Show when={backTo()}>
                <A href={backTo()} class="btn btn-ghost">Back to checkout</A>
              </Show>
            </div>
          </form>
        </section>
      </Show>

      <section class="card">
        <h2>Personal details</h2>
        <form onSubmit={details.submit}>
          <div class="form-grid">
            <Field label="Full name" required {...details.bind('full_name')} />
            <Field label="Phone number" type="tel" required {...details.bind('phone')} />
          </div>
          <FormMessage message={details.message} />
          <button class="btn" disabled={details.busy()}>Save details</button>
        </form>
      </section>

      <section class="card">
        <h2>Change password</h2>
        <form onSubmit={password.submit}>
          <div class="form-grid">
            <Field label="Current password" type="password" autocomplete="current-password" required {...password.bind('current_password')} />
            <Field label="New password" type="password" autocomplete="new-password" required minlength="8" {...password.bind('new_password')} />
          </div>
          <FormMessage message={password.message} />
          <button class="btn" disabled={password.busy()}>Change password</button>
        </form>
      </section>
    </div>
  );
}
