import { createSignal, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { A, useNavigate, useSearchParams } from '@solidjs/router';
import { auth } from '../lib/auth.js';
import Field from '../components/Field.jsx';
import { AddressFields } from './Profile.jsx';
import { safeNext } from './Login.jsx';

export default function Signup() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = createStore({
    full_name: '', email: '', phone: '', password: '',
    address_line: '', city: '', state: '', landmark: '',
  });
  const [errors, setErrors] = createSignal({});
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const bind = (name) => ({ name, value: form[name], onInput: (e) => setForm(name, e.currentTarget.value), error: errors()[name] });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      await auth.signup({ ...form });
      navigate(safeNext(params.next) || '/', { replace: true });
    } catch (err) {
      setError(err.message);
      setErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="auth-page wide card">
      <h1>Create your account</h1>
      <form onSubmit={submit}>
        <fieldset>
          <legend>Your details</legend>
          <div class="form-grid">
            <Field label="Full name" autocomplete="name" required {...bind('full_name')} />
            <Field label="Phone number" type="tel" autocomplete="tel" required {...bind('phone')} />
            <Field label="Email" type="email" autocomplete="email" required {...bind('email')} />
            <Field label="Password" type="password" autocomplete="new-password" required minlength="8"
                   hint="At least 8 characters" {...bind('password')} />
          </div>
        </fieldset>
        <fieldset>
          <legend>Delivery address</legend>
          <p class="muted">We deliver and install at this address. You'll confirm it at checkout and can change it any time from your profile.</p>
          <AddressFields bind={bind} />
        </fieldset>
        <Show when={error()}><div class="notice notice-error">{error()}</div></Show>
        <button class="btn btn-block btn-lg" disabled={busy()}>{busy() ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p>Already have an account? <A href={`/login${params.next ? `?next=${encodeURIComponent(params.next)}` : ''}`}>Log in</A></p>
    </div>
  );
}
