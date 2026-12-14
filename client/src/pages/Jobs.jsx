import { createResource, createSignal, For, Show } from 'solid-js';
import { api } from '../lib/api.js';
import { dateTime } from '../lib/format.js';
import StatusBadge from '../components/StatusBadge.jsx';

const NEXT = {
  assigned: ['out_for_delivery', 'Start delivery'],
  out_for_delivery: ['delivered', 'Mark delivered'],
};

export default function Jobs() {
  const [jobs, { refetch }] = createResource(() => api('/installer/jobs').then((d) => d.jobs));
  const [error, setError] = createSignal('');

  const advance = async (job, status) => {
    const note = prompt('Add a note for the customer (optional):') ?? null;
    if (note === null) return; // cancelled the prompt
    setError('');
    try {
      await api(`/installer/jobs/${job.id}/status`, { method: 'POST', body: { status, note: note || undefined } });
      refetch();
    } catch (err) {
      setError(err.message);
    }
  };

  const nextStep = (job) => {
    if (job.status === 'delivered' && job.needs_installation) return ['installed', 'Mark installed'];
    return NEXT[job.status];
  };

  return (
    <div>
      <h1>My jobs</h1>
      <Show when={error()}><div class="notice notice-error">{error()}</div></Show>
      <Show when={jobs()} fallback={<p class="muted">Loading…</p>}>
        <Show when={jobs().length} fallback={<div class="empty"><p>No jobs assigned to you yet.</p></div>}>
          <div class="jobs">
            <For each={jobs()}>
              {(j) => (
                <article class="card job">
                  <div class="page-head">
                    <h3>Order #{j.id}</h3>
                    <StatusBadge status={j.status} />
                  </div>
                  <small class="muted">Assigned {dateTime(j.assigned_at)}</small>
                  <address class="address-card">
                    <strong>{j.delivery_name}</strong><br />
                    {j.delivery_address}<br />
                    {j.delivery_city}, {j.delivery_state}<br />
                    <Show when={j.delivery_landmark}>Landmark: {j.delivery_landmark}<br /></Show>
                    <a href={`tel:${j.delivery_phone}`}>📞 {j.delivery_phone}</a>
                    {' · '}
                    <a target="_blank" rel="noopener"
                       href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${j.delivery_address}, ${j.delivery_city}, ${j.delivery_state}`)}`}>
                      Open in Maps
                    </a>
                  </address>
                  <ul class="plain">
                    <For each={j.items}>
                      {(it) => <li>{it.quantity} × {it.name}{it.install ? <strong> · install</strong> : ''}</li>}
                    </For>
                  </ul>
                  <Show when={nextStep(j)}>
                    {(n) => <button class="btn btn-block" onClick={() => advance(j, n()[0])}>{n()[1]}</button>}
                  </Show>
                </article>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
