import { Show, splitProps } from 'solid-js';
import { Dynamic } from 'solid-js/web';

/** Labelled form control. Pass `error` to show a validation message. */
export default function Field(props) {
  const [local, rest] = splitProps(props, ['label', 'error', 'hint', 'as', 'children', 'class']);
  const id = `f-${rest.name || Math.random().toString(36).slice(2)}`;
  return (
    <div class={`field ${local.class || ''}`} classList={{ invalid: !!local.error }}>
      <label for={id}>{local.label}</label>
      <Dynamic component={local.as || 'input'} id={id} {...rest}>{local.children}</Dynamic>
      <Show when={local.hint && !local.error}><small class="hint">{local.hint}</small></Show>
      <Show when={local.error}><small class="error-text">{local.error}</small></Show>
    </div>
  );
}
