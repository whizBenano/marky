import { statusLabel } from '../lib/format.js';

export default function StatusBadge(props) {
  return <span class={`badge status-${props.status}`}>{statusLabel(props.status)}</span>;
}
