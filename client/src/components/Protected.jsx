import { Show } from 'solid-js';
import { Navigate, useLocation } from '@solidjs/router';
import { auth } from '../lib/auth.js';

/** Renders children only for logged-in users (optionally with one of `roles`). */
export default function Protected(props) {
  const location = useLocation();
  const next = () => encodeURIComponent(location.pathname + location.search);
  return (
    <Show when={auth.user()} fallback={<Navigate href={`/login?next=${next()}`} />}>
      <Show
        when={!props.roles || auth.hasRole(...props.roles)}
        fallback={<div class="empty"><h2>Not available</h2><p>Your account does not have access to this page.</p></div>}
      >
        {props.children}
      </Show>
    </Show>
  );
}
